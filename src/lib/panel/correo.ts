/**
 * Une el Gmail del hostal con los prospectos: qué se envió, quién respondió,
 * qué rebotó, y qué borradores ya se dejaron en Gmail.
 * Se guardan solo fecha, remitente y asunto; el contenido queda en Gmail.
 */
import type { InStatement } from "@libsql/client";
import { client } from "@/lib/db";
import { parsearBorrador } from "./borrador";
import { leerClientes, licitacionAbierta, nombreDe, prepararTablas, type Prospecto } from "./datos";
import { CUENTA, ErrorCorreo, buscar, carpeta, conGmail, guardarBorrador, type Mensaje } from "./gmail";

export type Tipo = "enviado" | "respuesta" | "automatica" | "rebote" | "borrador";
export type Registro = { id: string; prospecto_id: string; tipo: Tipo; fecha: string; de: string; asunto: string; message_id: string };
export type Revision = { fecha: string; aviso: string };

let tablas: Promise<unknown> | undefined;
async function preparar() {
  await prepararTablas();
  tablas ??= client
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS prospeccion_correos (
          id TEXT PRIMARY KEY,
          prospecto_id TEXT NOT NULL,
          tipo TEXT NOT NULL,
          fecha TEXT NOT NULL,
          de TEXT NOT NULL DEFAULT '',
          asunto TEXT NOT NULL DEFAULT '',
          message_id TEXT NOT NULL DEFAULT ''
        )`,
        `CREATE TABLE IF NOT EXISTS prospeccion_revision (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          fecha TEXT NOT NULL,
          aviso TEXT NOT NULL DEFAULT ''
        )`,
      ],
      "write",
    )
    .catch((error) => {
      tablas = undefined;
      throw error;
    });
  await tablas;
}

export async function leerCorreos(prospectoId?: string): Promise<Registro[]> {
  await preparar();
  const r = await client.execute(
    prospectoId
      ? { sql: "SELECT * FROM prospeccion_correos WHERE prospecto_id = ? ORDER BY fecha DESC", args: [prospectoId] }
      : "SELECT * FROM prospeccion_correos ORDER BY fecha DESC",
  );
  return r.rows.map((f) => ({
    id: String(f.id),
    prospecto_id: String(f.prospecto_id),
    tipo: String(f.tipo) as Tipo,
    fecha: String(f.fecha),
    de: String(f.de),
    asunto: String(f.asunto),
    message_id: String(f.message_id),
  }));
}

export async function ultimaRevision(): Promise<Revision | null> {
  await preparar();
  const f = (await client.execute("SELECT fecha, aviso FROM prospeccion_revision WHERE id = 1")).rows[0];
  return f ? { fecha: String(f.fecha), aviso: String(f.aviso) } : null;
}

const anotarRevision = (aviso: string) =>
  client.execute({
    sql: `INSERT INTO prospeccion_revision (id, fecha, aviso) VALUES (1, ?, ?)
          ON CONFLICT (id) DO UPDATE SET fecha = excluded.fecha, aviso = excluded.aviso`,
    args: [new Date().toISOString(), aviso],
  });

async function leerConBorrador(): Promise<Prospecto[]> {
  await preparar();
  const r = await client.execute("SELECT * FROM prospeccion_prospectos ORDER BY id");
  return r.rows.map((f) => ({
    id: String(f.id),
    datos: JSON.parse(String(f.datos)),
    estado: String(f.estado),
    notas: String(f.notas),
    fecha_ultimo_contacto: String(f.fecha_ultimo_contacto),
    borrador_md: String(f.borrador_md),
  }));
}

/** Abre un mensaje en el Gmail del hostal. */
export const enlaceGmail = (r: Registro) =>
  `https://mail.google.com/mail/?authuser=${CUENTA}${r.message_id ? `#search/${encodeURIComponent(`rfc822msgid:${r.message_id.replace(/^<|>$/g, "")}`)}` : "#drafts"}`;

// ---------------------------------------------------------------- Borradores

const CORREO = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

/** El correo listo para dejar en Gmail, o null si falta algo o no corresponde escribir. */
export function correoListo(p: Prospecto): { para: string; asunto: string; texto: string } | null {
  if (!["borrador_listo", "aprobado"].includes(p.estado) || licitacionAbierta(p)) return null;
  const b = parsearBorrador(p.borrador_md);
  const para = (b?.meta.para?.match(CORREO) ?? []).join(", ");
  const asunto = b?.meta.asunto ?? "";
  const texto = b?.secciones.find((s) => s.titulo.toLowerCase() === "correo")?.texto ?? "";
  if (!para || !asunto || !texto || b!.crudo.includes("[PENDIENTE")) return null;
  return { para, asunto, texto };
}

/** Dominios de correo gratuito: ahí solo vale la dirección exacta, no el dominio. */
const GENERICOS = /^(gmail|googlemail|hotmail|outlook|live|yahoo|icloud|msn|me|proton|protonmail|vtr|entel|terra|tie)\./;
const dominioDe = (correo: string) => correo.split("@")[1] ?? "";
const simple = (nombre: string) => nombre.normalize("NFD").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
const claveBorrador = (id: string) => `borrador:${id}`;

/** Prospectos con el correo listo que todavía no están en los borradores de Gmail. */
export async function borradoresPorDejar(): Promise<Prospecto[]> {
  const hechos = new Set((await leerCorreos()).filter((r) => r.tipo === "borrador").map((r) => r.prospecto_id));
  // A un cliente actual no se le escribe como prospecto, aunque su ficha siga con borrador.
  const clientes = await leerClientes();
  const nombres = new Set(clientes.map((c) => simple(c.empresa)));
  const dominios = new Set(clientes.map((c) => c.dominio).filter((d) => d && !GENERICOS.test(d)));
  const esCliente = (p: Prospecto) =>
    nombres.has(simple(nombreDe(p))) || (correoListo(p)?.para.toLowerCase().split(", ") ?? []).some((c) => dominios.has(dominioDe(c)));
  return (await leerConBorrador()).filter((p) => !hechos.has(p.id) && correoListo(p) && !esCliente(p));
}

/** Deja borradores en Gmail: uno, o todos los que faltan. `repetir` vuelve a crear uno ya dejado. */
export async function dejarBorradores(id?: string, repetir = false): Promise<number> {
  await preparar();
  if (id && repetir) await client.execute({ sql: "DELETE FROM prospeccion_correos WHERE id = ?", args: [claveBorrador(id)] });
  const pendientes = (await borradoresPorDejar()).filter((p) => !id || p.id === id);
  if (pendientes.length === 0) return 0;

  return conGmail(async (gmail) => {
    const destino = await carpeta(gmail, "\\Drafts");
    let dejados = 0;
    for (const p of pendientes) {
      const correo = correoListo(p)!;
      // Se anota antes de crearlo: dos toques seguidos no dejan dos borradores.
      const reserva = await client.execute({
        sql: "INSERT OR IGNORE INTO prospeccion_correos (id, prospecto_id, tipo, fecha, asunto) VALUES (?, ?, 'borrador', ?, ?)",
        args: [claveBorrador(p.id), p.id, new Date().toISOString(), correo.asunto],
      });
      if (reserva.rowsAffected === 0) continue;
      try {
        await guardarBorrador(gmail, destino, correo);
        dejados++;
      } catch (error) {
        await client.execute({ sql: "DELETE FROM prospeccion_correos WHERE id = ?", args: [claveBorrador(p.id)] });
        console.error("[panel] borrador en Gmail", p.id, error);
        throw new ErrorCorreo(`Gmail falló en «${nombreDe(p)}». Quedaron ${dejados} borradores; puedes reintentar los que faltan.`);
      }
    }
    return dejados;
  });
}

// ---------------------------------------------------------------- Respuestas

const esRebote = (de: string) => /^(mailer-daemon|postmaster)@/.test(de);

/** Junta de a pocos para no pasar el largo máximo de una búsqueda. */
const enGrupos = (lista: string[], n = 20) =>
  Array.from({ length: Math.ceil(lista.length / n) }, (_, i) => lista.slice(i * n, (i + 1) * n));

function unicos(mapa: Map<string, string | null>, clave: string, id: string) {
  // Compartido por dos prospectos: no se puede saber de cuál es.
  mapa.set(clave, mapa.has(clave) && mapa.get(clave) !== id ? null : id);
}

async function buscarMovimientos(prospectos: Prospecto[]): Promise<{ prospectoId: string; tipo: Tipo; m: Mensaje }[]> {
  const porCorreo = new Map<string, string | null>();
  const porDominio = new Map<string, string | null>();
  const creado = new Map(prospectos.map((p) => [p.id, (p.datos.creado ?? "").slice(0, 10)]));
  for (const p of prospectos) {
    const para = parsearBorrador(p.borrador_md)?.meta.para?.match(CORREO) ?? p.datos.contacto?.match(CORREO) ?? [];
    for (const correo of para.map((c) => c.toLowerCase())) {
      unicos(porCorreo, correo, p.id);
      if (!GENERICOS.test(dominioDe(correo))) unicos(porDominio, dominioDe(correo), p.id);
    }
  }
  if (porCorreo.size === 0) return [];

  return conGmail(async (gmail) => {
    const enviados = await carpeta(gmail, "\\Sent");
    const todos = await carpeta(gmail, "\\All");
    const encontrados = new Map<string, { prospectoId: string; tipo: Tipo; m: Mensaje }>();
    const hilos = new Map<string, string>();
    const primerEnvio = new Map<string, Date>();

    await gmail.mailboxOpen(enviados, { readOnly: true });
    for (const grupo of enGrupos([...porCorreo.keys()])) {
      for (const m of await buscar(gmail, { gmraw: `newer_than:180d to:(${grupo.join(" OR ")})` })) {
        const prospectoId = m.para.map((c) => porCorreo.get(c)).find(Boolean);
        // Lo escrito antes de que existiera el prospecto es de otra conversación.
        if (!prospectoId || m.fecha.toISOString().slice(0, 10) < creado.get(prospectoId)!) continue;
        encontrados.set(m.id, { prospectoId, tipo: "enviado", m });
        hilos.set(m.hilo, prospectoId);
        const previo = primerEnvio.get(prospectoId);
        if (!previo || m.fecha < previo) primerEnvio.set(prospectoId, m.fecha);
      }
    }
    if (hilos.size === 0) return [];

    const recibido = (prospectoId: string, m: Mensaje) => {
      if (m.de === CUENTA || encontrados.has(m.id) || m.fecha < primerEnvio.get(prospectoId)!) return;
      const tipo: Tipo = esRebote(m.de) ? "rebote" : m.automatico ? "automatica" : "respuesta";
      encontrados.set(m.id, { prospectoId, tipo, m });
    };

    await gmail.mailboxOpen(todos, { readOnly: true });
    // Todo lo que llegó en el mismo hilo, aunque conteste otra persona.
    for (const [threadId, prospectoId] of hilos) {
      for (const m of await buscar(gmail, { threadId })) recibido(prospectoId, m);
    }
    // Y lo que la empresa escribió en un correo aparte, salvo sus boletines.
    const contactados = new Set(primerEnvio.keys());
    const remitentes = [
      ...[...porCorreo].filter(([, id]) => id && contactados.has(id)).map(([c]) => c),
      ...[...porDominio].filter(([, id]) => id && contactados.has(id)).map(([d]) => d),
    ];
    for (const grupo of enGrupos(remitentes)) {
      for (const m of await buscar(gmail, { gmraw: `newer_than:180d from:(${grupo.join(" OR ")})` })) {
        const prospectoId = porCorreo.get(m.de) ?? porDominio.get(dominioDe(m.de));
        if (prospectoId && contactados.has(prospectoId) && !m.masivo) recibido(prospectoId, m);
      }
    }
    return [...encontrados.values()];
  });
}

const fechaChile = (f: Date) => f.toLocaleDateString("sv-SE", { timeZone: "America/Santiago" });
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Revisa Gmail y actualiza los prospectos. Cada mensaje cambia un estado una sola vez. */
export async function revisarCorreo(): Promise<{ aviso: string; cambios: boolean }> {
  try {
    const prospectos = (await leerConBorrador()).filter((p) => !["descartado", "cliente_actual"].includes(p.estado));
    const movimientos = await buscarMovimientos(prospectos);
    const conocidos = new Set((await leerCorreos()).map((r) => r.id));
    const nuevos = movimientos
      .filter(({ m }) => !conocidos.has(m.id))
      .sort((a, b) => a.m.fecha.getTime() - b.m.fecha.getTime());

    const sentencias: InStatement[] = nuevos.flatMap(({ prospectoId, tipo, m }) => {
      const registro: InStatement = {
        sql: `INSERT OR IGNORE INTO prospeccion_correos (id, prospecto_id, tipo, fecha, de, asunto, message_id) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [m.id, prospectoId, tipo, m.fecha.toISOString(), m.de, m.asunto.slice(0, 300), m.messageId],
      };
      if (tipo !== "enviado" && tipo !== "respuesta") return [registro];
      const [estado, desde] =
        tipo === "enviado"
          ? ["enviado", "('nuevo', 'borrador_listo', 'aprobado')"]
          : ["respondió", "('nuevo', 'borrador_listo', 'aprobado', 'enviado')"];
      return [
        registro,
        {
          sql: `UPDATE prospeccion_prospectos SET estado = ?, fecha_ultimo_contacto = ?, actualizado = CURRENT_TIMESTAMP
                WHERE id = ? AND estado IN ${desde}`,
          args: [estado, fechaChile(m.fecha), prospectoId],
        },
      ];
    });
    if (sentencias.length) await client.batch(sentencias, "write");

    const cuantos = (tipo: Tipo) => nuevos.filter((n) => n.tipo === tipo).length;
    const partes = [
      cuantos("respuesta") && plural(cuantos("respuesta"), "respuesta nueva", "respuestas nuevas"),
      cuantos("rebote") && plural(cuantos("rebote"), "correo rebotado", "correos rebotados"),
      cuantos("automatica") && plural(cuantos("automatica"), "respuesta automática", "respuestas automáticas"),
      cuantos("enviado") && plural(cuantos("enviado"), "envío registrado", "envíos registrados"),
    ].filter(Boolean);
    const aviso = partes.length ? `${partes.join(", ")}.` : "Sin novedades.";
    await anotarRevision(aviso);
    return { aviso, cambios: nuevos.length > 0 };
  } catch (error) {
    console.error("[panel] revisar correo", error);
    const aviso = error instanceof ErrorCorreo ? error.message : "No se pudo revisar el correo. Intenta de nuevo.";
    await anotarRevision(aviso).catch(() => {});
    return { aviso, cambios: false };
  }
}
