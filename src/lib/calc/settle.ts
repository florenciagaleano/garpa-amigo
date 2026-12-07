import type { CurrencySummary } from './balances';
import { CalcError, type Cents, type Currency, type ParticipantId, type Transfer } from './types';

/** Hasta esta cantidad de personas con saldo se busca el mínimo exacto. */
export const EXACT_LIMIT = 15;

interface Entry {
  id: ParticipantId;
  amount: Cents; // > 0 a favor, < 0 en contra
}

/**
 * Salda un conjunto de saldos que suma cero emparejando siempre al que más debe
 * con al que más tiene a favor. Usa como máximo (cantidad de personas − 1) pagos.
 */
function greedy(entries: Entry[], currency: Currency): Transfer[] {
  const creditors = entries.filter((e) => e.amount > 0).map((e) => ({ ...e }));
  const debtors = entries.filter((e) => e.amount < 0).map((e) => ({ id: e.id, amount: -e.amount }));
  const byAmount = (a: Entry, b: Entry) => b.amount - a.amount || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const out: Transfer[] = [];

  while (creditors.length && debtors.length) {
    creditors.sort(byAmount);
    debtors.sort(byAmount);
    const c = creditors[0]!;
    const d = debtors[0]!;
    const amount = Math.min(c.amount, d.amount);
    out.push({ currency, fromId: d.id, toId: c.id, amountCents: amount });
    c.amount -= amount;
    d.amount -= amount;
    if (c.amount === 0) creditors.shift();
    if (d.amount === 0) debtors.shift();
  }
  return out;
}

/**
 * Divide a las personas en la mayor cantidad posible de subgrupos que suman cero.
 * Cada subgrupo de k personas se salda con k − 1 pagos, así que maximizar
 * la cantidad de subgrupos minimiza la cantidad total de pagos.
 * Programación dinámica sobre subconjuntos: O(2^n · n), viable hasta ~15 personas.
 */
function zeroSumGroups(entries: Entry[]): Entry[][] {
  const n = entries.length;
  const full = (1 << n) - 1;
  const sum = new Array<number>(1 << n).fill(0);
  for (let m = 1; m <= full; m++) {
    const low = m & -m;
    const i = 31 - Math.clz32(low);
    sum[m] = sum[m ^ low]! + entries[i]!.amount;
  }
  const dp = new Int8Array(1 << n);
  for (let m = 1; m <= full; m++) {
    let best = 0;
    for (let i = 0; i < n; i++) {
      if (m & (1 << i)) {
        const v = dp[m ^ (1 << i)]!;
        if (v > best) best = v;
      }
    }
    dp[m] = best + (sum[m] === 0 ? 1 : 0);
  }

  // Reconstrucción: se van sacando personas; el orden inverso arma los subgrupos.
  const order: number[] = [];
  let m = full;
  while (m) {
    let pick = -1;
    let best = -1;
    for (let i = 0; i < n; i++) {
      if (m & (1 << i) && dp[m ^ (1 << i)]! > best) {
        best = dp[m ^ (1 << i)]!;
        pick = i;
      }
    }
    order.push(pick);
    m ^= 1 << pick;
  }
  order.reverse();

  const groups: Entry[][] = [];
  let current: Entry[] = [];
  let acc = 0;
  for (const i of order) {
    current.push(entries[i]!);
    acc += entries[i]!.amount;
    if (acc === 0) {
      groups.push(current);
      current = [];
    }
  }
  return groups;
}

/**
 * Dado el saldo de cada persona en UNA moneda, devuelve la menor cantidad de
 * transferencias que deja a todos en cero.
 */
export function minimizeTransfers(
  balances: { participantId: ParticipantId; balanceCents: Cents }[],
  currency: Currency,
): Transfer[] {
  const entries: Entry[] = balances
    .filter((b) => b.balanceCents !== 0)
    .map((b) => ({ id: b.participantId, amount: b.balanceCents }));
  const total = entries.reduce((a, e) => a + e.amount, 0);
  if (total !== 0) {
    throw new CalcError('UNBALANCED', 'Los saldos no suman cero: hay un error en los datos.');
  }
  if (entries.length === 0) return [];
  if (entries.length > EXACT_LIMIT) return greedy(entries, currency);
  return zeroSumGroups(entries).flatMap((g) => greedy(g, currency));
}

/** Transferencias sugeridas para todas las monedas del grupo (pesos primero). */
export function settleAll(summaries: CurrencySummary[]): Transfer[] {
  return summaries.flatMap((s) => minimizeTransfers(s.people, s.currency));
}
