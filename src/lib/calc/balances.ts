import { validateExpense } from './split';
import { assertCents } from './money';
import {
  CalcError,
  type Category,
  type Cents,
  type Currency,
  type Expense,
  type ParticipantId,
  type Settlement,
} from './types';

export interface PersonBalance {
  participantId: ParticipantId;
  /** Lo que puso de su bolsillo en gastos. */
  paidCents: Cents;
  /** Lo que le correspondía pagar según las divisiones. */
  owedCents: Cents;
  /** Pagos que hizo a otros para saldar deudas. */
  sentCents: Cents;
  /** Pagos que recibió de otros. */
  receivedCents: Cents;
  /** > 0: le deben (a favor). < 0: debe (en contra). */
  balanceCents: Cents;
}

export interface CurrencySummary {
  currency: Currency;
  totalSpentCents: Cents;
  byCategory: Partial<Record<Category | 'sin_categoria', Cents>>;
  people: PersonBalance[];
}

/**
 * Calcula los saldos de todo el grupo, separados por moneda (pesos y dólares nunca se mezclan).
 * `participantIds` define el orden en que aparecen las personas.
 * Solo se incluyen las monedas que tienen algún movimiento.
 */
export function computeBalances(
  participantIds: ParticipantId[],
  expenses: Expense[],
  settlements: Settlement[] = [],
): CurrencySummary[] {
  const known = new Set(participantIds);
  const check = (id: ParticipantId) => {
    if (!known.has(id)) throw new CalcError('UNKNOWN_PARTICIPANT', 'Hay un movimiento con una persona que no está en el grupo.');
  };

  const byCurrency = new Map<Currency, CurrencySummary>();
  const get = (c: Currency) => {
    let s = byCurrency.get(c);
    if (!s) {
      s = {
        currency: c,
        totalSpentCents: 0,
        byCategory: {},
        people: participantIds.map((id) => ({
          participantId: id,
          paidCents: 0,
          owedCents: 0,
          sentCents: 0,
          receivedCents: 0,
          balanceCents: 0,
        })),
      };
      byCurrency.set(c, s);
    }
    return s;
  };
  const person = (s: CurrencySummary, id: ParticipantId) =>
    s.people.find((p) => p.participantId === id)!;

  for (const e of expenses) {
    const shares = validateExpense(e);
    const s = get(e.currency);
    s.totalSpentCents += e.amountCents;
    const cat = e.category ?? 'sin_categoria';
    s.byCategory[cat] = (s.byCategory[cat] ?? 0) + e.amountCents;
    for (const p of e.payers) {
      check(p.participantId);
      person(s, p.participantId).paidCents += p.amountCents;
    }
    for (const [id, cents] of shares) {
      check(id);
      person(s, id).owedCents += cents;
    }
  }

  for (const st of settlements) {
    assertCents(st.amountCents);
    if (st.amountCents <= 0) throw new CalcError('NON_POSITIVE', 'El pago tiene que ser mayor a cero.');
    if (st.fromId === st.toId) throw new CalcError('SELF_PAYMENT', 'Una persona no puede pagarse a sí misma.');
    check(st.fromId);
    check(st.toId);
    const s = get(st.currency);
    person(s, st.fromId).sentCents += st.amountCents;
    person(s, st.toId).receivedCents += st.amountCents;
  }

  for (const s of byCurrency.values()) {
    for (const p of s.people) {
      p.balanceCents = p.paidCents - p.owedCents + p.sentCents - p.receivedCents;
    }
  }

  // Orden fijo: pesos primero.
  return [...byCurrency.values()].sort((a, b) => (a.currency === 'ARS' ? -1 : b.currency === 'ARS' ? 1 : 0));
}
