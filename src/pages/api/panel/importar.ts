export const prerender = false;

import type { APIRoute } from "astro";
import { guardarCarga, leerProspectos } from "@/lib/panel/datos";
import { interpretarArchivos } from "@/lib/panel/importar";
import { sinSesion, volverA } from "@/lib/panel/respuestas";

export const POST: APIRoute = async ({ request, locals }) => {
  const bloqueo = sinSesion(locals);
  if (bloqueo) return bloqueo;
  try {
    const form = await request.formData();
    const archivos = await Promise.all(
      form
        .getAll("archivos")
        .filter((a): a is File => a instanceof File && a.size > 0)
        .map(async (a) => ({ nombre: a.name, texto: await a.text() })),
    );
    const guardados = new Map((await leerProspectos()).map((p) => [p.id, p.datos.empresa ?? ""]));
    const { omitidos, ...carga } = interpretarArchivos(archivos, guardados);
    await guardarCarga(carga);
    const partes = [
      `Cargados: ${carga.prospectos.length} prospectos, ${carga.borradores.length} borradores, ${carga.clientes.length} clientes y ${carga.documentos.length} documentos.`,
    ];
    if (omitidos.length) {
      const resto = omitidos.length > 5 ? ` y ${omitidos.length - 5} más` : "";
      partes.push(`No se cargaron: ${omitidos.slice(0, 5).join("; ")}${resto}.`);
    }
    return volverA(carga.prospectos.length ? "/panel" : "/panel/importar", partes.join(" "));
  } catch (error) {
    console.error("[panel] no se pudo importar", error);
    return volverA("/panel/importar", "No se pudo cargar. No se guardó nada; intenta de nuevo.");
  }
};
