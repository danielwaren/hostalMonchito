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

  const session = await getSession(context.request);
  const email = session?.user?.email ?? "";

  if (!session?.user || !ALLOWED_EMAILS.includes(email)) {
    return context.redirect("/login");
  }

  context.locals.user = session.user;

  return next();
});
