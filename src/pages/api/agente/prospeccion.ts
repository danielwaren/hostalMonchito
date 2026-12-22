export const prerender = false;

/** Entrada del agente de búsqueda: lee la lista y sube resultados. Se protege con PROSPECCION_TOKEN. */
import type { APIRoute } from "astro";
import {
  DatosInvalidos,
  agenteAutorizado,
  agregarProspecto,
  descartarProspecto,
  guardarBorrador,
  guardarResumen,
  pasarACliente,
  renovarProspecto,
} from "@/lib/panel/agente";
import { leerClientes, leerProspectos, obtenerProspecto } from "@/lib/panel/datos";

const responder = (cuerpo: unknown, status = 200) =>
  Response.json(cuerpo, { status, headers: { "Cache-Control": "no-store" } });
const noAutorizado = () => responder({ error: "no autorizado" }, 401);

export const GET: APIRoute = async ({ request, url }) => {
  if (!agenteAutorizado(request)) return noAutorizado();
  const id = url.searchParams.get("id");
  if (id) {
    const prospecto = await obtenerProspecto(id);
    return prospecto ? responder(prospecto) : responder({ error: "no existe" }, 404);
  }
  const [prospectos, clientes] = await Promise.all([leerProspectos(), leerClientes()]);
  return responder({ prospectos, clientes });
};

export const POST: APIRoute = async ({ request }) => {
  if (!agenteAutorizado(request)) return noAutorizado();
  try {
    const { accion, id, datos, contenido } = await request.json();
    switch (accion) {
      case "agregar":
        return responder({ id: await agregarProspecto(datos) }, 201);
      case "renovar":
        return responder({ ok: await renovarProspecto(String(id), datos) });
      case "borrador":
        return responder({ ok: await guardarBorrador(String(id), String(contenido ?? "")) });
      case "cliente":
        return responder({ ok: await pasarACliente(String(id)) });
      case "descartar":
        return responder({ ok: await descartarProspecto(String(id)) });
      case "resumen":
        await guardarResumen(String(contenido ?? ""));
        return responder({ ok: true });
      default:
        return responder({ error: "accion desconocida" }, 400);
    }
  } catch (error) {
    if (error instanceof DatosInvalidos || error instanceof SyntaxError) {
      return responder({ error: error.message }, 400);
    }
    console.error("[agente] no se pudo guardar", error);
    return responder({ error: "no se pudo guardar" }, 500);
  }
};
