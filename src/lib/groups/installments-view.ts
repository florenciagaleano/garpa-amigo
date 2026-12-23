import type { CurrencySummary } from '../calc/balances';
import {
  dueBreakdown, futureNetByCurrency, installmentDueDates, installmentLabel, installmentSchedule,
  type DueBreakdown, type ExpenseWithInstallments, type InstallmentPlan,
} from '../calc/installments';
import type { Currency, ParticipantId } from '../calc/types';

/** Gasto en cuotas tal como viene de la base (lo justo para el desglose de Saldos). */
export interface InstallmentExpenseRow {
  id: string;
  currency: Currency;
  amount_cents: number;
  installments: number;
  first_installment_on: string;
  payers: { participant_id: string; amount_cents: number }[];
  splits: { participant_id: string; owed_cents: number }[];
}

/**
 * Pasa la fila al formato del cálculo usando lo que le tocó a cada uno tal como se
 * guardó (división "por montos"), así el cronograma coincide al centavo con la base.
 */
export function toCalcExpense(row: InstallmentExpenseRow): ExpenseWithInstallments {
  return {
    id: row.id,
    currency: row.currency,
    amountCents: row.amount_cents,
    payers: row.payers.map((p) => ({ participantId: p.participant_id, amountCents: p.amount_cents })),
    splitType: 'montos',
    splits: row.splits.filter((s) => s.owed_cents > 0).map((s) => ({ participantId: s.participant_id, value: s.owed_cents })),
    installments: { count: row.installments, firstDueOn: row.first_installment_on },
  };
}

export interface PersonDue extends DueBreakdown {
  /** Última fecha en que vence algo de esta persona (si le falta vencer algo). */
  untilOn: string | null;
}

/**
 * "Hoy se deben" y "Falta vencer" de cada persona, por moneda. Solo aparecen las
 * personas a las que les falta vencer algo; el resto se ve igual que siempre.
 */
export function dueByPerson(
  summaries: CurrencySummary[],
  rows: InstallmentExpenseRow[],
  today: string,
): Map<Currency, Map<ParticipantId, PersonDue>> {
  const expenses = rows.map(toCalcExpense);
  const future = futureNetByCurrency(expenses, today);
  const until = new Map<string, string>();
  for (const e of expenses) {
    for (const inst of installmentSchedule(e)) {
      if (inst.dueOn <= today) continue;
      for (const id of inst.net.keys()) {
        const k = `${e.currency}|${id}`;
        if ((until.get(k) ?? '') < inst.dueOn) until.set(k, inst.dueOn);
      }
    }
  }
  const result = new Map<Currency, Map<ParticipantId, PersonDue>>();
  for (const s of summaries) {
    const byPerson = new Map<ParticipantId, PersonDue>();
    const fut = future.get(s.currency);
    for (const p of s.people) {
      const b = dueBreakdown(p.balanceCents, fut?.get(p.participantId) ?? 0);
      if (b.laterCents !== 0) byPerson.set(p.participantId, { ...b, untilOn: until.get(`${s.currency}|${p.participantId}`) ?? null });
    }
    if (byPerson.size) result.set(s.currency, byPerson);
  }
  return result;
}

/** Última fecha de cuota que todavía no venció, entre todos los gastos (para avisar al cerrar). */
export function lastPendingDueOn(rows: InstallmentExpenseRow[], today: string): string | null {
  let last: string | null = null;
  for (const r of rows) {
    const dates = installmentDueDates({ count: r.installments, firstDueOn: r.first_installment_on });
    const d = dates[dates.length - 1]!;
    if (d > today && (last === null || d > last)) last = d;
  }
  return last;
}

/** "3 cuotas desde 10/01/2027" para el PDF y el Excel. */
export function installmentsText(count: number, firstDueOn: string): string {
  const [y, m, d] = firstDueOn.split('-');
  return `${count} cuotas desde ${d}/${m}/${y}`;
}

const MONTHS = ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sep.', 'oct.', 'nov.', 'dic.'];

/** '2027-03-10' → "mar. 2027". */
export function monthLabel(date: string): string {
  const [y, m] = date.split('-');
  return `${MONTHS[Number(m) - 1]} ${y}`;
}

/** Texto de la etiqueta de la lista: "Cuota 2 de 3", "3 cuotas · empieza ene. 2027" o "3 cuotas · terminadas". */
export function installmentTag(plan: InstallmentPlan, today: string): string {
  const l = installmentLabel(plan, today);
  if (l.kind === 'en_curso') return `Cuota ${l.current} de ${l.count}`;
  if (l.kind === 'terminado') return `${l.count} cuotas · terminadas`;
  return `${l.count} cuotas · empieza ${monthLabel(l.firstDueOn)}`;
}
