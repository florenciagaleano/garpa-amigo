import { describe, expect, it } from 'vitest';
import { preferredCurrency, rememberCurrency } from '../last-currency';

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

describe('última moneda usada', () => {
  it('sin nada guardado usa la del grupo', () => {
    expect(preferredCurrency('g1', 'ARS', memory())).toBe('ARS');
  });
  it('recuerda la última por grupo, sin mezclar grupos', () => {
    const s = memory();
    rememberCurrency('g1', 'USD', s);
    expect(preferredCurrency('g1', 'ARS', s)).toBe('USD');
    expect(preferredCurrency('g2', 'ARS', s)).toBe('ARS');
  });
  it('ignora valores raros y almacenamiento que falla', () => {
    const s = memory();
    s.setItem('garpa:moneda:g1', 'EUR');
    expect(preferredCurrency('g1', 'ARS', s)).toBe('ARS');
    const broken = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('lleno'); } };
    expect(() => rememberCurrency('g1', 'USD', broken)).not.toThrow();
    expect(preferredCurrency('g1', 'USD', broken)).toBe('USD');
  });
});
