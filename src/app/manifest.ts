import type { MetadataRoute } from 'next';

/** Manifest de la PWA: hace que la app se pueda instalar en el celular. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    // `id` fija la identidad de la PWA (la usan Chrome y el TWA): no cambiarlo nunca.
    id: '/',
    name: 'Garpa Amigo',
    short_name: 'Garpa Amigo',
    description: 'Dividí los gastos del viaje, la salida o la casa sin pelearte.',
    lang: 'es-AR',
    categories: ['finance', 'utilities'],
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f5eee2',
    theme_color: '#0369a1',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
