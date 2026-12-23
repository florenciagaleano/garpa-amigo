import { describe, expect, it } from 'vitest';
import { computeBalances } from '../../calc/balances';
import { dueByPerson, installmentTag, monthLabel, toCalcExpense, type InstallmentExpenseRow } from '../installments-view';

const row: InstallmentExpenseRow = {
  id: 'e1', currency: 'ARS', amount_cents: 12_000_000, installments: 3, first_installment_on: '2027-01-10',
  payers: [{ participant_id: 'flor', amount_cents: 12_000_000 }],
  splits: [{ participant_id: 'flor', owed_cents: 6_000_000 }, { participant_id: 'juan', owed_cents: 6_000_000 }],
};

describe('desglose de Saldos', () => {
  const summaries = computeBalances(['flor', 'juan', 'ana'], [toCalcExpense(row),
    { id: 'c', currency: 'ARS', amountCents: 300_000, payers: [{ participantId: 'ana', amountCents: 300_000 }], splitType: 'iguales',
      splits: [{ participantId: 'ana' }, { participantId: 'juan' }, { participantId: 'flor' }] }]);

  it('Juan: hoy $20.000 + la parte del gasto común; falta $40.000 hasta marzo', () => {
    const m = dueByPerson(summaries, [row], '2027-01-15').get('ARS')!;
    expect(m.get('juan')).toEqual({ todayCents: -2_100_000, laterCents: -4_000_000, untilOn: '2027-03-10' });
    expect(m.get('flor')).toEqual({ todayCents: 1_900_000, laterCents: 4_000_000, untilOn: '2027-03-10' });
    expect(m.has('ana')).toBe(false); // sin cuotas: se ve igual que siempre
  });

  it('terminadas las cuotas, no hay desglose', () => {
    expect(dueByPerson(summaries, [row], '2027-03-10').size).toBe(0);
  });

  it('el cronograma usa lo que se guardó para cada uno (no lo recalcula)', () => {
    const odd = { ...row, amount_cents: 10_000, payers: [{ participant_id: 'flor', amount_cents: 10_000 }],
      splits: [{ participant_id: 'flor', owed_cents: 3_333 }, { participant_id: 'juan', owed_cents: 6_667 }] };
    expect(toCalcExpense(odd).splits).toEqual([{ participantId: 'flor', value: 3_333 }, { participantId: 'juan', value: 6_667 }]);
  });
});

describe('etiqueta de la lista', () => {
  const plan = { count: 3, firstDueOn: '2027-01-10' };
  it('textos', () => {
    expect(installmentTag(plan, '2026-12-23')).toBe('3 cuotas · empieza ene. 2027');
    expect(installmentTag(plan, '2027-02-10')).toBe('Cuota 2 de 3');
    expect(installmentTag(plan, '2027-04-01')).toBe('3 cuotas · terminadas');
    expect(monthLabel('2027-12-01')).toBe('dic. 2027');
  });
});

describe('cierre y textos', () => {
  it('última cuota pendiente entre todos los gastos', async () => {
    const { lastPendingDueOn, installmentsText } = await import('../installments-view');
    const otro = { ...row, id: 'e2', installments: 12, first_installment_on: '2027-01-31' };
    expect(lastPendingDueOn([row, otro], '2027-01-15')).toBe('2027-12-31');
    expect(lastPendingDueOn([row], '2027-03-10')).toBeNull();
    expect(lastPendingDueOn([], '2027-01-15')).toBeNull();
    expect(installmentsText(3, '2027-01-10')).toBe('3 cuotas desde 10/01/2027');
  });
});
