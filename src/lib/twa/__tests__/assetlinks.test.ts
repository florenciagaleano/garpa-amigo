import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@supabase/ssr', () => ({ createServerClient: vi.fn() }));

import { config as proxyConfig } from '@/proxy';
import { assetLinksResponse, buildAssetLinks } from '../assetlinks';

const FP1 = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0').toUpperCase()).join(':');
const FP2 = Array.from({ length: 32 }, () => 'AB').join(':');
const PKG = 'com.garpaamigo.app';

describe('buildAssetLinks', () => {
  it('sin configurar devuelve una lista vacía (válida)', () => {
    expect(buildAssetLinks({})).toEqual({ ok: true, statements: [] });
    expect(buildAssetLinks({ ANDROID_PACKAGE_NAME: ' ', ANDROID_SHA256_FINGERPRINTS: '' })).toEqual({ ok: true, statements: [] });
  });

  it('arma el statement con las dos huellas (app signing + upload)', () => {
    const r = buildAssetLinks({ ANDROID_PACKAGE_NAME: PKG, ANDROID_SHA256_FINGERPRINTS: `${FP1},${FP2}` });
    expect(r).toEqual({
      ok: true,
      statements: [{
        relation: ['delegate_permission/common.handle_all_urls'],
        target: { namespace: 'android_app', package_name: PKG, sha256_cert_fingerprints: [FP1, FP2] },
      }],
    });
  });

  it('tolera espacios, saltos de línea, minúsculas y repetidas', () => {
    const r = buildAssetLinks({
      ANDROID_PACKAGE_NAME: `  ${PKG} `,
      ANDROID_SHA256_FINGERPRINTS: ` ${FP1.toLowerCase()} ,\n ${FP2}, ${FP1} `,
    });
    expect(r.ok && r.statements[0]!.target.sha256_cert_fingerprints).toEqual([FP1, FP2]);
  });

  it('rechaza huellas mal copiadas', () => {
    for (const bad of ['AB:CD', FP1.replace(/:/g, ''), FP1.slice(0, -2) + 'ZZ', `${FP1}:AA`]) {
      const r = buildAssetLinks({ ANDROID_PACKAGE_NAME: PKG, ANDROID_SHA256_FINGERPRINTS: bad });
      expect(r.ok, bad).toBe(false);
    }
  });

  it('rechaza un package inválido o ausente', () => {
    for (const pkg of ['garpaamigo', 'com.1garpa.app', 'com..app', 'com.garpa-amigo.app', '"x".y']) {
      expect(buildAssetLinks({ ANDROID_PACKAGE_NAME: pkg, ANDROID_SHA256_FINGERPRINTS: FP1 }).ok, pkg).toBe(false);
    }
    expect(buildAssetLinks({ ANDROID_SHA256_FINGERPRINTS: FP1 }).ok).toBe(false);
    expect(buildAssetLinks({ ANDROID_PACKAGE_NAME: PKG }).ok).toBe(false);
  });
});

describe('assetLinksResponse', () => {
  it('200 + application/json, sin redirección', async () => {
    const res = assetLinksResponse({ ANDROID_PACKAGE_NAME: PKG, ANDROID_SHA256_FINGERPRINTS: FP1 });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/json');
    expect(res.headers.get('location')).toBeNull();
    const body = await res.json();
    expect(body[0].target.package_name).toBe(PKG);
  });

  it('con la config mal responde 500 con el motivo (para que Flor lo vea al verificar)', async () => {
    const res = assetLinksResponse({ ANDROID_PACKAGE_NAME: PKG, ANDROID_SHA256_FINGERPRINTS: 'nada' });
    expect(res.status).toBe(500);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect((await res.json()).error).toMatch(/Huella/);
  });
});

describe('la ruta', () => {
  it('lee las variables de entorno', async () => {
    vi.stubEnv('ANDROID_PACKAGE_NAME', PKG);
    vi.stubEnv('ANDROID_SHA256_FINGERPRINTS', `${FP1},${FP2}`);
    const { GET } = await import('@/app/.well-known/assetlinks.json/route');
    const res = GET();
    expect(res.status).toBe(200);
    expect((await res.json())[0].target.sha256_cert_fingerprints).toEqual([FP1, FP2]);
  });

  afterEach(() => vi.unstubAllEnvs());
});

describe('proxy (middleware)', () => {
  // Next convierte el matcher en una regex anclada; acá replicamos eso.
  const matches = (path: string) => proxyConfig.matcher.some((m) => new RegExp(`^${m}$`).test(path));

  it('no pasa por /.well-known/ (assetlinks responde sin tocar la sesión)', () => {
    expect(matches('/.well-known/assetlinks.json')).toBe(false);
  });

  it('sigue pasando por las páginas', () => {
    expect(matches('/grupos')).toBe(true);
    expect(matches('/g/123')).toBe(true);
  });
});
