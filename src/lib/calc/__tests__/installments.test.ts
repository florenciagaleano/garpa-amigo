import { describe, expect, it } from 'vitest';
import { computeBalances } from '../balances';
import {
  dueBreakdown,
  dueInstallmentsCount,
  futureNetByCurrency,
  installmentDueDates,
  installmentLabel,
  installmentPreview,
  installmentSchedule,
  splitIntoInstallments,
  validateInstallmentPlan,
  type ExpenseWithInstallments,
} from '../installments';
import { computeShares } from '../split';
import type { SplitType } from '../types';

const base = (over: Partial<ExpenseWithInstallments> = {}): ExpenseWithInstallments => ({
  id: 'e1',
  currency: 'ARS',
  amountCents: 12_000_000, // $ 120.000
  payers: [{ participantId: 'flor', amountCents: 12_000_000 }],
  splitType: 'iguales',
  splits: [{ participantId: 'flor' }, { participantId: 'juan' }],
  installments: { count: 3, firstDueOn: '2027-01-10' },
  ...over,
});

describe('fechas de vencimiento', () => {
  it('mismo día cada mes', () => {
    expect(installmentDueDates({ count: 3, firstDueOn: '2027-01-10' })).toEqual(['2027-01-10', '2027-02-10', '2027-03-10']);
  });

  it('el 31 en meses cortos vence el último día del mes, y vuelve al 31 cuando se puede', () => {
    expect(installmentDueDates({ count: 4, firstDueOn: '2027-01-31' }))
      .toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  });

  it('29 de febrero en año bisiesto', () => {
    expect(installmentDueDates({ count: 3, firstDueOn: '2028-01-30' })).toEqual(['2028-01-30', '2028-02-29', '2028-03-30']);
    expect(installmentDueDates({ count: 2, firstDueOn: '2028-02-29' })).toEqual(['2028-02-29', '2028-03-29']);
  });

  it('cruza de año', () => {
    expect(installmentDueDates({ count: 3, firstDueOn: '2026-11-15' })).toEqual(['2026-11-15', '2026-12-15', '2027-01-15']);
    expect(installmentDueDates({ count: 24, firstDueOn: '2026-12-31' }).at(-1)).toBe('2028-11-30');
  });

  it('rechaza cantidades y fechas inválidas', () => {
    for (const count of [0, 1, 25, 2.5, Number.NaN]) {
      expect(() => validateInstallmentPlan({ count, firstDueOn: '2027-01-10' }), String(count)).toThrow(/entre 2 y 24/);
    }
    for (const d of ['2027-02-30', '2027-13-01', '10/01/2027', '', '2027-1-1']) {
      expect(() => validateInstallmentPlan({ count: 3, firstDueOn: d }), d).toThrow(/fecha/);
    }
  });
});

describe('partir en cuotas', () => {
  it('suma exacto; los centavos que sobran van a las primeras', () => {
    expect(splitIntoInstallments(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(splitIntoInstallments(12_000_000, 3)).toEqual([4_000_000, 4_000_000, 4_000_000]);
    expect(splitIntoInstallments(1, 3)).toEqual([1, 0, 0]);
  });
});

describe('cronograma', () => {
  it('3 cuotas de $40.000; a Juan le tocan $20.000 por mes y Flor los pone', () => {
    const s = installmentSchedule(base());
    expect(s.map((i) => i.amountCents)).toEqual([4_000_000, 4_000_000, 4_000_000]);
    for (const i of s) {
      expect(i.net.get('juan')).toBe(-2_000_000);
      expect(i.net.get('flor')).toBe(2_000_000);
    }
  });

  it('sin cuotas no hay cronograma', () => {
    expect(installmentSchedule(base({ installments: null }))).toEqual([]);
  });
});

// ---------- Propiedades con casos al azar (semilla fija: siempre los mismos casos) ----------
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function randomExpense(r: () => number): ExpenseWithInstallments {
  const people = ['a', 'b', 'c', 'd', 'e'].slice(0, 1 + Math.floor(r() * 5));
  const amountCents = 1 + Math.floor(r() * 50_000_000);
  // Pagadores: uno o varios, sumando el total.
  const nPayers = 1 + Math.floor(r() * people.length);
  const payerIds = people.slice(0, nPayers);
  const payerAmounts = nPayers === 1 ? [amountCents] : splitIntoInstallments(amountCents, nPayers);
  const payers = payerIds.map((id, i) => ({ participantId: id, amountCents: payerAmounts[i]! }))
    .filter((p) => p.amountCents > 0);
  const types: SplitType[] = ['iguales', 'montos', 'porcentajes', 'partes'];
  const splitType = types[Math.floor(r() * 4)]!;
  let splits;
  if (splitType === 'montos') {
    const parts = splitIntoInstallments(amountCents, people.length);
    splits = people.map((id, i) => ({ participantId: id, value: parts[i]! }));
  } else if (splitType === 'porcentajes') {
    const parts = splitIntoInstallments(10000, people.length);
    splits = people.map((id, i) => ({ participantId: id, value: parts[i]! }));
  } else if (splitType === 'partes') {
    splits = people.map((id) => ({ participantId: id, value: 500 + Math.floor(r() * 3) * 500 }));
  } else {
    splits = people.map((id) => ({ participantId: id }));
  }
  const count = 2 + Math.floor(r() * 23);
  const day = 1 + Math.floor(r() * 31);
  const firstDueOn = `2027-01-${String(day).padStart(2, '0')}`;
  return { id: 'x', currency: 'ARS', amountCents, payers, splitType, splits, installments: { count, firstDueOn } };
}

describe('propiedades (500 gastos al azar)', () => {
  const r = rng(20261223);
  const cases = Array.from({ length: 500 }, () => randomExpense(r));

  it('las cuotas suman el total y la parte de cada persona suma exacto lo suyo', () => {
    for (const e of cases) {
      const s = installmentSchedule(e);
      expect(s.reduce((a, i) => a + i.amountCents, 0)).toBe(e.amountCents);
      const shares = computeShares(e.amountCents, e.splitType, e.splits);
      const people = new Set([...e.payers.map((p) => p.participantId), ...shares.keys()]);
      for (const id of people) {
        const paid = e.payers.find((p) => p.participantId === id)?.amountCents ?? 0;
        const owed = shares.get(id) ?? 0;
        const sum = s.reduce((a, i) => a + (i.net.get(id) ?? 0), 0);
        expect(sum).toBe(paid - owed);
      }
    }
  });

  it('en cada cuota, lo de una persona varía como mucho 2 centavos entre cuotas', () => {
    for (const e of cases) {
      const s = installmentSchedule(e);
      const ids = new Set(s.flatMap((i) => [...i.net.keys()]));
      for (const id of ids) {
        const parts = s.map((i) => i.net.get(id) ?? 0);
        const max = Math.max(...parts.map(Math.abs));
        const min = Math.min(...parts.map(Math.abs));
        // Lo pagado y lo que le toca se parten por separado: como mucho 2 centavos de diferencia.
        expect(max - min).toBeLessThanOrEqual(2);
      }
    }
  });

  it('desglose: hoy + falta vencer = saldo, y falta vencer nunca supera el saldo', () => {
    for (let i = 0; i < 2000; i++) {
      const b = Math.floor((r() - 0.5) * 2_000_000);
      const f = Math.floor((r() - 0.5) * 2_000_000);
      const { todayCents, laterCents } = dueBreakdown(b, f);
      expect(todayCents + laterCents).toBe(b);
      expect(Math.abs(laterCents)).toBeLessThanOrEqual(Math.abs(b));
      if (laterCents !== 0) expect(Math.sign(laterCents)).toBe(Math.sign(b));
      if (todayCents !== 0) expect(Math.sign(todayCents)).toBe(Math.sign(b));
    }
  });
});

describe('desglose "hoy" y "falta vencer"', () => {
  const e = base(); // Juan debe $60.000 en 3 cuotas de $20.000

  const juanBreakdown = (today: string, paidByJuan = 0) => {
    const settlements = paidByJuan
      ? [{ id: 's', currency: 'ARS' as const, fromId: 'juan', toId: 'flor', amountCents: paidByJuan }]
      : [];
    const [ars] = computeBalances(['flor', 'juan'], [e], settlements);
    const juan = ars!.people.find((p) => p.participantId === 'juan')!;
    const flor = ars!.people.find((p) => p.participantId === 'flor')!;
    const future = futureNetByCurrency([e], today).get('ARS') ?? new Map();
    return {
      juan: dueBreakdown(juan.balanceCents, future.get('juan') ?? 0),
      flor: dueBreakdown(flor.balanceCents, future.get('flor') ?? 0),
      juanBalance: juan.balanceCents,
    };
  };

  it('el saldo total no cambia con las cuotas (igual que un gasto común)', () => {
    const [conCuotas] = computeBalances(['flor', 'juan'], [e]);
    const [sinCuotas] = computeBalances(['flor', 'juan'], [base({ installments: null })]);
    expect(conCuotas).toEqual(sinCuotas);
  });

  it('antes de la primera cuota: todo falta vencer', () => {
    expect(juanBreakdown('2027-01-09').juan).toEqual({ todayCents: 0, laterCents: -6_000_000 });
  });

  it('el día de la primera cuota: hoy $20.000, falta $40.000 (y Flor, al revés)', () => {
    const r = juanBreakdown('2027-01-10');
    expect(r.juan).toEqual({ todayCents: -2_000_000, laterCents: -4_000_000 });
    expect(r.flor).toEqual({ todayCents: 2_000_000, laterCents: 4_000_000 });
  });

  it('después de la última: todo es de hoy', () => {
    expect(juanBreakdown('2027-03-10').juan).toEqual({ todayCents: -6_000_000, laterCents: 0 });
  });

  it('un pago se descuenta primero de lo vencido', () => {
    expect(juanBreakdown('2027-02-10', 3_000_000).juan).toEqual({ todayCents: -1_000_000, laterCents: -2_000_000 });
  });

  it('adelantar: si paga todo, no debe nada hoy ni después', () => {
    expect(juanBreakdown('2027-01-10', 6_000_000).juan).toEqual({ todayCents: 0, laterCents: 0 });
  });

  it('adelantar parte: lo que paga de más achica lo que falta vencer', () => {
    expect(juanBreakdown('2027-01-10', 4_000_000).juan).toEqual({ todayCents: 0, laterCents: -2_000_000 });
  });

  it('pesos y dólares por separado', () => {
    const usd = base({ id: 'u', currency: 'USD', amountCents: 30_000, payers: [{ participantId: 'flor', amountCents: 30_000 }] });
    const m = futureNetByCurrency([e, usd], '2027-01-10');
    expect(m.get('ARS')?.get('juan')).toBe(-4_000_000);
    expect(m.get('USD')?.get('juan')).toBe(-10_000);
  });
});

describe('etiqueta de la lista', () => {
  const plan = { count: 3, firstDueOn: '2027-01-10' };
  it('por empezar, en curso y terminado', () => {
    expect(installmentLabel(plan, '2027-01-09')).toEqual({ kind: 'por_empezar', count: 3, firstDueOn: '2027-01-10' });
    expect(installmentLabel(plan, '2027-01-10')).toEqual({ kind: 'en_curso', current: 1, count: 3 });
    expect(installmentLabel(plan, '2027-02-28')).toEqual({ kind: 'en_curso', current: 2, count: 3 });
    expect(installmentLabel(plan, '2027-03-10')).toEqual({ kind: 'terminado', count: 3 });
    expect(dueInstallmentsCount(plan, '2030-01-01')).toBe(3);
  });
});

describe('vista previa del formulario', () => {
  it('"3 cuotas de $40.000 · a cada uno le tocan $20.000 por mes"', () => {
    const p = installmentPreview(12_000_000, 3, new Map([['flor', 6_000_000], ['juan', 6_000_000]]));
    expect(p).toMatchObject({ installmentCents: 4_000_000, even: true, samePerPerson: 2_000_000 });
  });

  it('con partes distintas no hay un único monto por persona', () => {
    const p = installmentPreview(12_000_000, 3, new Map([['flor', 3_000_000], ['juan', 9_000_000]]));
    expect(p.samePerPerson).toBeNull();
    expect(p.perPerson.get('juan')).toBe(3_000_000);
  });

  it('con centavos de más avisa que no son todas iguales', () => {
    const p = installmentPreview(10000, 3, new Map([['a', 10000]]));
    expect(p).toMatchObject({ installmentCents: 3334, even: false });
  });
});
