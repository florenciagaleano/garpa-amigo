import { assetLinksResponse } from '@/lib/twa/assetlinks';

// Se arma en cada pedido con las variables del servidor (ver src/lib/twa/assetlinks.ts).
export const dynamic = 'force-dynamic';

export function GET() {
  return assetLinksResponse({
    ANDROID_PACKAGE_NAME: process.env.ANDROID_PACKAGE_NAME,
    ANDROID_SHA256_FINGERPRINTS: process.env.ANDROID_SHA256_FINGERPRINTS,
  });
}
