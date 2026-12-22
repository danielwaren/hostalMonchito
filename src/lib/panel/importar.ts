import Papa from "papaparse";
import { parsearBorrador } from "./borrador";
import type { Carga } from "./datos";

export const ID_VALIDO = /^[\w-]{1,40}$/;
const base = (ruta: string) => ruta.split(/[\\/]/).pop() ?? ruta;

/**
 * Reconoce los archivos de la prospección:
 *  - CSV con columna `id`: los prospectos, con todas sus columnas.
 *  - CSV con columna `empresa` y sin `id`: los clientes actuales.
 *  - .md con `id:` en su encabezado, o nombrado en la columna `borrador`: borradores.
 *    También pueden venir dentro del CSV, en la columna `borrador_md`.
 *  - cualquier otro .md: documentos (p. ej. el resumen).
 * Lo que no se reconoce se informa en `omitidos`, nunca se descarta en silencio.
 */
export function interpretarArchivos(
  archivos: { nombre: string; texto: string }[],
  guardados: Map<string, string>,
): Carga & { omitidos: string[] } {
  const omitidos: string[] = [];
  const porId = new Map<string, Record<string, string>>();
  const borradores: Carga["borradores"] = [];
  const clientes: Carga["clientes"] = [];

  for (const a of archivos.filter((x) => /\.csv$/i.test(x.nombre))) {
    const { data, meta } = Papa.parse<Record<string, string>>(a.texto.replace(/^\uFEFF/, ""), {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (h) => h.trim().toLowerCase(),
    });
    if (!meta.fields?.includes("id")) {
      if (!meta.fields?.includes("empresa")) {
        omitidos.push(`${base(a.nombre)} (no tiene columna id ni empresa)`);
        continue;
      }
      for (const f of data) {
        const [empresa, dominio, segmento, notas] = [f.empresa, f.dominio, f.segmento, f.notas].map((v) => (v ?? "").trim());
        if (empresa) clientes.push({ empresa, dominio, segmento, notas });
      }
      continue;
    }
    data.forEach((fila, i) => {
      const { borrador_md, ...limpia }: Record<string, string> = Object.fromEntries(
        meta.fields!.filter(Boolean).map((k) => [k, String(fila[k] ?? "").trim()]),
      );
      const otra = guardados.get(limpia.id);
      if (otra && limpia.empresa && otra !== limpia.empresa) {
        omitidos.push(`${limpia.id} ${limpia.empresa} (en el panel ese código es de ${otra})`);
      } else if (ID_VALIDO.test(limpia.id)) {
        porId.set(limpia.id, limpia);
        if (borrador_md) borradores.push({ id: limpia.id, contenido: borrador_md });
      } else omitidos.push(`${base(a.nombre)}, fila ${i + 2} (id vacío o inválido)`);
    });
  }

  const prospectos = [...porId.values()];
  const conocidos = new Set([...guardados.keys(), ...porId.keys()]);
  const idPorArchivo = new Map(prospectos.filter((p) => p.borrador).map((p) => [base(p.borrador), p.id]));
  const documentos: Carga["documentos"] = [];

  for (const a of archivos.filter((x) => !/\.csv$/i.test(x.nombre))) {
    const nombre = base(a.nombre);
    if (!/\.md$/i.test(nombre)) {
      omitidos.push(`${nombre} (solo se cargan .csv y .md)`);
      continue;
    }
    const id = parsearBorrador(a.texto)?.meta.id || idPorArchivo.get(nombre);
    if (!id) documentos.push({ nombre, contenido: a.texto });
    else if (conocidos.has(id)) borradores.push({ id, contenido: a.texto });
    else omitidos.push(`${nombre} (no existe el prospecto ${id})`);
  }
  return { prospectos, borradores, documentos, clientes, omitidos };
}
