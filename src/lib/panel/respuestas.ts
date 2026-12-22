/** Vuelve a una página del panel tras un formulario, con un aviso opcional. */
export function volverA(ruta: string, aviso?: string): Response {
  const Location = aviso ? `${ruta}?aviso=${encodeURIComponent(aviso)}` : ruta;
  return new Response(null, { status: 303, headers: { Location, "Cache-Control": "no-store" } });
}

/** Segunda barrera, además del middleware: toda ruta de /api/panel exige sesión. */
export const sinSesion = (locals: App.Locals) =>
  locals.user ? null : new Response("Sin sesión", { status: 401 });
