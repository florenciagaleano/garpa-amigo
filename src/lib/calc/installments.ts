import { allocate, validateExpense } from './split';
import { assertCents } from './money';
import { CalcError, type Cents, type Currency, type Expense, type ParticipantId } from './types';

/**
 * Gastos en cuotas (decisión de Flor, 23/12):
 * - El gasto cuenta ENTERO en el saldo desde el día de la compra (como cualquier gasto).
 *   Las cuotas solo agregan un desglose: de lo que debés, cuánto ya venció y cuánto falta.
 * - Las cuotas no se guardan sueltas: se calculan con la cantidad y la fecha de la primera.
 * - "Vencida" es por fecha, no "pagada": los pagos siguen siendo generales y se
 *   descuentan primero de lo vencido.
 * - Si la primera cuota es un 31, en los meses cortos vence el último día del mes.
 */

export const MIN_INSTALLMENTS = 2;
export const MAX_INSTALLMENTS = 24;
/** Botones del formulario; "Otra" deja escribir de MIN a MAX. */
export const INSTALLMENT_PRESETS = [3, 6, 9, 12] as const;

export interface InstallmentPlan {
  count: number;
  /** Fecha de la primera cuota, 'AAAA-MM-DD'. */
  firstDueOn: string;
}

export type ExpenseWithInstallments = Expense & { installments?: InstallmentPlan | null };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseIso(date: string): { y: number; m: number; d: number } {
  const match = ISO_DATE.exec(date);
  if (!match) throw new CalcError('BAD_DATE', 'La fecha de la primera cuota no es válida.');
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) {
    throw new CalcError('BAD_DATE', 'La fecha de la primera cuota no es válida.');
  }
  return { y, m, d };
}

function daysInMonth(y: number, m: number): number {
  // Día 0 del mes siguiente = último día de este mes (en UTC: sin zonas horarias).
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

const pad = (n: number) => String(n).padStart(2, '0');

export function validateInstallmentPlan(plan: InstallmentPlan): void {
  if (!Number.isInteger(plan.count) || plan.count < MIN_INSTALLMENTS || plan.count > MAX_INSTALLMENTS) {
    throw new CalcError('BAD_INSTALLMENTS', `Las cuotas tienen que ser entre ${MIN_INSTALLMENTS} y ${MAX_INSTALLMENTS}.`);
  }
  parseIso(plan.firstDueOn);
}

/** Fechas de vencimiento: mismo día cada mes; si el mes es más corto, el último día. */
export function installmentDueDates(plan: InstallmentPlan): string[] {
  validateInstallmentPlan(plan);
  const { y, m, d } = parseIso(plan.firstDueOn);
  const dates: string[] = [];
  for (let i = 0; i < plan.count; i++) {
    const monthIndex = m - 1 + i;
    const year = y + Math.floor(monthIndex / 12);
    const month = (monthIndex % 12) + 1;
    dates.push(`${year}-${pad(month)}-${pad(Math.min(d, daysInMonth(year, month)))}`);
  }
  return dates;
}

/**
 * Parte un monto en `count` cuotas que suman exacto: los centavos que sobran van a
 * las primeras ($100 en 3 → $33,34 + $33,33 + $33,33).
 */
export function splitIntoInstallments(totalCents: Cents, count: number): Cents[] {
  assertCents(totalCents);
  if (!Number.isInteger(count) || count < 1) throw new CalcError('BAD_INSTALLMENTS', 'Cantidad de cuotas inválida.');
  return allocate(totalCents, Array.from({ length: count }, () => 1));
}

export interface Installment {
  number: number; // 1..count
  dueOn: string;
  /** Lo que muestra la tarjeta: total / cuotas. */
  amountCents: Cents;
  /** Por persona: lo que puso (si pagó) menos lo que le toca, en esta cuota. */
  net: Map<ParticipantId, Cents>;
}

/**
 * Cronograma de un gasto en cuotas. La parte de cada persona (lo que pagó y lo que le
 * toca) se reparte en cuotas por separado, así que sumando las cuotas de una persona
 * da EXACTO lo de esa persona en el gasto.
 * Ojo: dentro de UNA cuota, la suma entre todas las personas puede no dar 0 por 1 o 2
 * centavos (se redondea por persona). No importa para lo que se muestra, que es por persona.
 */
export function installmentSchedule(expense: ExpenseWithInstallments): Installment[] {
  const plan = expense.installments;
  if (!plan) return [];
  const dates = installmentDueDates(plan);
  const owed = validateExpense(expense);
  const amounts = splitIntoInstallments(expense.amountCents, plan.count);

  const perPerson = new Map<ParticipantId, Cents[]>();
  const add = (id: ParticipantId, total: Cents, sign: 1 | -1) => {
    const parts = splitIntoInstallments(total, plan.count);
    const acc = perPerson.get(id) ?? Array.from({ length: plan.count }, () => 0);
    parts.forEach((v, i) => { acc[i]! += sign * v; });
    perPerson.set(id, acc);
  };
  for (const p of expense.payers) add(p.participantId, p.amountCents, 1);
  for (const [id, cents] of owed) add(id, cents, -1);

  return dates.map((dueOn, i) => {
    const net = new Map<ParticipantId, Cents>();
    for (const [id, parts] of perPerson) if (parts[i] !== 0) net.set(id, parts[i]!);
    return { number: i + 1, dueOn, amountCents: amounts[i]!, net };
  });
}

/** Cuántas cuotas ya vencieron a la fecha `today` ('AAAA-MM-DD', hora de Buenos Aires). */
export function dueInstallmentsCount(plan: InstallmentPlan, today: string): number {
  return installmentDueDates(plan).filter((d) => d <= today).length;
}

export type InstallmentLabel =
  | { kind: 'por_empezar'; count: number; firstDueOn: string }
  | { kind: 'en_curso'; current: number; count: number }
  | { kind: 'terminado'; count: number };

/** Etiqueta para la lista: "3 cuotas · la 1.ª vence…", "Cuota 2 de 3" o "3 cuotas · terminado". */
export function installmentLabel(plan: InstallmentPlan, today: string): InstallmentLabel {
  const due = dueInstallmentsCount(plan, today);
  if (due === 0) return { kind: 'por_empezar', count: plan.count, firstDueOn: plan.firstDueOn };
  if (due >= plan.count) return { kind: 'terminado', count: plan.count };
  return { kind: 'en_curso', current: due, count: plan.count };
}

/**
 * Por moneda y persona: lo que falta vencer, con signo (+ le van a deber, − va a deber),
 * sumando las cuotas con fecha posterior a `today` de todos los gastos en cuotas.
 */
export function futureNetByCurrency(
  expenses: ExpenseWithInstallments[],
  today: string,
): Map<Currency, Map<ParticipantId, Cents>> {
  const result = new Map<Currency, Map<ParticipantId, Cents>>();
  for (const e of expenses) {
    if (!e.installments) continue;
    const byPerson = result.get(e.currency) ?? new Map<ParticipantId, Cents>();
    for (const inst of installmentSchedule(e)) {
      if (inst.dueOn <= today) continue;
      for (const [id, v] of inst.net) byPerson.set(id, (byPerson.get(id) ?? 0) + v);
    }
    result.set(e.currency, byPerson);
  }
  return result;
}

export interface DueBreakdown {
  /** Lo que debe (o le deben) ya, con lo vencido. Mismo signo que el saldo. */
  todayCents: Cents;
  /** Lo que todavía no venció. Mismo signo que el saldo. */
  laterCents: Cents;
}

/**
 * Desglose del saldo de una persona: `balanceCents` es el saldo total (como hoy) y
 * `futureNetCents` lo que falta vencer de sus cuotas. Los pagos se descuentan primero
 * de lo vencido, así que "falta vencer" nunca supera la deuda (o el crédito) total.
 * Siempre: todayCents + laterCents === balanceCents.
 */
export function dueBreakdown(balanceCents: Cents, futureNetCents: Cents): DueBreakdown {
  assertCents(balanceCents);
  assertCents(futureNetCents);
  let later = 0;
  if (balanceCents < 0 && futureNetCents < 0) later = Math.max(balanceCents, futureNetCents);
  if (balanceCents > 0 && futureNetCents > 0) later = Math.min(balanceCents, futureNetCents);
  return { todayCents: balanceCents - later, laterCents: later };
}

/** Lo que va en la vista previa del formulario: "3 cuotas de $40.000". */
export function installmentPreview(totalCents: Cents, count: number, shares: Map<ParticipantId, Cents>) {
  const amounts = splitIntoInstallments(totalCents, count);
  const perPerson = new Map<ParticipantId, Cents>();
  for (const [id, cents] of shares) perPerson.set(id, splitIntoInstallments(cents, count)[0]!);
  const values = [...perPerson.values()];
  return {
    /** Monto de la cuota más alta (la primera, si hay centavos de más). */
    installmentCents: amounts[0]!,
    /** Todas las cuotas iguales (sin centavos de diferencia). */
    even: amounts.every((a) => a === amounts[0]),
    perPerson,
    /** Si a todos les toca lo mismo por mes, ese monto; si no, null. */
    samePerPerson: values.length > 0 && values.every((v) => v === values[0]) ? values[0]! : null,
  };
}
