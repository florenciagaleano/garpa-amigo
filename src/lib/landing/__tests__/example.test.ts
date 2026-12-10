import { describe, expect, it } from 'vitest';
import { exampleTransfers } from '../example';

describe('viaje de ejemplo de la landing', () => {
  it('da las transferencias calculadas a mano, sin mezclar monedas', () => {
    // Pesos: total $ 636.000 → $ 159.000 cada uno.
    // Ana +321.000 · Bruno -63.000 · Caro -99.000 · Dani -159.000.
    // Dólares: Dani puso US$ 200 → los otros tres le deben US$ 50 cada uno.
    const t = exampleTransfers();
    const ars = t.filter((x) => x.currency === 'ARS');
    const usd = t.filter((x) => x.currency === 'USD');
    expect(ars).toHaveLength(3);
    expect(ars.every((x) => x.toId === 'ana')).toBe(true);
    expect(Object.fromEntries(ars.map((x) => [x.fromId, x.amountCents]))).toEqual({
      bruno: 6_300_000, caro: 9_900_000, dani: 15_900_000,
    });
    expect(usd).toHaveLength(3);
    expect(usd.every((x) => x.toId === 'dani' && x.amountCents === 5_000)).toBe(true);
  });
});
