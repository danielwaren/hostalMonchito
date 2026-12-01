// Datos y ayudas compartidas por la portada (/) y la página para empresas (/empresas).
// Los datos del negocio salen de prospeccion-monchito/CLAUDE.md §1: no inventar.
import fotos from './empresas-fotos.json';

export const SITIO = 'https://www.hostalmonchito.cl';
export const WA = 'https://wa.me/56962249178';
export const TELEFONO = '+56 9 6224 9178';
export const CORREO = 'hostalmonchito2023@gmail.com';
export const INSTAGRAM = 'https://www.instagram.com/hostalmonchito/';
export const AIRBNB = 'https://www.airbnb.cl/rooms/1580414508141954721';
export const MAPA = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Hostal El Monchito, Aguada de Dolores 01, Puerto Cisnes');
export const MAPA_EMBED = 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d1417.15760211598!2d-72.67915344441927!3d-44.73358576294675!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0xbdf4a556f9e268e7%3A0x408810f2b155272c!2sResidencial%20Monchito!5e0!3m2!1ses-419!2scl!4v1776830441764!5m2!1ses-419!2scl';

export const waTexto = (t: string) => `${WA}?text=${encodeURIComponent(t)}`;
export const pad = (n: number) => String(n).padStart(2, '0');

export type Foto = { grande: string; chica: string; srcset: string; vertical: boolean; lqip?: string };

const BASE = '/img/empresas/';
export const foto = (nombre: string): Foto => {
  const f = fotos.find((x) => x.nombre === nombre);
  if (!f) throw new Error(`Falta la foto ${nombre}`);
  return {
    grande: `${BASE}${nombre}-1600.webp`,
    chica: `${BASE}${nombre}-800.webp`,
    srcset: `${BASE}${nombre}-800.webp 800w, ${BASE}${nombre}-1600.webp 1600w`,
    vertical: f.vertical,
    lqip: f.lqip,
  };
};

/** Comedor con huéspedes (foto original del sitio, public/img/donde-comer-cisnes.webp). */
export const comedorGente: Foto = {
  grande: '/img/home/comedor-gente-1600.webp',
  chica: '/img/home/comedor-gente-800.webp',
  srcset: '/img/home/comedor-gente-800.webp 800w, /img/home/comedor-gente-1600.webp 1600w',
  vertical: false,
};

/** Baños compartidos (fotos del anuncio de Airbnb del propio hostal, 1200 px de origen). */
const bano = (n: string, lqip: string): Foto => ({
  grande: `/img/empresas/${n}-1200.webp`,
  chica: `/img/empresas/${n}-800.webp`,
  srcset: `/img/empresas/${n}-800.webp 800w, /img/empresas/${n}-1200.webp 1200w`,
  vertical: false,
  lqip,
});
export const banos = [
  { f: bano('bano-1', 'data:image/webp;base64,UklGRnwAAABXRUJQVlA4IHAAAACQBACdASoYABIAPu1irVAppSQisBgIATAdiWUAxNgPENxSQO6mfm+J0voARQAA/q8bq0z/Sk+Dpc0BrFUe3vlww2UwrE+OoRRDe1+ZMTXGrKTCiBbP3cHKnyTJ2gnIIyT5HFHYBHhNSuQGMELcwAAA'), alt: 'Baño compartido con ducha, lavamanos y ventana' },
  { f: bano('bano-2', 'data:image/webp;base64,UklGRooAAABXRUJQVlA4IH4AAAAQBQCdASoYABIAPu1kqk2ppaQiMAgBMB2JZACxHyGCdFGv3ytfrXpHKFJKuSEqUw5AAP5oA+XYPIw96DsTlHvmGVQpMmOpQLnEE2Yqq+DLooC0NLaa8bu5fWaOj/nnEaFmuiQpHcJOM/u8LRYvG8/uTB/cS8j3B82QcKUAAAA='), alt: 'Baño compartido con tina y ducha' },
];

export type Categoria = 'casa' | 'habitaciones' | 'banos' | 'cocina' | 'entorno';
export type ItemGaleria = { src: string; grande: string; alt: string; cat: Categoria; vertical: boolean; lqip?: string };

const deFoto = (n: string, alt: string, cat: Categoria): ItemGaleria => {
  const f = foto(n);
  return { src: f.chica, grande: f.grande, alt, cat, vertical: f.vertical, lqip: f.lqip };
};

/** Galería completa: las primeras 10 se ven al cargar; el resto con "Ver todas las fotos". */
export const galeria: ItemGaleria[] = [
  deFoto('exterior', 'Fachada del hostal y letrero del restaurante', 'casa'),
  deFoto('pieza-doble-1', 'Habitación doble con dos camas', 'habitaciones'),
  deFoto('bistec-a-lo-pobre', 'Bistec a lo pobre', 'cocina'),
  { src: comedorGente.chica, grande: comedorGente.grande, alt: 'Comedor con huéspedes almorzando', cat: 'casa', vertical: false },
  deFoto('pieza-individual', 'Habitación individual con escritorio', 'habitaciones'),
  deFoto('cazuela', 'Cazuela', 'cocina'),
  deFoto('pieza-matrimonial-2', 'Habitación doble con cama de dos plazas', 'habitaciones'),
  ...banos.map((b) => ({ src: b.f.chica, grande: b.f.grande, alt: b.alt, cat: 'banos' as Categoria, vertical: false, lqip: b.f.lqip })),
  deFoto('cheesecake-maracuya', 'Cheesecake de maracuyá', 'cocina'),
  deFoto('pasta-casera', 'Pasta fresca', 'cocina'),
  deFoto('pieza-doble-3', 'Habitación doble con techo de madera', 'habitaciones'),
  deFoto('carne-con-pure', 'Carne a la plancha con puré', 'cocina'),
  deFoto('pieza-matrimonial-1', 'Habitación doble con cama de dos plazas', 'habitaciones'),
  deFoto('pizza-salame', 'Pizza de salame', 'cocina'),
  deFoto('sandwich', 'Sándwich con papas fritas', 'cocina'),
  deFoto('pieza-doble-2', 'Habitación doble con dos camas', 'habitaciones'),
  deFoto('postres-para-llevar', 'Postres de la casa para llevar', 'cocina'),
  { src: '/img/home/fachada-lirios-810.webp', grande: '/img/home/fachada-lirios-810.webp', alt: 'Lirios blancos frente a la fachada del hostal', cat: 'casa', vertical: true },
  { src: '/img/home/cisnes-aereo-1024.webp', grande: '/img/home/cisnes-aereo-1024.webp', alt: 'Vista aérea de Puerto Cisnes junto al canal', cat: 'entorno', vertical: false },
  { src: '/img/home/cerro-700.webp', grande: '/img/home/cerro-1200.webp', alt: 'Cumbre nevada entre nubes, Región de Aysén', cat: 'entorno', vertical: true },
];

export const filtrosGaleria: { id: 'todo' | Categoria; nombre: string }[] = [
  { id: 'todo', nombre: 'Todo' },
  { id: 'casa', nombre: 'La casa' },
  { id: 'habitaciones', nombre: 'Habitaciones' },
  { id: 'banos', nombre: 'Baños' },
  { id: 'cocina', nombre: 'Cocina' },
  { id: 'entorno', nombre: 'Puerto Cisnes' },
];
