/** Carta del restaurante en la base Turso del panel. Se edita en /panel/carta. */
import type { Row } from "@libsql/client";
import { client } from "@/lib/db";
import { PLATOS_BASE, type Estado, type Plato, type SeccionId } from "@/data/carta";

let tabla: Promise<unknown> | undefined;

function prepararTabla() {
  tabla ??= client
    .execute(
      `CREATE TABLE IF NOT EXISTS carta_platos (
        id TEXT PRIMARY KEY,
        seccion TEXT NOT NULL,
        nombre TEXT NOT NULL,
        descripcion TEXT NOT NULL DEFAULT '',
        precio INTEGER,
        estado TEXT NOT NULL DEFAULT 'hay',
        orden INTEGER NOT NULL,
        actualizado TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
    )
    .catch((error) => {
      tabla = undefined;
      throw error;
    });
  return tabla;
}

const aPlato = (f: Row): Plato => ({
  id: String(f.id),
  seccion: String(f.seccion) as SeccionId,
  nombre: String(f.nombre),
  descripcion: String(f.descripcion),
  precio: f.precio === null ? null : Number(f.precio),
  estado: String(f.estado) as Estado,
});

/** Mientras nadie haya guardado un cambio, la tabla está vacía y vale la carta de partida. */
export async function leerCarta(): Promise<Plato[]> {
  await prepararTabla();
  const r = await client.execute("SELECT * FROM carta_platos ORDER BY orden, nombre");
  return r.rows.length ? r.rows.map(aPlato) : PLATOS_BASE;
}

/** Copia la carta de partida a la base antes del primer cambio. */
async function sembrar() {
  await prepararTabla();
  const r = await client.execute("SELECT 1 FROM carta_platos LIMIT 1");
  if (r.rows.length) return;
  await client.batch(
    PLATOS_BASE.map((p, i) => ({
      sql: `INSERT OR IGNORE INTO carta_platos (id, seccion, nombre, descripcion, precio, estado, orden)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [p.id, p.seccion, p.nombre, p.descripcion, p.precio, p.estado, (i + 1) * 10],
    })),
    "write",
  );
}

export async function cambiarEstadoPlato(id: string, estado: Estado): Promise<boolean> {
  await sembrar();
  const r = await client.execute({
    sql: "UPDATE carta_platos SET estado = ?, actualizado = CURRENT_TIMESTAMP WHERE id = ?",
    args: [estado, id],
  });
  return r.rowsAffected > 0;
}

type Datos = Pick<Plato, "seccion" | "nombre" | "descripcion" | "precio">;

export async function editarPlato(id: string, d: Datos): Promise<boolean> {
  await sembrar();
  const r = await client.execute({
    sql: `UPDATE carta_platos SET seccion = ?, nombre = ?, descripcion = ?, precio = ?, actualizado = CURRENT_TIMESTAMP
          WHERE id = ?`,
    args: [d.seccion, d.nombre, d.descripcion, d.precio, id],
  });
  return r.rowsAffected > 0;
}

export async function agregarPlato(d: Datos): Promise<string> {
  await sembrar();
  const id = `plato-${crypto.randomUUID().slice(0, 8)}`;
  await client.execute({
    sql: `INSERT INTO carta_platos (id, seccion, nombre, descripcion, precio, orden)
          SELECT ?, ?, ?, ?, ?, COALESCE(MAX(orden), 0) + 10 FROM carta_platos`,
    args: [id, d.seccion, d.nombre, d.descripcion, d.precio],
  });
  return id;
}
