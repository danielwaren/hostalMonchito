/** Etiquetas y colores del panel de prospección (mismas claves que tallerzur.cl/panel). */
export const ESTADOS: Record<string, { etiqueta: string; clase: string }> = {
  nuevo: { etiqueta: "Nuevo", clase: "bg-slate-100 text-slate-700" },
  borrador_listo: { etiqueta: "Borrador listo", clase: "bg-sky-100 text-sky-800" },
  aprobado: { etiqueta: "Aprobado", clase: "bg-violet-100 text-violet-800" },
  enviado: { etiqueta: "Enviado", clase: "bg-amber-100 text-amber-800" },
  "respondió": { etiqueta: "Respondió", clase: "bg-emerald-100 text-emerald-800" },
  descartado: { etiqueta: "Descartado", clase: "bg-slate-200 text-slate-500" },
  cliente_actual: { etiqueta: "Cliente actual", clase: "bg-teal-100 text-teal-800" },
};

export const PRIORIDADES: Record<string, { etiqueta: string; punto: string; clase: string }> = {
  alta: { etiqueta: "Alta", punto: "🔴", clase: "text-red-700" },
  media: { etiqueta: "Media", punto: "🟠", clase: "text-orange-600" },
  baja: { etiqueta: "Baja", punto: "⚪", clase: "text-slate-500" },
};

export const SEGMENTOS: Record<string, string> = {
  acuicola: "Faenas acuícolas",
  construccion: "Construcción y obras",
  publico: "Sector público",
  turismo: "Turismo de grupos",
};

/** "ciudad_matriz" → "Ciudad matriz" */
export const legible = (clave: string) => {
  const t = clave.replace(/_/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export const etiquetaEstado = (estado: string) => ESTADOS[estado]?.etiqueta ?? legible(estado);
export const etiquetaSegmento = (segmento: string) => SEGMENTOS[segmento] ?? legible(segmento);
