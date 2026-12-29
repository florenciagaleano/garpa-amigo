import type { NextConfig } from 'next';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// CSP preparada para Supabase y PostHog. Cuando se sumen anuncios (AdSense),
// agregar sus dominios acá (ver README, sección "Anuncios").
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://us-assets.i.posthog.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.supabase.co",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://us.i.posthog.com https://us-assets.i.posthog.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  'upgrade-insecure-requests',
].join('; ');

const noIndex = { key: 'X-Robots-Tag', value: 'noindex, nofollow' };
const noReferrer = { key: 'Referrer-Policy', value: 'no-referrer' };

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  env: {
    // Se muestra en el pie y en la configuración ("v0.2.0").
    NEXT_PUBLIC_APP_VERSION: pkg.version,
  },
  // Headers de seguridad. Van acá y no en netlify.toml porque en Netlify los de
  // netlify.toml no llegan a las páginas que arma Next.js.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: CSP },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        ],
      },
      // Los links de invitación y de resumen nunca se mandan como "referer" ni se indexan.
      { source: '/u/:path*', headers: [noReferrer, noIndex] },
      { source: '/r/:path*', headers: [noReferrer, noIndex] },
      { source: '/g/:path*', headers: [noIndex] },
      { source: '/admin', headers: [noIndex] },
      { source: '/ajustes', headers: [noIndex] },
      // El service worker se revisa siempre (si no, las actualizaciones tardan en llegar).
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
        ],
      },
    ];
  },
};

export default nextConfig;
