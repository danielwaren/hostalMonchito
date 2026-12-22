/**
 * Conexión al Gmail del hostal por IMAP, con la contraseña de aplicación que
 * está en Vercel (GMAIL_USER y GMAIL_PASS). Solo lee mensajes y guarda
 * borradores: aquí no hay ninguna función que envíe correos.
 */
import { ImapFlow } from "imapflow";
import MailComposer from "nodemailer/lib/mail-composer";

export const CUENTA = "hostalmonchito2023@gmail.com";

export type Mensaje = {
  /** Id permanente de Gmail. */
  id: string;
  hilo: string;
  messageId: string;
  fecha: Date;
  de: string;
  para: string[];
  asunto: string;
  automatico: boolean;
  masivo: boolean;
};

/** Error con un texto que se puede mostrar tal cual en el panel. */
export class ErrorCorreo extends Error {}

/** Abre Gmail, ejecuta `tarea` y siempre cierra la conexión. */
export async function conGmail<T>(tarea: (gmail: ImapFlow) => Promise<T>): Promise<T> {
  const user = (process.env.GMAIL_USER ?? "").trim().toLowerCase();
  // Google muestra la contraseña de aplicación en grupos separados por espacios.
  const pass = (process.env.GMAIL_PASS ?? "").replace(/\s+/g, "");
  if (!user || !pass) throw new ErrorCorreo("Falta conectar el Gmail del hostal: no están GMAIL_USER y GMAIL_PASS en Vercel.");
  if (user !== CUENTA) throw new ErrorCorreo(`GMAIL_USER en Vercel no es ${CUENTA}; no se revisó ningún correo.`);

  const gmail = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user, pass },
    logger: false,
    connectionTimeout: 15_000,
    socketTimeout: 45_000,
  });
  // Un corte tardío llega como evento; sin esto, tumbaría la función.
  gmail.on("error", (error) => console.error("[panel] conexión con Gmail", error.message));

  try {
    await gmail.connect();
  } catch (error) {
    if ((error as { authenticationFailed?: boolean }).authenticationFailed) {
      throw new ErrorCorreo("Gmail no aceptó la clave guardada en Vercel. Hay que crear una contraseña de aplicación nueva.");
    }
    throw error;
  }
  try {
    return await tarea(gmail);
  } finally {
    await gmail.logout().catch(() => gmail.close());
  }
}

/** Ruta de una carpeta por su función: el nombre cambia según el idioma de Gmail. */
export async function carpeta(gmail: ImapFlow, uso: "\\All" | "\\Sent" | "\\Drafts"): Promise<string> {
  const encontrada = (await gmail.list()).find((c) => c.specialUse === uso);
  if (!encontrada) throw new ErrorCorreo(`Gmail no muestra por IMAP la carpeta ${uso.slice(1)}. Actívala en Gmail, Configuración, Etiquetas.`);
  return encontrada.path;
}

/** Busca en la carpeta abierta y trae solo los encabezados, nunca el contenido. */
export async function buscar(gmail: ImapFlow, consulta: { gmraw: string } | { threadId: string }): Promise<Mensaje[]> {
  const uids = await gmail.search(consulta, { uid: true });
  if (!uids || uids.length === 0) return [];
  const mensajes: Mensaje[] = [];
  const pedir = {
    envelope: true,
    internalDate: true,
    threadId: true,
    headers: ["auto-submitted", "x-autoreply", "precedence", "list-unsubscribe"],
  };
  for await (const m of gmail.fetch(uids, pedir, { uid: true })) {
    const cabeceras = m.headers?.toString("utf8") ?? "";
    mensajes.push({
      id: m.emailId ?? "",
      hilo: m.threadId ?? "",
      messageId: m.envelope?.messageId ?? "",
      fecha: new Date(m.internalDate ?? m.envelope?.date ?? Date.now()),
      de: (m.envelope?.from?.[0]?.address ?? "").toLowerCase(),
      para: [...(m.envelope?.to ?? []), ...(m.envelope?.cc ?? [])].map((d) => (d.address ?? "").toLowerCase()),
      asunto: m.envelope?.subject ?? "",
      automatico: /^auto-submitted:\s*(?!no\b)\S/im.test(cabeceras) || /^x-autoreply:/im.test(cabeceras) || /^precedence:\s*auto_reply/im.test(cabeceras),
      masivo: /^list-unsubscribe:/im.test(cabeceras),
    });
  }
  return mensajes.filter((m) => m.id);
}

const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Guarda un borrador en Gmail. No lo envía. */
export async function guardarBorrador(gmail: ImapFlow, carpetaBorradores: string, c: { para: string; asunto: string; texto: string }) {
  const mensaje = await new MailComposer({
    from: { name: "Hostal El Monchito", address: CUENTA },
    to: c.para,
    subject: c.asunto,
    text: c.texto,
    // Con la versión HTML, Gmail no corta las líneas al enviarlo.
    html: `<div>${escapar(c.texto).replace(/\r?\n/g, "<br>\n")}</div>`,
  })
    .compile()
    .build();
  if (!(await gmail.append(carpetaBorradores, mensaje, ["\\Draft"]))) throw new Error("Gmail no guardó el borrador");
}
