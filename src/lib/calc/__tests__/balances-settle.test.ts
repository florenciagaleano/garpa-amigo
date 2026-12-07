import { describe, expect, it } from 'vitest';
import {
  computeBalances,
  EXACT_LIMIT,
  minimizeTransfers,
  settleAll,
  type Expense,
  type Settlement,
  type Transfer,
} from '..';

const people = ['flor', 'barbi', 'juan', 'ana', 'tio'];

function eq(id: string, currency: 'ARS' | 'USD', amount: number, payer: string, among = people, category?: Expense['category']): Expense {
  return {
    id,
    currency,
    amountCents: amount,
    payers: [{ participantId: payer, amountCents: amount }],
    splitType: 'iguales',
    splits: among.map((p) => ({ participantId: p })),
    category,
  };
}

/** Aplica las transferencias y verifica que todos queden en cero. */
function applyTransfers(balances: Record<string, number>, transfers: Transfer[]) {
  const b = { ...balances };
  for (const t of transfers) {
    expect(t.amountCents).toBeGreaterThan(0);
    b[t.fromId] = (b[t.fromId] ?? 0) + t.amountCents;
    b[t.toId] = (b[t.toId] ?? 0) - t.amountCents;
  }
  return b;
}

describe('computeBalances', () => {
  it('pagó, le correspondía y saldo por persona', () => {
    const [ars] = computeBalances(['a', 'b', 'c'], [
      { ...eq('1', 'ARS', 900000, 'a', ['a', 'b', 'c']), category: 'comida' },
    ]);
    const a = ars!.people.find((p) => p.participantId === 'a')!;
    const b = ars!.people.find((p) => p.participantId === 'b')!;
    expect(a).toMatchObject({ paidCents: 900000, owedCents: 300000, balanceCents: 600000 });
    expect(b).toMatchObject({ paidCents: 0, owedCents: 300000, balanceCents: -300000 });
    expect(ars!.totalSpentCents).toBe(900000);
    expect(ars!.byCategory).toEqual({ comida: 900000 });
  });

  it('los saldos de cada moneda siempre suman cero', () => {
    const expenses = [
      eq('1', 'ARS', 1234567, 'flor'),
      eq('2', 'ARS', 1000, 'barbi', ['flor', 'barbi', 'juan']),
      eq('3', 'USD', 33301, 'juan', ['juan', 'ana', 'tio']),
    ];
    for (const s of computeBalances(people, expenses)) {
      expect(s.people.reduce((a, p) => a + p.balanceCents, 0)).toBe(0);
    }
  });

  it('pesos y dólares nunca se mezclan', () => {
    const summaries = computeBalances(['a', 'b'], [
      eq('1', 'ARS', 100000, 'a', ['a', 'b']),
      eq('2', 'USD', 10000, 'b', ['a', 'b']),
    ]);
    expect(summaries.map((s) => s.currency)).toEqual(['ARS', 'USD']);
    const [ars, usd] = summaries;
    expect(ars!.people.find((p) => p.participantId === 'b')!.balanceCents).toBe(-50000);
    expect(usd!.people.find((p) => p.participantId === 'a')!.balanceCents).toBe(-5000);

    expect(settleAll(summaries)).toEqual([
      { currency: 'ARS', fromId: 'b', toId: 'a', amountCents: 50000 },
      { currency: 'USD', fromId: 'a', toId: 'b', amountCents: 5000 },
    ]);
  });

  it('solo aparecen las monedas que tienen movimientos', () => {
    expect(computeBalances(['a', 'b'], [eq('1', 'USD', 100, 'a', ['a', 'b'])]).map((s) => s.currency)).toEqual(['USD']);
    expect(computeBalances(['a', 'b'], [])).toEqual([]);
  });

  it('gasto pagado por varias personas', () => {
    const [ars] = computeBalances(['a', 'b', 'c'], [
      {
        id: '1',
        currency: 'ARS',
        amountCents: 900000,
        payers: [
          { participantId: 'a', amountCents: 500000 },
          { participantId: 'b', amountCents: 400000 },
        ],
        splitType: 'iguales',
        splits: [{ participantId: 'a' }, { participantId: 'b' }, { participantId: 'c' }],
      },
    ]);
    const bal = Object.fromEntries(ars!.people.map((p) => [p.participantId, p.balanceCents]));
    expect(bal).toEqual({ a: 200000, b: 100000, c: -300000 });
  });

  it('pagos parciales reducen la deuda', () => {
    const expenses = [eq('1', 'ARS', 900000, 'a', ['a', 'b', 'c'])];
    const settlements: Settlement[] = [
      { id: 's1', currency: 'ARS', fromId: 'b', toId: 'a', amountCents: 100000 },
    ];
    const [ars] = computeBalances(['a', 'b', 'c'], expenses, settlements);
    const bal = Object.fromEntries(ars!.people.map((p) => [p.participantId, p.balanceCents]));
    expect(bal).toEqual({ a: 500000, b: -200000, c: -300000 });

    // Con el pago completo, b queda en cero y no aparece en las transferencias.
    const [ars2] = computeBalances(['a', 'b', 'c'], expenses, [
      ...settlements,
      { id: 's2', currency: 'ARS', fromId: 'b', toId: 'a', amountCents: 200000 },
    ]);
    expect(minimizeTransfers(ars2!.people, 'ARS')).toEqual([
      { currency: 'ARS', fromId: 'c', toId: 'a', amountCents: 300000 },
    ]);
  });

  it('un pago en dólares no salda una deuda en pesos', () => {
    const summaries = computeBalances(['a', 'b'], [eq('1', 'ARS', 100000, 'a', ['a', 'b'])], [
      { id: 's', currency: 'USD', fromId: 'b', toId: 'a', amountCents: 5000 },
    ]);
    expect(settleAll(summaries)).toEqual([
      { currency: 'ARS', fromId: 'b', toId: 'a', amountCents: 50000 },
      { currency: 'USD', fromId: 'a', toId: 'b', amountCents: 5000 },
    ]);
  });

  it('rechaza participantes desconocidos y pagos a uno mismo', () => {
    expect(() => computeBalances(['a'], [eq('1', 'ARS', 100, 'x', ['a'])])).toThrow();
    expect(() =>
      computeBalances(['a', 'b'], [], [{ id: 's', currency: 'ARS', fromId: 'a', toId: 'a', amountCents: 1 }]),
    ).toThrow('sí misma');
  });
});

describe('minimizeTransfers', () => {
  const asBalances = (o: Record<string, number>) =>
    Object.entries(o).map(([participantId, balanceCents]) => ({ participantId, balanceCents }));

  it('nadie debe nada → sin transferencias', () => {
    expect(minimizeTransfers(asBalances({ a: 0, b: 0 }), 'ARS')).toEqual([]);
  });

  it('encuentra el mínimo donde el método simple falla', () => {
    // El método "mayor deudor ↔ mayor acreedor" necesita 4 pagos;
    // el óptimo es 3: {g +7, d −7} y {c +10, e −6, f −4}.
    const balances = { c: 1000, g: 700, d: -700, e: -600, f: -400 };
    const transfers = minimizeTransfers(asBalances(balances), 'ARS');
    expect(transfers).toHaveLength(3);
    expect(Object.values(applyTransfers(balances, transfers)).every((v) => v === 0)).toBe(true);
    expect(transfers).toContainEqual({ currency: 'ARS', fromId: 'd', toId: 'g', amountCents: 700 });
  });

  it('rechaza saldos que no suman cero', () => {
    expect(() => minimizeTransfers(asBalances({ a: 100, b: -99 }), 'ARS')).toThrow('no suman cero');
  });

  it('propiedad: con saldos al azar todos quedan en cero y nunca hay más de n−1 pagos', () => {
    let seed = 42;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    for (let round = 0; round < 300; round++) {
      const n = 2 + Math.floor(rand() * 18); // hasta 19 personas: cubre exacto y greedy
      const balances: Record<string, number> = {};
      let total = 0;
      for (let i = 0; i < n - 1; i++) {
        const v = Math.floor(rand() * 2_000_000) - 1_000_000;
        balances[`p${i}`] = v;
        total += v;
      }
      balances[`p${n - 1}`] = -total;
      const transfers = minimizeTransfers(asBalances(balances), 'ARS');
      const nonZero = Object.values(balances).filter((v) => v !== 0).length;
      expect(transfers.length).toBeLessThanOrEqual(Math.max(0, nonZero - 1));
      expect(Object.values(applyTransfers(balances, transfers)).every((v) => v === 0)).toBe(true);
    }
  });

  it(`es rápido con ${EXACT_LIMIT} personas (caso exacto más pesado)`, () => {
    const balances: Record<string, number> = {};
    for (let i = 0; i < EXACT_LIMIT - 1; i++) balances[`p${i}`] = (i % 2 ? 1 : -1) * (1000 + i * 37);
    balances.last = -Object.values(balances).reduce((a, b) => a + b, 0);
    const t0 = performance.now();
    minimizeTransfers(asBalances(balances), 'ARS');
    expect(performance.now() - t0).toBeLessThan(2000);
  });
});

describe('escenario: viaje a Bariloche', () => {
  it('pesos y dólares, divisiones mixtas, pagos parciales', () => {
    const expenses: Expense[] = [
      eq('cabaña', 'USD', 50000, 'flor', people, 'alojamiento'), // US$ 500
      eq('nafta', 'ARS', 8500000, 'juan', people, 'transporte'), // $ 85.000
      eq('vino', 'ARS', 2400000, 'barbi', ['flor', 'barbi', 'ana'], 'bebida'), // solo los que toman
      {
        id: 'cerro',
        currency: 'ARS',
        amountCents: 15000000, // $ 150.000 pagado entre dos
        payers: [
          { participantId: 'ana', amountCents: 10000000 },
          { participantId: 'tio', amountCents: 5000000 },
        ],
        splitType: 'partes',
        splits: [
          { participantId: 'flor', value: 1000 },
          { participantId: 'barbi', value: 1000 },
          { participantId: 'juan', value: 2000 }, // va con la pareja
          { participantId: 'ana', value: 1000 },
        ],
        category: 'entradas',
      },
    ];
    const settlements: Settlement[] = [
      { id: 'p1', currency: 'USD', fromId: 'juan', toId: 'flor', amountCents: 10000 },
    ];
    const summaries = computeBalances(people, expenses, settlements);
    for (const s of summaries) {
      expect(s.people.reduce((a, p) => a + p.balanceCents, 0)).toBe(0);
      const bal = Object.fromEntries(s.people.map((p) => [p.participantId, p.balanceCents]));
      const transfers = minimizeTransfers(s.people, s.currency);
      expect(Object.values(applyTransfers(bal, transfers)).every((v) => v === 0)).toBe(true);
    }
    const usd = summaries.find((s) => s.currency === 'USD')!;
    // Flor puso US$ 500, le tocaban 100 y Juan ya le pagó 100 → le deben 300.
    expect(usd.people.find((p) => p.participantId === 'flor')!.balanceCents).toBe(30000);
    expect(usd.people.find((p) => p.participantId === 'juan')!.balanceCents).toBe(0);
  });
});
