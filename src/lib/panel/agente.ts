/**
 * Lo que puede hacer el agente de búsqueda en la base: agregar prospectos,
 * renovar la señal de uno antiguo, guardar borradores y, cuando el hostal lo
 * pide, pasar uno a cliente actual o descartarlo. No puede borrar, ni
 * marcar como aprobado o enviado: eso se decide en el panel.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { client } from "@/lib/db";
import { SEGMENTOS } from "./constantes";
import { guardarClienteSql, hoy, obtenerProspecto, prepararTablas } from "./datos";

/**
 * Exige `Authorization: Bearer <clave>`. El sitio no guarda la clave, solo su
 * SHA-256 en hexadecimal (PROSPECCION_TOKEN_SHA256). Si falta, no entra nadie.
 */
export function agenteAutorizado(request: Request): boolean {
  const esperada = process.env.PROSPECCION_TOKEN_SHA256?.trim().toLowerCase() ?? "";
  const recibido = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1] ?? "";
  if (!recibido || !/^[0-9a-f]{64}$/.test(esperada)) return false;
  return timingSafeEqual(createHash("sha256").update(recibido).digest(), Buffer.from(esperada, "hex"));
}

const CAMPOS = [
  "segmento", "empresa", "rut", "ciudad_matriz", "motivo", "fuente", "fecha_senal", "contacto",
  "dominio", "codigo_licitacion", "fecha_cierre", "puntaje", "notas",
] as const;
/** Lo que cambia cuando aparece una señal nueva de una empresa que ya estaba. */
const CAMPOS_SENAL = ["motivo", "fuente", "fecha_senal", "puntaje", "codigo_licitacion", "fecha_cierre"] as const;
const DIAS_ESPERA = 90;

export class DatosInvalidos extends Error {}

function limpiar(entrada: unknown, campos: readonly string[]): Record<string, string> {
  const o = (entrada ?? {}) as Record<string, unknown>;
  const f = Object.fromEntries(campos.map((c) => [c, String(o[c] ?? "").trim().slice(0, 3000)]));
  if (!f.motivo) throw new DatosInvalidos("falta motivo");
  if (!/^https?:\/\/\S+$/.test(f.fuente)) throw new DatosInvalidos("fuente debe ser una URL");
  const puntaje = Math.trunc(Number(f.puntaje));
  if (!f.puntaje || !(puntaje >= 0 && puntaje <= 100)) throw new DatosInvalidos("puntaje debe ir de 0 a 100");
  f.puntaje = String(puntaje);
  f.prioridad = puntaje >= 70 ? "alta" : puntaje >= 40 ? "media" : "baja";
  return f;
}

/** Agrega un prospecto con el siguiente P-0000 y devuelve su id. */
export async function agregarProspecto(entrada: unknown): Promise<string> {
  const f = limpiar(entrada, CAMPOS);
  if (!f.empresa) throw new DatosInvalidos("falta empresa");
  if (!Object.hasOwn(SEGMENTOS, f.segmento)) throw new DatosInvalidos("segmento desconocido");
  const esCliente = (entrada as { cliente_actual?: unknown }).cliente_actual === true;
  const estado = esCliente ? "cliente_actual" : "nuevo";
  await prepararTablas();
  const r = await client.execute({
    sql: `WITH nuevo AS (
            SELECT printf('P-%04d', COALESCE(MAX(CAST(substr(id, 3) AS INTEGER)), 0) + 1) AS id
            FROM prospeccion_prospectos WHERE id GLOB 'P-[0-9]*'
          )
          INSERT INTO prospeccion_prospectos (id, datos, estado, notas)
          SELECT id, json_set(?, '$.id', id), ?, ? FROM nuevo
          RETURNING id`,
    args: [JSON.stringify({ ...f, estado, creado: hoy() }), estado, f.notas],
  });
  return String(r.rows[0].id);
}

/**
 * Renueva la señal de un prospecto enviado o descartado hace 90 días o más y
 * lo deja como nuevo. Devuelve false si todavía no corresponde.
 */
export async function renovarProspecto(id: string, entrada: unknown): Promise<boolean> {
  const f = limpiar(entrada, CAMPOS_SENAL);
  await prepararTablas();
  const limite = new Date(Date.parse(hoy()) - DIAS_ESPERA * 86_400_000).toISOString().slice(0, 10);
  const r = await client.execute({
    sql: `UPDATE prospeccion_prospectos
          SET datos = json_patch(datos, ?), estado = 'nuevo', borrador_md = '', actualizado = CURRENT_TIMESTAMP
          WHERE id = ? AND estado IN ('enviado', 'descartado') AND notas NOT LIKE '%NO CONTACTAR%'
            AND COALESCE(NULLIF(fecha_ultimo_contacto, ''), json_extract(datos, '$.creado'), '') <= ?`,
    args: [JSON.stringify(f), id, limite],
  });
  return r.rowsAffected > 0;
}

/** Guarda un borrador, solo si el prospecto sigue sin aprobar ni contactar. */
export async function guardarBorrador(id: string, contenido: string): Promise<boolean> {
  if (!contenido.trim() || contenido.length > 20_000) throw new DatosInvalidos("borrador vacío o demasiado largo");
  await prepararTablas();
  const r = await client.execute({
    sql: `UPDATE prospeccion_prospectos
          SET borrador_md = ?, estado = 'borrador_listo', actualizado = CURRENT_TIMESTAMP
          WHERE id = ? AND estado IN ('nuevo', 'borrador_listo')`,
    args: [contenido, id],
  });
  return r.rowsAffected > 0;
}

/** Pasa un prospecto a la lista de clientes, para que no se le vuelva a prospectar. */
export async function pasarACliente(id: string): Promise<boolean> {
  const p = await obtenerProspecto(id);
  if (!p?.datos.empresa) return false;
  const { empresa, dominio = "", segmento = "" } = p.datos;
  await client.batch(
    [
      guardarClienteSql({ empresa, dominio, segmento, notas: "Cliente actual: no prospectar como nuevo" }),
      {
        sql: `UPDATE prospeccion_prospectos SET estado = 'cliente_actual', actualizado = CURRENT_TIMESTAMP WHERE id = ?`,
        args: [id],
      },
    ],
    "write",
  );
  return true;
}

/** Descarta un prospecto para siempre: con esta nota no se renueva aunque pasen los 90 días. */
export async function descartarProspecto(id: string): Promise<boolean> {
  await prepararTablas();
  const r = await client.execute({
    sql: `UPDATE prospeccion_prospectos
          SET estado = 'descartado', actualizado = CURRENT_TIMESTAMP,
              notas = CASE WHEN notas LIKE '%NO CONTACTAR%' THEN notas
                           WHEN notas = '' THEN 'NO CONTACTAR' ELSE 'NO CONTACTAR | ' || notas END
          WHERE id = ?`,
    args: [id],
  });
  return r.rowsAffected > 0;
}

export async function guardarResumen(contenido: string): Promise<void> {
  if (!contenido.trim() || contenido.length > 200_000) throw new DatosInvalidos("resumen vacío o demasiado largo");
  await prepararTablas();
  await client.execute({
    sql: `INSERT INTO prospeccion_documentos (nombre, contenido) VALUES ('OPORTUNIDADES.md', ?)
          ON CONFLICT (nombre) DO UPDATE SET contenido = excluded.contenido, actualizado = CURRENT_TIMESTAMP`,
    args: [contenido],
  });
}
