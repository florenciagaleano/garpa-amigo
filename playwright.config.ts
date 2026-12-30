import { defineConfig } from '@playwright/test';

// Pruebas de pantallas con datos inventados: nunca tocan la base real (ver pantallas/datos.ts).
// Compilan aparte con una dirección de Supabase que no existe; todo pedido a esa dirección se responde acá.
const SUPABASE = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://pruebas.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'clave-inventada-para-pruebas',
  NEXT_PUBLIC_POSTHOG_KEY: '',
};

export default defineConfig({
  testDir: 'pantallas',
  testMatch: '*.spec.ts',
  outputDir: 'test-results',
  globalTeardown: './pantallas/galeria.ts',
  fullyParallel: true,
  forbidOnly: true,
  workers: 3,
  timeout: 60_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4174',
    channel: 'chrome', // El Chrome instalado: en la compu y en GitHub ya viene.
    serviceWorkers: 'block',
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
    reducedMotion: 'reduce',
  },
  webServer: {
    command: 'npm run build && npx next start -H 127.0.0.1 -p 4174',
    url: 'http://127.0.0.1:4174/privacidad',
    env: SUPABASE,
    timeout: 240_000,
    reuseExistingServer: false,
  },
});
