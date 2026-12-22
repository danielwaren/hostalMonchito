import { Marked } from "marked";

/** Borradores: frontmatter simple + secciones "## Título". */
export interface Borrador {
  meta: Record<string, string>;
  secciones: { titulo: string; texto: string }[];
  crudo: string;
}

export function parsearBorrador(original: string): Borrador | null {
  const crudo = original.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  if (!crudo.trim()) return null;
  const meta: Record<string, string> = {};
  let cuerpo = crudo;
  const fm = crudo.match(/^---\n([\s\S]*?)\n---\n?/);
  if (fm) {
    for (const linea of fm[1].split("\n")) {
      const m = linea.match(/^([\w-]+):\s*(.*)$/);
      if (m) meta[m[1].toLowerCase()] = m[2].trim().replace(/^["']|["']$/g, "");
    }
    cuerpo = crudo.slice(fm[0].length);
  }
  const secciones = cuerpo.split(/^## /m).slice(1).map((bloque) => {
    const [titulo, ...resto] = bloque.split("\n");
    return { titulo: titulo.trim(), texto: resto.join("\n").trim() };
  });
  return { meta, secciones, crudo };
}

const escapar = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const urlSegura = (url: string) => (/^(https?:|mailto:)/i.test(url.trim()) ? url.trim() : "");

/** Los borradores citan sitios ajenos: el HTML crudo se muestra como texto. */
const md = new Marked({
  gfm: true,
  renderer: {
    html({ text }) {
      return escapar(text);
    },
    image({ text }) {
      return escapar(text);
    },
    link({ href, tokens }) {
      const texto = this.parser.parseInline(tokens);
      const url = urlSegura(href);
      return url ? `<a href="${escapar(url)}" target="_blank" rel="noopener noreferrer">${texto}</a>` : texto;
    },
  },
});

export const aHtml = (texto: string) => md.parse(texto, { async: false }) as string;
