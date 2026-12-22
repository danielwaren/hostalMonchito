export const prerender = false;

import type { APIRoute } from "astro";
import { SEGMENTOS } from "@/lib/panel/constantes";
import { eliminarCliente, guardarCliente } from "@/lib/panel/datos";
import { sinSesion, volverA } from "@/lib/panel/respuestas";

export const POST: APIRoute = async ({ request, locals }) => {
  const bloqueo = sinSesion(locals);
  if (bloqueo) return bloqueo;
  const ruta = "/panel/clientes";
  try {
    const form = await request.formData();
    const texto = (campo: string, largo: number) => String(form.get(campo) ?? "").trim().slice(0, largo);
    const empresa = texto("empresa", 200);
    if (!empresa) return volverA(ruta);
    if (form.get("accion") === "eliminar") {
      await eliminarCliente(empresa);
      return volverA(ruta, `Se quitó «${empresa}».`);
    }
    if (form.get("accion") === "agregar") {
      const segmento = texto("segmento", 50);
      await guardarCliente({
        empresa,
        dominio: texto("dominio", 200).toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0],
        segmento: Object.hasOwn(SEGMENTOS, segmento) ? segmento : "",
        notas: texto("notas", 1000),
      });
      return volverA(ruta, `Se agregó «${empresa}».`);
    }
  } catch (error) {
    console.error("[panel] clientes", error);
    return volverA(ruta, "No se pudo guardar. Intenta de nuevo.");
  }
  return volverA(ruta);
};
