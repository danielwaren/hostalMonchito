/**
 * Datos del panel de prospección, en la misma base Turso del resto del panel.
 *
 * Cada prospecto guarda su fila original completa en `datos` (JSON), con las
 * columnas que traiga. Aparte va solo lo que se edita desde el panel.
 */
import type { InStatement, Row } from "@libsql/client";
import { client } from "@/lib/db";

export type Prospecto = {
  id: string;
  datos: Record<string, string>;
  estado: string;
  notas: string;
  fecha_ultimo_contacto: string;
  borrador_md: string;
};

let tablas: Promise<unknown> | undefined;

/** Crea las tablas la primera vez. Solo agrega: no toca las que ya existen. */
export function prepararTablas() {
  tablas ??= client
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS prospeccion_prospectos (
          id TEXT PRIMARY KEY,
          datos TEXT NOT NULL,
          estado TEXT NOT NULL DEFAULT 'nuevo',
          notas TEXT NOT NULL DEFAULT '',
          fecha_ultimo_contacto TEXT NOT NULL DEFAULT '',
          borrador_md TEXT NOT NULL DEFAULT '',
          actualizado TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS prospeccion_clientes (
          empresa TEXT PRIMARY KEY,
          dominio TEXT NOT NULL DEFAULT '',
          segmento TEXT NOT NULL DEFAULT '',
          notas TEXT NOT NULL DEFAULT ''
        )`,
        `CREATE TABLE IF NOT EXISTS prospeccion_documentos (
          nombre TEXT PRIMARY KEY,
          contenido TEXT NOT NULL,
          actualizado TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`,
      ],
      "write",
    )
    .catch((error) => {
      tablas = undefined;
      throw error;
    });
  return tablas;
}

const aProspecto = (f: Row): Prospecto => ({
  id: String(f.id),
  datos: JSON.parse(String(f.datos)),
  estado: String(f.estado),
  notas: String(f.notas),
  fecha_ultimo_contacto: String(f.fecha_ultimo_contacto),
  borrador_md: String(f.borrador_md ?? ""),
});

export const nombreDe = (p: Prospecto) => p.datos.empresa || p.id;

/** Fecha de hoy en Chile, AAAA-MM-DD. */
export const hoy = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Santiago" });

/** Licitación pública todavía abierta: no se contacta al comprador fuera de Mercado Público. */
export const licitacionAbierta = (p: Prospecto) =>
  p.datos.segmento === "publico" && !!p.datos.fecha_cierre && p.datos.fecha_cierre.slice(0, 10) >= hoy();

export async function leerProspectos(): Promise<Prospecto[]> {
  await prepararTablas();
  const r = await client.execute(
    "SELECT id, datos, estado, notas, fecha_ultimo_contacto FROM prospeccion_prospectos ORDER BY id",
  );
  return r.rows.map(aProspecto);
}

export async function obtenerProspecto(id: string): Promise<Prospecto | null> {
  await prepararTablas();
  const r = await client.execute({ sql: "SELECT * FROM prospeccion_prospectos WHERE id = ?", args: [id] });
  return r.rows[0] ? aProspecto(r.rows[0]) : null;
}

export async function cambiarEstado(id: string, estado: string): Promise<boolean> {
  await prepararTablas();
  const contacto = estado === "enviado" || estado === "respondió" ? hoy() : null;
  const r = await client.execute({
    sql: `UPDATE prospeccion_prospectos
          SET estado = ?, fecha_ultimo_contacto = COALESCE(?, fecha_ultimo_contacto), actualizado = CURRENT_TIMESTAMP
          WHERE id = ?`,
    args: [estado, contacto, id],
  });
  return r.rowsAffected > 0;
}

export async function guardarNotas(id: string, notas: string): Promise<boolean> {
  await prepararTablas();
  const r = await client.execute({
    sql: "UPDATE prospeccion_prospectos SET notas = ?, actualizado = CURRENT_TIMESTAMP WHERE id = ?",
    args: [notas, id],
  });
  return r.rowsAffected > 0;
}

export async function leerDocumentos(): Promise<{ nombre: string; contenido: string }[]> {
  await prepararTablas();
  const r = await client.execute("SELECT nombre, contenido FROM prospeccion_documentos ORDER BY nombre");
  return r.rows.map((f) => ({ nombre: String(f.nombre), contenido: String(f.contenido) }));
}

export type Cliente = { empresa: string; dominio: string; segmento: string; notas: string };

export async function leerClientes(): Promise<Cliente[]> {
  await prepararTablas();
  const r = await client.execute("SELECT * FROM prospeccion_clientes ORDER BY empresa");
  return r.rows.map((f) => ({
    empresa: String(f.empresa),
    dominio: String(f.dominio),
    segmento: String(f.segmento),
    notas: String(f.notas),
  }));
}

export const guardarClienteSql = (c: Cliente): InStatement => ({
  sql: `INSERT INTO prospeccion_clientes (empresa, dominio, segmento, notas) VALUES (?, ?, ?, ?)
        ON CONFLICT (empresa) DO UPDATE
        SET dominio = excluded.dominio, segmento = excluded.segmento, notas = excluded.notas`,
  args: [c.empresa, c.dominio, c.segmento, c.notas],
});

export async function guardarCliente(c: Cliente): Promise<void> {
  await prepararTablas();
  await client.execute(guardarClienteSql(c));
}

export async function eliminarCliente(empresa: string): Promise<void> {
  await prepararTablas();
  await client.execute({ sql: "DELETE FROM prospeccion_clientes WHERE empresa = ?", args: [empresa] });
}

export type Carga = {
  prospectos: Record<string, string>[];
  borradores: { id: string; contenido: string }[];
  documentos: { nombre: string; contenido: string }[];
  clientes: Cliente[];
};

/** En una recarga manda el panel, salvo que ahí nadie haya cambiado ese campo desde la carga anterior. */
const siNoSeEdito = (campo: string, vacio = "") =>
  `${campo} = CASE
     WHEN ${campo} = COALESCE(NULLIF(json_extract(datos, '$.${campo}'), ''), '${vacio}') THEN excluded.${campo}
     ELSE ${campo} END`;

/** Guarda una carga completa, o nada si algo falla. */
export async function guardarCarga(carga: Carga): Promise<void> {
  await prepararTablas();
  const sentencias: InStatement[] = [
    ...carga.prospectos.map((f) => ({
      sql: `INSERT INTO prospeccion_prospectos (id, datos, estado, notas, fecha_ultimo_contacto)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET
              ${siNoSeEdito("estado", "nuevo")},
              ${siNoSeEdito("notas")},
              ${siNoSeEdito("fecha_ultimo_contacto")},
              datos = excluded.datos,
              actualizado = CURRENT_TIMESTAMP`,
      args: [f.id, JSON.stringify(f), f.estado || "nuevo", f.notas ?? "", f.fecha_ultimo_contacto ?? ""],
    })),
    ...carga.borradores.map((b) => ({
      sql: "UPDATE prospeccion_prospectos SET borrador_md = ?, actualizado = CURRENT_TIMESTAMP WHERE id = ?",
      args: [b.contenido, b.id],
    })),
    ...carga.documentos.map((d) => ({
      sql: `INSERT INTO prospeccion_documentos (nombre, contenido) VALUES (?, ?)
            ON CONFLICT (nombre) DO UPDATE SET contenido = excluded.contenido, actualizado = CURRENT_TIMESTAMP`,
      args: [d.nombre, d.contenido],
    })),
    ...carga.clientes.map(guardarClienteSql),
  ];
  if (sentencias.length) await client.batch(sentencias, "write");
}
