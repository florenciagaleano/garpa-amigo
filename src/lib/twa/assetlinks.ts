/**
 * Digital Asset Links: le prueba a Android que la app de Play (TWA) y esta web son
 * de la misma dueña. Sin este archivo la app abre con la barra de direcciones arriba.
 *
 * Se arma con dos variables de entorno de Netlify (las carga Flor, no son secretas):
 * - ANDROID_PACKAGE_NAME: el ID de la app en Play (ej: com.garpaamigo.app).
 * - ANDROID_SHA256_FINGERPRINTS: huellas SHA-256 separadas por coma. Van las dos de
 *   Play Console → Integridad de la app: la de la clave de firma de apps y la de la
 *   clave de subida.
 * Doc oficial: https://developer.android.com/training/app-links/verify-android-applinks
 */

export type AssetLinksEnv = {
  ANDROID_PACKAGE_NAME?: string;
  ANDROID_SHA256_FINGERPRINTS?: string;
};

export type AssetLinkStatement = {
  relation: string[];
  target: { namespace: 'android_app'; package_name: string; sha256_cert_fingerprints: string[] };
};

export type AssetLinksResult =
  | { ok: true; statements: AssetLinkStatement[] }
  | { ok: false; error: string };

// Reglas de Android para el package: al menos dos partes, cada una empieza con letra.
const PACKAGE_RE = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;
// 32 bytes en hexadecimal separados por ":" (como lo muestra Play Console).
const FINGERPRINT_RE = /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/;

export function buildAssetLinks(env: AssetLinksEnv): AssetLinksResult {
  const pkg = env.ANDROID_PACKAGE_NAME?.trim() ?? '';
  const raw = env.ANDROID_SHA256_FINGERPRINTS?.trim() ?? '';

  // Todavía sin configurar: lista vacía (es un archivo válido que no habilita nada).
  if (!pkg && !raw) return { ok: true, statements: [] };
  if (!pkg) return { ok: false, error: 'Falta ANDROID_PACKAGE_NAME.' };
  if (!PACKAGE_RE.test(pkg)) return { ok: false, error: 'ANDROID_PACKAGE_NAME no es un ID de Android válido.' };

  const fingerprints = [...new Set(raw.split(/[,\s]+/).map((f) => f.trim().toUpperCase()).filter(Boolean))];
  if (fingerprints.length === 0) return { ok: false, error: 'Falta ANDROID_SHA256_FINGERPRINTS.' };
  const bad = fingerprints.filter((f) => !FINGERPRINT_RE.test(f));
  if (bad.length > 0) {
    return {
      ok: false,
      error: `Huella SHA-256 inválida (${bad.length}). Copiala de Play Console tal cual: 32 pares de caracteres separados por ":".`,
    };
  }

  return {
    ok: true,
    statements: [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: fingerprints },
      },
    ],
  };
}

/** Respuesta HTTP: 200 + application/json si está bien; 500 con el motivo si la config está mal. */
export function assetLinksResponse(env: AssetLinksEnv): Response {
  const result = buildAssetLinks(env);
  const headers = {
    'Content-Type': 'application/json',
    // Poco cache: si Flor corrige una huella, Google la ve enseguida.
    'Cache-Control': 'public, max-age=300',
  };
  if (!result.ok) {
    // El error no se cachea: apenas Flor corrige la variable (y redeploya) se ve bien.
    return new Response(JSON.stringify({ error: result.error }), {
      status: 500,
      headers: { ...headers, 'Cache-Control': 'no-store' },
    });
  }
  return new Response(JSON.stringify(result.statements), { status: 200, headers });
}
