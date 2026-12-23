import { defineMiddleware } from "astro:middleware";
import { getSession } from "auth-astro/server";

const ALLOWED_EMAILS = [
  "danielguz.ga@gmail.com",
  "hostalmonchito2023@gmail.com",
];

const PUBLIC_PATHS = [
  "/",
  "/login",
  "/Contacto",
  "/hospedaje-puerto-cisnes",
  "/carta",
  // Página para empresas: la enlazan los correos de prospección.
  "/empresas",
  // Lo llaman visitantes anónimos desde las páginas públicas: si se
  // protege, no se registra ninguna visita.
  "/api/track",
  // Lo usa el agente de búsqueda, sin sesión: exige una clave propia.
  "/api/agente/prospeccion",
  // Los tiene que poder leer Google sin sesión.
  "/sitemap.xml",
  "/robots.txt",
];

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;

  if (
    PUBLIC_PATHS.includes(pathname) ||
    pathname.startsWith("/blog") ||
    pathname.startsWith("/api/auth") ||
    // Voucher compartido: lo abre el cliente, que no tiene sesión. El acceso
    // lo restringe el token aleatorio del enlace, no la sesión.
    pathname.startsWith("/v/") ||
    pathname.startsWith("/api/voucher-img/") ||
    // Muestras de rediseño, temporales: se eliminan al elegir dirección.
    pathname.startsWith("/muestra") ||
    pathname.startsWith("/_")
  ) {
    return next();
  }

  const esPanel = pathname === "/panel" || pathname.startsWith("/panel/");
  const session = await getSession(context.request);
  const email = session?.user?.email ?? "";

  if (!session?.user || !ALLOWED_EMAILS.includes(email)) {
    // Quien abre el panel desde el teléfono vuelve ahí después de entrar.
    return context.redirect(esPanel ? `/login?volver=${pathname === "/panel/carta" ? pathname : "/panel"}` : "/login");
  }

  context.locals.user = session.user;

  const respuesta = await next();
  if (esPanel) {
    respuesta.headers.set("X-Robots-Tag", "noindex, nofollow");
    respuesta.headers.set("Cache-Control", "private, no-store");
  }
  return respuesta;
});
