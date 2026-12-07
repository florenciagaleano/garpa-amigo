import { describe, expect, it } from 'vitest';
import { allocate, CalcError, computeShares, validateExpense, type Expense } from '..';

const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

describe('allocate (mayor resto)', () => {
  it('$1 entre 3: 34 + 33 + 33, el centavo extra al primero', () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
  });
  it('$2 entre 3: 67 + 67 + 66', () => {
    expect(allocate(200, [1, 1, 1])).toEqual([67, 67, 66]);
  });
  it('la suma siempre da el total exacto', () => {
    for (let total = 1; total < 2000; total += 7) {
      for (let n = 1; n <= 9; n++) {
        const parts = allocate(total, Array.from({ length: n }, (_, i) => i + 1));
        expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
      }
    }
  });
  it('montos gigantes no pierden precisión', () => {
    const total = 99_999_999_999_999;
    const parts = allocate(total, [333_333, 333_333, 333_334]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
  });
});

describe('computeShares', () => {
  it('iguales entre todos', () => {
    const r = computeShares(300000, 'iguales', [{ participantId: 'a' }, { participantId: 'b' }, { participantId: 'c' }]);
    expect(Object.fromEntries(r)).toEqual({ a: 100000, b: 100000, c: 100000 });
  });

  it('iguales entre algunos (el vino solo los que toman)', () => {
    const r = computeShares(1000001, 'iguales', [{ participantId: 'a' }, { participantId: 'c' }]);
    expect(Object.fromEntries(r)).toEqual({ a: 500001, c: 500000 });
    expect(r.has('b')).toBe(false);
  });

  it('montos exactos', () => {
    const r = computeShares(1000, 'montos', [
      { participantId: 'a', value: 700 },
      { participantId: 'b', value: 300 },
    ]);
    expect(Object.fromEntries(r)).toEqual({ a: 700, b: 300 });
  });

  it('montos que no suman el total → error claro', () => {
    expect(() =>
      computeShares(1000, 'montos', [
        { participantId: 'a', value: 700 },
        { participantId: 'b', value: 200 },
      ]),
    ).toThrow('menor que el total');
  });

  it('porcentajes con redondeo: 33,33 / 33,33 / 33,34 de $ 100', () => {
    const r = computeShares(10000, 'porcentajes', [
      { participantId: 'a', value: 3333 },
      { participantId: 'b', value: 3333 },
      { participantId: 'c', value: 3334 },
    ]);
    expect(Object.fromEntries(r)).toEqual({ a: 3333, b: 3333, c: 3334 });
    expect(sum(r)).toBe(10000);
  });

  it('porcentajes que no suman 100% → error', () => {
    expect(() =>
      computeShares(10000, 'porcentajes', [
        { participantId: 'a', value: 5000 },
        { participantId: 'b', value: 4000 },
      ]),
    ).toThrow('100%');
  });

  it('por partes: una pareja cuenta como 2', () => {
    const r = computeShares(900000, 'partes', [
      { participantId: 'pareja', value: 2000 },
      { participantId: 'solo', value: 1000 },
    ]);
    expect(Object.fromEntries(r)).toEqual({ pareja: 600000, solo: 300000 });
  });

  it('por partes con media parte y redondeo exacto', () => {
    const r = computeShares(1001, 'partes', [
      { participantId: 'a', value: 1000 },
      { participantId: 'b', value: 1000 },
      { participantId: 'nene', value: 500 },
    ]);
    expect(sum(r)).toBe(1001);
    expect(r.get('nene')).toBe(200);
  });

  it('rechaza personas repetidas, montos ≤ 0 y lista vacía', () => {
    expect(() => computeShares(100, 'iguales', [{ participantId: 'a' }, { participantId: 'a' }])).toThrow(CalcError);
    expect(() => computeShares(0, 'iguales', [{ participantId: 'a' }])).toThrow(CalcError);
    expect(() => computeShares(100, 'iguales', [])).toThrow(CalcError);
    expect(() => computeShares(100, 'partes', [{ participantId: 'a', value: 0 }])).toThrow(CalcError);
  });
});

describe('validateExpense: varios pagadores', () => {
  const base: Expense = {
    id: 'e1',
    currency: 'ARS',
    amountCents: 1000000,
    payers: [
      { participantId: 'a', amountCents: 600000 },
      { participantId: 'b', amountCents: 400000 },
    ],
    splitType: 'iguales',
    splits: [{ participantId: 'a' }, { participantId: 'b' }, { participantId: 'c' }],
  };

  it('acepta pagadores que suman el total', () => {
    expect(sum(validateExpense(base))).toBe(1000000);
  });

  it('rechaza pagadores que no suman el total', () => {
    expect(() =>
      validateExpense({ ...base, payers: [{ participantId: 'a', amountCents: 600000 }] }),
    ).toThrow('no suma el total');
  });

  it('rechaza un gasto sin pagador', () => {
    expect(() => validateExpense({ ...base, payers: [] })).toThrow('quién pagó');
  });
});
