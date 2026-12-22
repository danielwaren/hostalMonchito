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
function prepararTablas() {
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

const primero = (d: Record<string, string>, claves: string[]) => claves.map((k) => d[k]).find(Boolean) ?? "";

export const nombreDe = (p: Prospecto) =>
  primero(p.datos, ["empresa", "nombre", "negocio", "institucion", "organismo"]) || p.id;
export const motivoDe = (p: Prospecto) =>
  primero(p.datos, ["senal", "señal", "oportunidad", "motivo", "problemas", "descripcion"]);

/** Fecha de hoy en Chile, AAAA-MM-DD. */
export const hoy = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Santiago" });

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

export type Carga = {
  prospectos: Record<string, string>[];
  borradores: { id: string; contenido: string }[];
  documentos: { nombre: string; contenido: string }[];
};

/**
 * Guarda una carga completa, o nada si algo falla. En los prospectos que ya
 * existen no se pisan el estado, las notas ni la fecha: mandan los del panel.
 */
export async function guardarCarga(carga: Carga): Promise<void> {
  await prepararTablas();
  const sentencias: InStatement[] = [
    ...carga.prospectos.map((f) => ({
      sql: `INSERT INTO prospeccion_prospectos (id, datos, estado, notas, fecha_ultimo_contacto)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET datos = excluded.datos, actualizado = CURRENT_TIMESTAMP`,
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
  ];
  if (sentencias.length) await client.batch(sentencias, "write");
}
