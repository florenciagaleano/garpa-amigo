import type { Metadata } from 'next';

/** Dirección pública. Netlify define URL en el build. */
export const SITIO = process.env.URL ?? 'https://garpa-amigo.netlify.app';

/** Páginas que queremos en Google. Los grupos (/g, /u, /r) nunca van acá: además tienen noindex. */
export const RUTAS_PUBLICAS = ['/', '/dividir-gastos-de-viaje', '/dividir-la-cuenta', '/privacidad', '/terminos'] as const;

export const TITULO_INICIO = 'Garpa Amigo: dividir gastos entre amigos, gratis';
export const DESCRIPCION_INICIO =
  'Dividí los gastos del viaje, el asado o la casa y mirá quién le paga a quién. Gratis, sin registrarse, en pesos y dólares.';

/** Título, descripción, dirección canónica y vista previa de una página pública. */
export function metadatos(o: { titulo: string; descripcion: string; ruta: (typeof RUTAS_PUBLICAS)[number]; completo?: boolean }): Metadata {
  return {
    title: o.completo ? { absolute: o.titulo } : o.titulo,
    description: o.descripcion,
    alternates: { canonical: o.ruta },
    openGraph: {
      type: 'website',
      locale: 'es_AR',
      siteName: 'Garpa Amigo',
      title: o.titulo,
      description: o.descripcion,
      url: o.ruta,
      images: [{ url: '/brand/logo.png', alt: 'Garpa Amigo' }],
    },
  };
}
