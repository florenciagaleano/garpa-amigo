import { describe, expect, it } from 'vitest';
import { bannerDismissed, bannerFor, dismissBanner } from '../banner';

describe('cartel para activar los avisos', () => {
  it('aparece si se pueden activar', () => {
    expect(bannerFor('apagado', false)).toBe('activar');
  });

  it('en iPhone sin instalar, explica cómo', () => {
    expect(bannerFor('ios-instalar', false)).toBe('instalar');
  });

  it('no molesta si ya están, si no se puede hacer nada o mientras se averigua', () => {
    for (const s of ['prendido', 'bloqueado', 'no-soportado', 'sin-configurar', null] as const) {
      expect(bannerFor(s, false)).toBeNull();
    }
  });

  it('si lo cerró, no vuelve', () => {
    const data = new Map<string, string>();
    const store = () => ({ getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
    expect(bannerDismissed(store)).toBe(false);
    dismissBanner(store);
    expect(bannerDismissed(store)).toBe(true);
    expect(bannerFor('apagado', true)).toBeNull();
    expect(bannerFor('ios-instalar', true)).toBeNull();
  });

  it('no se rompe si el navegador no deja guardar', () => {
    const store = () => { throw new Error('bloqueado'); };
    expect(() => dismissBanner(store)).not.toThrow();
    expect(bannerDismissed(store)).toBe(false);
  });
});
