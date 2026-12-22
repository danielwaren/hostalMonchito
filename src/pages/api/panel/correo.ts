export const prerender = false;

import type { APIRoute } from "astro";
import { dejarBorradores, revisarCorreo } from "@/lib/panel/correo";
import { ErrorCorreo } from "@/lib/panel/gmail";
import { ID_VALIDO } from "@/lib/panel/importar";
import { sinSesion, volverA } from "@/lib/panel/respuestas";

export const POST: APIRoute = async ({ request, locals }) => {
  const bloqueo = sinSesion(locals);
  if (bloqueo) return bloqueo;
  const form = await request.formData();
  const accion = form.get("accion");

  if (accion === "revisar") {
    const resultado = await revisarCorreo();
    // La revisión automática del panel pide JSON; el botón vuelve a la página.
    if (request.headers.get("accept") === "application/json") return Response.json(resultado);
    return volverA("/panel", `Correo del hostal: ${resultado.aviso}`);
  }

  if (accion === "borradores") {
    const id = String(form.get("id") ?? "");
    if (id && !ID_VALIDO.test(id)) return volverA("/panel");
    const ruta = id ? `/panel/prospecto/${id}` : "/panel";
    try {
      const n = await dejarBorradores(id || undefined, form.get("repetir") === "1");
      if (n === 0) return volverA(ruta, "No había borradores listos por dejar en Gmail.");
      return volverA(ruta, n === 1 ? "Quedó 1 borrador en Gmail. Revísalo y envíalo desde ahí." : `Quedaron ${n} borradores en Gmail. Revísalos y envíalos desde ahí.`);
    } catch (error) {
      console.error("[panel] dejar borradores", error);
      return volverA(ruta, error instanceof ErrorCorreo ? error.message : "No se pudo dejar el borrador en Gmail. Intenta de nuevo.");
    }
  }
  return volverA("/panel");
};
