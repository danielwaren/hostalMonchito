export const prerender = false;

import type { APIRoute } from "astro";
import { ESTADOS, SECCIONES, type Estado, type SeccionId } from "@/data/carta";
import { agregarPlato, cambiarEstadoPlato, editarPlato } from "@/lib/panel/carta";
import { sinSesion, volverA } from "@/lib/panel/respuestas";

const RUTA = "/panel/carta";

/** Vuelve al mismo plato, para no perder el lugar en la lista. */
const volverAlPlato = (id: string) =>
  new Response(null, {
    status: 303,
    headers: { Location: `${RUTA}?ok=${encodeURIComponent(id)}#${encodeURIComponent(id)}`, "Cache-Control": "no-store" },
  });

export const POST: APIRoute = async ({ request, locals }) => {
  const bloqueo = sinSesion(locals);
  if (bloqueo) return bloqueo;
  try {
    const form = await request.formData();
    const texto = (campo: string, largo: number) => String(form.get(campo) ?? "").trim().slice(0, largo);
    const accion = texto("accion", 20);
    const id = texto("id", 60);

    if (accion === "estado") {
      const estado = texto("estado", 10);
      if (!Object.hasOwn(ESTADOS, estado)) return volverA(RUTA);
      return (await cambiarEstadoPlato(id, estado as Estado)) ? volverAlPlato(id) : volverA(RUTA, "Ese plato ya no existe.");
    }

    if (accion === "editar" || accion === "agregar") {
      const nombre = texto("nombre", 120);
      const seccion = texto("seccion", 20);
      // Se acepta «$12.500», «12500» o vacío (la carta dirá «Consultar»).
      const crudo = texto("precio", 20);
      const cifras = crudo.replace(/[$.\s]/g, "");
      if (!nombre || !SECCIONES.some((s) => s.id === seccion)) return volverA(RUTA, "Falta el nombre del plato. No se guardó.");
      if (!/^\d{0,7}$/.test(cifras)) return volverA(RUTA, `No se guardó «${nombre}»: el precio «${crudo}» no es válido.`);
      const datos = {
        nombre,
        seccion: seccion as SeccionId,
        descripcion: texto("descripcion", 400),
        precio: Number(cifras) || null,
      };
      if (accion === "agregar") return volverAlPlato(await agregarPlato(datos));
      return (await editarPlato(id, datos)) ? volverAlPlato(id) : volverA(RUTA, "Ese plato ya no existe.");
    }
  } catch (error) {
    console.error("[panel] carta", error);
    return volverA(RUTA, "No se pudo guardar. Intente de nuevo.");
  }
  return volverA(RUTA);
};
