import { describe, expect, it } from 'vitest';
import { summariesFromRows } from '../../calc/balances';
import { minimizeTransfers } from '../../calc/settle';
import {
  buildExpensePayload, payersSignature, splitsSignature,
  defaultForm,
  formFromExpense,
  formatDecimal,
  guessCategory,
  parseDecimal,
  type ExpenseFormState,
} from '../expense-form';

const people = ['flor', 'barbi', 'juan'];
const ids = { id: 'e1', groupId: 'g1' };
const base = (over: Partial<ExpenseFormState> = {}): ExpenseFormState => ({
  ...defaultForm({ participantIds: people, meId: 'flor', currency: 'ARS', today: '2026-12-07' }),
  amountText: '9.000',
  description: 'Asado',
  ...over,
});

describe('decimales', () => {
  it('parsea y formatea porcentajes y partes', () => {
    expect(parseDecimal('33,33', 2)).toBe(3333);
    expect(parseDecimal('50', 2)).toBe(5000);
    expect(parseDecimal('0,5', 3)).toBe(500);
    expect(parseDecimal('2', 3)).toBe(2000);
    expect(parseDecimal('abc', 2)).toBeNull();
    expect(parseDecimal('1,234', 2)).toBeNull();
    expect(formatDecimal(3333, 2)).toBe('33,33');
    expect(formatDecimal(500, 3)).toBe('0,5');
    expect(formatDecimal(2000, 3)).toBe('2');
  });
});

describe('formulario por defecto', () => {
  it('pagó yo, entre todos, en partes iguales, hoy', () => {
    const f = defaultForm({ participantIds: people, meId: 'barbi', currency: 'USD', today: '2026-12-07' });
    expect(f).toMatchObject({ payerId: 'barbi', included: people, splitType: 'iguales', currency: 'USD', spentOn: '2026-12-07' });
  });
});

describe('buildExpensePayload', () => {
  it('caso rápido: monto + descripción alcanzan', () => {
    const r = buildExpensePayload(base(), ids);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.payload.amount_cents).toBe(900000);
    expect(r.payload.payers).toEqual([{ participant_id: 'flor', amount_cents: 900000 }]);
    expect(r.payload.splits.map((s) => s.owed_cents)).toEqual([300000, 300000, 300000]);
  });

  it('el vino solo entre algunos', () => {
    const r = buildExpensePayload(base({ included: ['flor', 'juan'], amountText: '1.001' }), ids);
    expect(r.ok && r.payload.splits.map((s) => [s.participant_id, s.owed_cents])).toEqual([['flor', 50050], ['juan', 50050]]);
  });

  it('por montos, porcentajes y partes', () => {
    const montos = buildExpensePayload(base({ splitType: 'montos', splitValues: { flor: '5.000', barbi: '4.000', juan: '' } }), ids);
    expect(montos.ok && montos.payload.splits).toEqual([
      { participant_id: 'flor', input_value: 500000, owed_cents: 500000 },
      { participant_id: 'barbi', input_value: 400000, owed_cents: 400000 },
    ]);
    const pct = buildExpensePayload(base({ amountText: '100', splitType: 'porcentajes', splitValues: { flor: '33,33', barbi: '33,33', juan: '33,34' } }), ids);
    expect(pct.ok && pct.payload.splits.reduce((a, s) => a + s.owed_cents, 0)).toBe(10000);
    const partes = buildExpensePayload(base({ splitType: 'partes', splitValues: { flor: '2', barbi: '1', juan: '0' } }), ids);
    expect(partes.ok && partes.payload.splits.map((s) => s.owed_cents)).toEqual([600000, 300000]);
  });

  it('varios pagaron', () => {
    const ok = buildExpensePayload(base({ payerMode: 'varios', payerAmounts: { flor: '6.000', barbi: '3.000' } }), ids);
    expect(ok.ok && ok.payload.payers).toHaveLength(2);
    const bad = buildExpensePayload(base({ payerMode: 'varios', payerAmounts: { flor: '6.000', barbi: '2.000' } }), ids);
    expect(bad).toEqual({ ok: false, error: expect.stringContaining('suma distinto') });
  });

  it('errores claros', () => {
    expect(buildExpensePayload(base({ amountText: '' }), ids)).toEqual({ ok: false, error: 'Poné el monto.' });
    expect(buildExpensePayload(base({ description: '  ' }), ids)).toMatchObject({ ok: false });
    expect(buildExpensePayload(base({ included: [] }), ids)).toMatchObject({ ok: false });
    expect(buildExpensePayload(base({ splitType: 'porcentajes', splitValues: { flor: '50', barbi: '40', juan: '' } }), ids))
      .toEqual({ ok: false, error: 'Los porcentajes tienen que sumar 100%.' });
    expect(buildExpensePayload(base({ splitType: 'montos', splitValues: { flor: '1', barbi: '', juan: '' } }), ids))
      .toEqual({ ok: false, error: 'La suma de los montos es menor que el total del gasto.' });
  });

  it('editar: ida y vuelta sin perder nada', () => {
    const r = buildExpensePayload(base({ splitType: 'partes', splitValues: { flor: '2', barbi: '0,5', juan: '1' }, currency: 'USD' }), ids);
    if (!r.ok) throw new Error(r.error);
    const back = formFromExpense({ ...r.payload }, people);
    const again = buildExpensePayload(back, ids);
    expect(again).toEqual(r);
  });
});

describe('categoría sugerida', () => {
  it.each([
    ['Súper Coto', 'super'], ['Vino y fernet', 'bebida'], ['Asado del sábado', 'comida'],
    ['Nafta', 'transporte'], ['Cabaña 3 noches', 'alojamiento'], ['Aerosilla cerro', 'entradas'], ['Regalo', null],
  ])('"%s" → %s', (d, c) => expect(guessCategory(d)).toBe(c));
});

describe('saldos desde la base', () => {
  it('arma resúmenes por moneda y transferencias', () => {
    const s = summariesFromRows(
      ['a', 'b'],
      [
        { participant_id: 'a', currency: 'USD', paid: '1000', owed: '500', sent: '0', received: '0' },
        { participant_id: 'b', currency: 'USD', paid: '0', owed: '500', sent: '0', received: '0' },
        { participant_id: 'a', currency: 'ARS', paid: '0', owed: '100', sent: '0', received: '0' },
        { participant_id: 'b', currency: 'ARS', paid: '100', owed: '0', sent: '0', received: '0' },
      ],
      [{ currency: 'USD', category: 'comida', total: '1000' }, { currency: 'ARS', category: 'sin_categoria', total: '100' }],
    );
    expect(s.map((x) => x.currency)).toEqual(['ARS', 'USD']);
    expect(s[1]!.totalSpentCents).toBe(1000);
    expect(minimizeTransfers(s[1]!.people, 'USD')).toEqual([{ currency: 'USD', fromId: 'b', toId: 'a', amountCents: 500 }]);
  });
});

describe('firmas para el historial', () => {
  const A = 'a', B = 'b';
  it('cambiar solo el monto no cuenta como cambio de pagador ni de división', () => {
    // "antes" viene de la tabla (con expense_id), "después" del payload: otras claves, mismo sentido.
    const beforePayers = [{ expense_id: 'x', participant_id: A, amount_cents: 3000000 }];
    const afterPayers = [{ participant_id: A, amount_cents: 3600000 }];
    expect(payersSignature(beforePayers)).toBe(payersSignature(afterPayers));
    const beforeSplits = [{ expense_id: 'x', participant_id: B, input_value: 1, owed_cents: 1500000 }, { participant_id: A, input_value: 1, owed_cents: 1500000 }];
    const afterSplits = [{ participant_id: A, owed_cents: 1800000 }, { participant_id: B, owed_cents: 1800000 }];
    expect(splitsSignature(beforeSplits, 'iguales')).toBe(splitsSignature(afterSplits, 'iguales'));
  });
  it('detecta cambio de pagador, de participantes y de porcentajes', () => {
    expect(payersSignature([{ participant_id: A }])).not.toBe(payersSignature([{ participant_id: B }]));
    expect(splitsSignature([{ participant_id: A }, { participant_id: B }], 'iguales'))
      .not.toBe(splitsSignature([{ participant_id: A }], 'iguales'));
    expect(splitsSignature([{ participant_id: A, input_value: 5000 }, { participant_id: B, input_value: 5000 }], 'porcentajes'))
      .not.toBe(splitsSignature([{ participant_id: A, input_value: 6000 }, { participant_id: B, input_value: 4000 }], 'porcentajes'));
  });
  it('con varios pagadores, cambiar cuánto puso cada uno sí es un cambio', () => {
    expect(payersSignature([{ participant_id: A, amount_cents: 100 }, { participant_id: B, amount_cents: 200 }]))
      .not.toBe(payersSignature([{ participant_id: A, amount_cents: 200 }, { participant_id: B, amount_cents: 100 }]));
  });
});
