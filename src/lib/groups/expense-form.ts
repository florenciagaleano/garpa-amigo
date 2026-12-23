import { computeShares } from '../calc/split';
import { installmentPreview, splitIntoInstallments, validateInstallmentPlan } from '../calc/installments';
import { parseMoney } from '../calc/money';
import { CalcError, type Category, type Currency, type SplitType } from '../calc/types';

/**
 * Estado del formulario de gasto (lo que escribe la persona, como texto) y su
 * conversión al formato que guarda la base. Sin React: se testea aparte.
 */
export interface ExpenseFormState {
  amountText: string;
  currency: Currency;
  description: string;
  category: Category | null;
  spentOn: string; // AAAA-MM-DD
  payerMode: 'uno' | 'varios';
  payerId: string;
  payerAmounts: Record<string, string>;
  splitType: SplitType;
  included: string[]; // ids de quienes participan, en orden
  splitValues: Record<string, string>; // montos, porcentajes o partes según el tipo
  /** "¿En cuotas?" (apagado por defecto). */
  installmentsOn: boolean;
  /** Cantidad como texto: la pone un botón (3, 6, 9, 12) o se escribe con "Otra". */
  installmentsText: string;
  /** Fecha de la primera cuota, AAAA-MM-DD. */
  firstInstallmentOn: string;
}

export interface ExpensePayload {
  id: string;
  group_id: string;
  description: string;
  category: Category | null;
  spent_on: string;
  currency: Currency;
  amount_cents: number;
  split_type: SplitType;
  payers: { participant_id: string; amount_cents: number }[];
  splits: { participant_id: string; input_value: number; owed_cents: number }[];
  /** null = gasto común. Siempre se mandan las dos claves (una app vieja no las manda y la base conserva las que había). */
  installments: number | null;
  first_installment_on: string | null;
}

/** "33,33" → 3333 con 2 decimales; "0,5" → 500 con 3. Devuelve null si no es número. */
export function parseDecimal(text: string, decimals: number): number | null {
  const s = text.trim().replace(/\s/g, '').replace(',', '.');
  if (s === '') return null;
  const m = new RegExp(`^(\\d+)(?:\\.(\\d{0,${decimals}}))?$`).exec(s);
  if (!m) return null;
  return Number(m[1]) * 10 ** decimals + Number((m[2] ?? '').padEnd(decimals, '0') || 0);
}

/** 3333 → "33,33"; 500 (milésimas) → "0,5". */
export function formatDecimal(value: number, decimals: number): string {
  const whole = Math.floor(value / 10 ** decimals);
  const frac = String(value % 10 ** decimals).padStart(decimals, '0').replace(/0+$/, '');
  return frac ? `${whole},${frac}` : String(whole);
}

export function defaultForm(opts: {
  participantIds: string[];
  meId: string | null;
  currency: Currency;
  today: string;
  defaultShares?: Record<string, number>;
}): ExpenseFormState {
  const payer = opts.meId ?? opts.participantIds[0] ?? '';
  return {
    amountText: '',
    currency: opts.currency,
    description: '',
    category: null,
    spentOn: opts.today,
    payerMode: 'uno',
    payerId: payer,
    payerAmounts: {},
    splitType: 'iguales',
    included: [...opts.participantIds],
    splitValues: Object.fromEntries(
      opts.participantIds.map((id) => [id, formatDecimal(opts.defaultShares?.[id] ?? 1000, 3)]),
    ),
    installmentsOn: false,
    installmentsText: '3',
    firstInstallmentOn: opts.today,
  };
}

type Result = { ok: true; payload: ExpensePayload } | { ok: false; error: string };

/** Valida el formulario y arma lo que se manda a `save_expense`. */
export function buildExpensePayload(state: ExpenseFormState, ids: { id: string; groupId: string }): Result {
  try {
    const amount = parseMoney(state.amountText);
    if (amount === null || amount <= 0) return { ok: false, error: 'Poné el monto.' };
    const description = state.description.trim();
    if (!description) return { ok: false, error: 'Poné qué fue (por ejemplo "Súper").' };
    if (description.length > 80) return { ok: false, error: 'La descripción es muy larga (máximo 80 letras).' };

    // Quién pagó
    let payers: ExpensePayload['payers'];
    if (state.payerMode === 'uno') {
      if (!state.payerId) return { ok: false, error: 'Elegí quién pagó.' };
      payers = [{ participant_id: state.payerId, amount_cents: amount }];
    } else {
      payers = [];
      for (const [pid, text] of Object.entries(state.payerAmounts)) {
        if (!text.trim()) continue;
        const v = parseMoney(text);
        if (v === null) return { ok: false, error: 'Revisá lo que pagó cada uno.' };
        if (v > 0) payers.push({ participant_id: pid, amount_cents: v });
      }
      if (payers.length === 0) return { ok: false, error: 'Poné cuánto pagó cada uno.' };
      const sum = payers.reduce((a, p) => a + p.amount_cents, 0);
      if (sum !== amount) {
        return { ok: false, error: `Lo que pagó cada uno suma distinto del total (faltan o sobran ${Math.abs(amount - sum) / 100}).` };
      }
    }

    // Entre quiénes y cómo se divide
    if (state.included.length === 0) return { ok: false, error: 'Elegí al menos una persona para dividir.' };
    const entries: { participantId: string; value: number }[] = [];
    for (const pid of state.included) {
      const text = state.splitValues[pid] ?? '';
      let value: number | null;
      switch (state.splitType) {
        case 'iguales': value = 1; break;
        case 'montos': value = text.trim() === '' ? 0 : parseMoney(text); break;
        case 'porcentajes': value = text.trim() === '' ? 0 : parseDecimal(text, 2); break;
        case 'partes': value = text.trim() === '' ? 0 : parseDecimal(text, 3); break;
      }
      if (value === null) return { ok: false, error: 'Revisá los valores de la división.' };
      if (value > 0) entries.push({ participantId: pid, value });
    }
    if (entries.length === 0) return { ok: false, error: 'Elegí al menos una persona para dividir.' };

    const shares = computeShares(amount, state.splitType, entries);
    let installments: number | null = null;
    let firstInstallmentOn: string | null = null;
    if (state.installmentsOn) {
      const n = /^\d+$/.test(state.installmentsText.trim()) ? Number(state.installmentsText.trim()) : NaN;
      validateInstallmentPlan({ count: n, firstDueOn: state.firstInstallmentOn });
      installments = n;
      firstInstallmentOn = state.firstInstallmentOn;
    }

    const splits = entries.map((e) => ({
      participant_id: e.participantId,
      input_value: e.value,
      owed_cents: shares.get(e.participantId) ?? 0,
    }));

    return {
      ok: true,
      payload: {
        id: ids.id,
        group_id: ids.groupId,
        description,
        category: state.category,
        spent_on: state.spentOn,
        currency: state.currency,
        amount_cents: amount,
        split_type: state.splitType,
        payers,
        splits,
        installments,
        first_installment_on: firstInstallmentOn,
      },
    };
  } catch (e) {
    if (e instanceof CalcError) return { ok: false, error: e.message };
    throw e;
  }
}

/** Para editar: convierte un gasto guardado de nuevo al formulario. */
export function formFromExpense(
  e: {
    description: string; category: Category | null; spent_on: string; currency: Currency; amount_cents: number;
    split_type: SplitType;
    payers: { participant_id: string; amount_cents: number }[];
    splits: { participant_id: string; input_value: number }[];
    installments?: number | null; first_installment_on?: string | null;
  },
  participantIds: string[],
): ExpenseFormState {
  const money = (c: number) => formatDecimal(c, 2);
  const splitValues: Record<string, string> = Object.fromEntries(participantIds.map((id) => [id, '']));
  for (const s of e.splits) {
    splitValues[s.participant_id] =
      e.split_type === 'montos' ? money(s.input_value)
      : e.split_type === 'porcentajes' ? formatDecimal(s.input_value, 2)
      : e.split_type === 'partes' ? formatDecimal(s.input_value, 3)
      : '1';
  }
  const varios = e.payers.length > 1;
  return {
    amountText: money(e.amount_cents),
    currency: e.currency,
    description: e.description,
    category: e.category,
    spentOn: e.spent_on,
    payerMode: varios ? 'varios' : 'uno',
    payerId: e.payers[0]?.participant_id ?? '',
    payerAmounts: Object.fromEntries(e.payers.map((p) => [p.participant_id, money(p.amount_cents)])),
    splitType: e.split_type,
    included: e.splits.map((s) => s.participant_id),
    splitValues,
    installmentsOn: Boolean(e.installments),
    installmentsText: String(e.installments ?? 3),
    firstInstallmentOn: e.first_installment_on ?? e.spent_on,
  };
}

/**
 * Vista previa de las cuotas: "3 cuotas de $40.000 · a cada uno le tocan $20.000 por mes".
 * Devuelve null si el formulario todavía no está completo.
 */
export function installmentsSummary(payload: ExpensePayload): {
  count: number; installmentCents: number; even: boolean; samePerPerson: number | null;
  /** Si a cada persona le toca lo mismo todos los meses (sin centavos de diferencia). */
  perPersonEven: boolean;
  perPerson: { participant_id: string; cents: number }[];
} | null {
  if (!payload.installments) return null;
  const shares = new Map(payload.splits.filter((s) => s.owed_cents > 0).map((s) => [s.participant_id, s.owed_cents]));
  const p = installmentPreview(payload.amount_cents, payload.installments, shares);
  return {
    count: payload.installments,
    installmentCents: p.installmentCents,
    even: p.even,
    samePerPerson: p.samePerPerson,
    perPersonEven: [...shares.values()].every((c) => {
      const parts = splitIntoInstallments(c, payload.installments!);
      return parts.every((x) => x === parts[0]);
    }),
    perPerson: [...p.perPerson].map(([participant_id, cents]) => ({ participant_id, cents })),
  };
}

/** Sugerencia de categoría según lo que se escribe. */
export function guessCategory(description: string): Category | null {
  const d = description.toLowerCase();
  const rules: [Category, RegExp][] = [
    ['super', /s[uú]per|mercado|chino|almac[eé]n|carrefour|coto|d[ií]a\b|jumbo/],
    ['bebida', /vino|birra|cerveza|fernet|bebida|gaseosa|agua|coca|tragos?/],
    ['comida', /asado|cena|almuerzo|desayuno|pizza|comida|resto|empanadas|helado|caf[eé]|carne|parrilla|sushi/],
    ['transporte', /nafta|uber|taxi|cabify|colectivo|micro|peaje|vuelo|avi[oó]n|tren|remis|estacionamiento|combustible|auto/],
    ['alojamiento', /hotel|caba[ñn]a|airbnb|hostel|alojamiento|depto|departamento|alquiler/],
    ['entradas', /entrada|excursi[oó]n|museo|cerro|aerosilla|parque|show|recital|tour|pase/],
  ];
  for (const [cat, re] of rules) if (re.test(d)) return cat;
  return null;
}

type SnapRow = { participant_id?: unknown; amount_cents?: unknown; input_value?: unknown };

/**
 * Firma de "quién pagó" para comparar versiones de un gasto en el historial.
 * Con un solo pagador importa quién; con varios, también cuánto puso cada uno.
 */
export function payersSignature(rows: unknown): string {
  const list = Array.isArray(rows) ? (rows as SnapRow[]) : [];
  return list
    .map((r) => String(r.participant_id) + (list.length > 1 ? `:${Number(r.amount_cents)}` : ''))
    .sort()
    .join('|');
}

/**
 * Firma de "cómo se divide": entre quiénes y, salvo en partes iguales, con qué
 * valores (%, partes o montos). Ignora lo que le toca a cada uno en pesos,
 * que cambia solo cuando cambia el total.
 */
export function splitsSignature(rows: unknown, splitType: unknown): string {
  const list = Array.isArray(rows) ? (rows as SnapRow[]) : [];
  return String(splitType) + '#' + list
    .map((r) => String(r.participant_id) + (splitType === 'iguales' ? '' : `:${Number(r.input_value ?? 1)}`))
    .sort()
    .join('|');
}
