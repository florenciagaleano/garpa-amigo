import type { NextConfig } from 'next';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  env: {
    // Se muestra en el pie y en la configuración ("v0.2.0").
    NEXT_PUBLIC_APP_VERSION: pkg.version,
  },
  // Los headers de seguridad están en netlify.toml.
};

export default nextConfig;
