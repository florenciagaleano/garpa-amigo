import { summariesFromRows, type BalanceRow, type TotalRow } from '../calc/balances';
import { dueByPerson, installmentsText } from './installments-view';
import { formatDate, todayInBuenosAires } from '../calc/dates';
import { formatMoney } from '../calc/money';
import { minimizeTransfers } from '../calc/settle';
import type { Currency } from '../calc/types';

/**
 * Arma el "informe" de un grupo (lo que va al PDF, al Excel y al resumen final).
 * Funciones puras: no tocan la red ni el navegador, así se pueden testear.
 */

/** Nombres de categoría sin emoji (los PDF no dibujan emojis). */
export const CATEGORY_NAME: Record<string, string> = {
  comida: 'Comida', transporte: 'Transporte', alojamiento: 'Alojamiento', bebida: 'Bebida',
  entradas: 'Entradas', super: 'Súper', otro: 'Otro', sin_categoria: 'Sin categoría',
};

/** Colores de personas en hexadecimal (los mismos de la app). */
export const PERSON_HEX: Record<string, string> = {
  coral: '#D9480F', naranja: '#C2410C', mostaza: '#A16207', oliva: '#4D7C0F', verde_agua: '#0F766E', petroleo: '#0E7490',
  azul: '#1D4ED8', indigo: '#4338CA', violeta: '#7E22CE', fucsia: '#A21CAF', rosa: '#BE185D', pizarra: '#475569',
};

export interface ReportPerson { id: string; name: string; color: string | null; alias?: string | null }
export interface ReportExpense {
  spent_on: string; description: string; category: string | null; currency: Currency; amount_cents: number;
  payers: { participant_id: string; amount_cents: number }[];
  splits: { participant_id: string; owed_cents: number }[];
  installments?: number | null; first_installment_on?: string | null;
}
export interface ReportTransfer { from: string; to: string; currency: Currency; amount_cents: number; status?: 'pendiente' | 'pagada' }

export interface ReportInput {
  group: { name: string; start_date: string | null; end_date: string | null; status: 'activo' | 'finalizado'; finalized_at?: string | null };
  people: ReportPerson[];
  expenses: ReportExpense[];
  balances: BalanceRow[];
  totals: TotalRow[];
  /** Las del resumen final si el grupo está finalizado; si no, se calculan. */
  finalTransfers?: ReportTransfer[];
  /** Para "falta vencer" de las cuotas (AAAA-MM-DD). Por defecto, hoy en Buenos Aires. */
  today?: string;
}

export interface Report {
  title: string;
  dates: string | null;
  status: 'activo' | 'finalizado';
  people: ReportPerson[];
  expenses: (ReportExpense & { payerText: string; installmentsText: string })[];
  currencies: {
    currency: Currency;
    totalCents: number;
    /** later: lo que falta vencer de cuotas (mismo signo que el saldo; 0 si no hay). */
    people: { id: string; name: string; paid: number; owed: number; balance: number; later: number }[];
    hasLater: boolean;
    categories: { name: string; cents: number }[];
    transfers: (ReportTransfer & { fromName: string; toName: string; toAlias: string | null })[];
  }[];
  paidCount: number;
  transferCount: number;
}

export function buildReport(input: ReportInput): Report {
  const nameOf = (id: string) => input.people.find((p) => p.id === id)?.name ?? '¿?';
  const aliasOf = (id: string) => input.people.find((p) => p.id === id)?.alias ?? null;
  const summaries = summariesFromRows(input.people.map((p) => p.id), input.balances, input.totals);
  const { start_date: s, end_date: e } = input.group;
  const dates = s && e ? `${formatDate(s)} al ${formatDate(e)}` : s ? `Desde el ${formatDate(s)}` : e ? `Hasta el ${formatDate(e)}` : null;

  // Cuotas por vencer (solo con el grupo abierto: al cerrar, cada uno paga su parte completa).
  const due = input.group.status === 'finalizado' ? new Map() : dueByPerson(
    summaries,
    input.expenses.flatMap((x, i) => (x.installments && x.first_installment_on
      ? [{ id: String(i), currency: x.currency, amount_cents: x.amount_cents, installments: x.installments,
          first_installment_on: x.first_installment_on, payers: x.payers, splits: x.splits }]
      : [])),
    input.today ?? todayInBuenosAires(),
  );

  const currencies = summaries
    .filter((c) => c.totalSpentCents > 0 || c.people.some((p) => p.balanceCents !== 0))
    .map((c) => {
      const transfers: ReportTransfer[] = input.finalTransfers
        ? input.finalTransfers.filter((t) => t.currency === c.currency)
        : minimizeTransfers(c.people, c.currency).map((t) => ({ from: t.fromId, to: t.toId, currency: t.currency, amount_cents: t.amountCents }));
      return {
        currency: c.currency,
        totalCents: c.totalSpentCents,
        people: c.people
          .filter((p) => p.paidCents || p.owedCents || p.sentCents || p.receivedCents)
          .map((p) => ({ id: p.participantId, name: nameOf(p.participantId), paid: p.paidCents, owed: p.owedCents, balance: p.balanceCents,
            later: due.get(c.currency)?.get(p.participantId)?.laterCents ?? 0 })),
        hasLater: due.has(c.currency),
        categories: Object.entries(c.byCategory)
          .map(([k, v]) => ({ name: CATEGORY_NAME[k] ?? k, cents: v ?? 0 }))
          .filter((x) => x.cents > 0)
          .sort((a, b) => b.cents - a.cents),
        transfers: transfers.map((t) => ({ ...t, fromName: nameOf(t.from), toName: nameOf(t.to), toAlias: aliasOf(t.to) })),
      };
    });
  const all = currencies.flatMap((c) => c.transfers);

  return {
    title: input.group.name,
    dates,
    status: input.group.status,
    people: input.people,
    expenses: [...input.expenses]
      .sort((a, b) => a.spent_on.localeCompare(b.spent_on))
      .map((x) => ({
        ...x,
        payerText: x.payers.length === 1
          ? nameOf(x.payers[0]!.participant_id)
          : x.payers.map((p) => `${nameOf(p.participant_id)} ${formatMoney(p.amount_cents, x.currency)}`).join(', '),
        installmentsText: x.installments && x.first_installment_on ? installmentsText(x.installments, x.first_installment_on) : '',
      })),
    currencies,
    paidCount: all.filter((t) => t.status === 'pagada').length,
    transferCount: all.length,
  };
}

// ---------- CSV para Excel ----------

/** Monto para Excel en español: sin separador de miles y con coma decimal ("1234,50"). */
export function excelNumber(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}

/**
 * Texto seguro para CSV: entre comillas si hace falta y sin "fórmulas"
 * (un gasto llamado "=HIPERVINCULO(...)" no tiene que ejecutarse al abrir el Excel).
 */
export function csvText(value: string): string {
  let v = value.replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[;"]/.test(v) || v !== v.trim() ? `"${v.replace(/"/g, '""')}"` : v;
}

/**
 * CSV con punto y coma (lo que espera Excel con configuración en español) y BOM
 * para que respete las tildes. Tres partes: gastos (con lo que le toca a cada uno),
 * saldos por persona y quién le paga a quién.
 */
export function buildCsv(r: Report): string {
  const rows: string[][] = [];
  const people = r.people;
  rows.push([csvText(r.title)]);
  if (r.dates) rows.push([csvText(r.dates)]);
  rows.push([]);

  rows.push(['Gastos']);
  const anyInstallments = r.expenses.some((x) => x.installmentsText);
  rows.push(['Fecha', 'Descripción', 'Categoría', 'Moneda', 'Monto', ...(anyInstallments ? ['Cuotas'] : []), 'Pagó',
    ...people.map((p) => csvText(`Le toca a ${p.name}`))]);
  for (const x of r.expenses) {
    rows.push([
      formatDate(x.spent_on), csvText(x.description), CATEGORY_NAME[x.category ?? 'sin_categoria'] ?? '', x.currency,
      excelNumber(x.amount_cents), ...(anyInstallments ? [x.installmentsText] : []), csvText(x.payerText),
      ...people.map((p) => {
        const s = x.splits.find((sp) => sp.participant_id === p.id);
        return s ? excelNumber(s.owed_cents) : '';
      }),
    ]);
  }

  for (const c of r.currencies) {
    rows.push([]);
    rows.push([`Saldos en ${c.currency === 'ARS' ? 'pesos' : 'dólares'}`]);
    rows.push(['Persona', 'Puso', 'Le tocaba', 'Saldo (positivo = le deben)', ...(c.hasLater ? ['Hoy', 'Falta vencer'] : [])]);
    for (const p of c.people) {
      rows.push([csvText(p.name), excelNumber(p.paid), excelNumber(p.owed), excelNumber(p.balance),
        ...(c.hasLater ? [excelNumber(p.balance - p.later), excelNumber(p.later)] : [])]);
    }
    rows.push([]);
    rows.push([`Quién le paga a quién (${c.currency === 'ARS' ? 'pesos' : 'dólares'})`]);
    rows.push(['Paga', 'Cobra', 'Monto', 'Alias o CBU', 'Estado']);
    for (const t of c.transfers) {
      rows.push([csvText(t.fromName), csvText(t.toName), excelNumber(t.amount_cents), csvText(t.toAlias ?? ''),
        t.status === 'pagada' ? 'Pagada' : t.status === 'pendiente' ? 'Pendiente' : '']);
    }
  }
  return '﻿' + rows.map((r) => r.join(';')).join('\r\n') + '\r\n';
}

/** Nombre de archivo sin caracteres raros: "Bariloche 2027" → "garpa-amigo-bariloche-2027". */
export function fileSlug(name: string): string {
  const s = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `garpa-amigo-${s || 'grupo'}`;
}
