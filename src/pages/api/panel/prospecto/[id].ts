export const prerender = false;

import type { APIRoute } from "astro";
import { ESTADOS, etiquetaEstado } from "@/lib/panel/constantes";
import { cambiarEstado, guardarNotas } from "@/lib/panel/datos";
import { ID_VALIDO } from "@/lib/panel/importar";
import { sinSesion, volverA } from "@/lib/panel/respuestas";

export const POST: APIRoute = async ({ params, request, locals }) => {
  const bloqueo = sinSesion(locals);
  if (bloqueo) return bloqueo;
  const id = params.id ?? "";
  if (!ID_VALIDO.test(id)) return volverA("/panel");
  const ficha = `/panel/prospecto/${id}`;

  try {
    const form = await request.formData();
    const accion = form.get("accion");
    const estado = String(form.get("estado") ?? "");
    if (accion === "estado" && Object.hasOwn(ESTADOS, estado)) {
      const ok = await cambiarEstado(id, estado);
      return volverA(ficha, ok ? `Estado cambiado a «${etiquetaEstado(estado)}».` : undefined);
    }
    if (accion === "notas") {
      const ok = await guardarNotas(id, String(form.get("notas") ?? "").trim().slice(0, 5000));
      return volverA(ficha, ok ? "Notas guardadas." : undefined);
    }
  } catch (error) {
    console.error("[panel] no se pudo actualizar", id, error);
    return volverA(ficha, "No se pudo guardar. Intenta de nuevo.");
  }
  return volverA(ficha);
};
