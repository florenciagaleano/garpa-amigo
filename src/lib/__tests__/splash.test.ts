import { describe, expect, it } from 'vitest';
import { SCRIPT_SPLASH } from '../splash';

function correr({ search = '', instalada = false, visto = false }) {
  const guardado = new Map<string, string>(visto ? [['garpa:splash', '1']] : []);
  let prendido = false;
  new Function('window', 'location', 'matchMedia', 'sessionStorage', 'document', SCRIPT_SPLASH)(
    {},
    { search },
    () => ({ matches: instalada }),
    { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => guardado.set(k, v) },
    { documentElement: { setAttribute: (n: string) => { prendido = n === 'data-splash'; } } },
  );
  return prendido;
}

describe('splash', () => {
  it('aparece al abrir la app instalada', () => {
    expect(correr({ instalada: true })).toBe(true);
  });
  it('no vuelve a aparecer en la misma apertura', () => {
    expect(correr({ instalada: true, visto: true })).toBe(false);
  });
  it('en el navegador no aparece, salvo con ?splash', () => {
    expect(correr({})).toBe(false);
    expect(correr({ search: '?splashes=1' })).toBe(false);
    expect(correr({ search: '?splash' })).toBe(true);
  });
});
