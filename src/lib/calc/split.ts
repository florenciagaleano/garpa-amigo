import { assertCents } from './money';
import {
  CalcError,
  ONE_SHARE,
  PERCENT_TOTAL,
  type Cents,
  type Expense,
  type ParticipantId,
  type SplitEntry,
  type SplitType,
} from './types';

/**
 * Reparte `total` centavos en proporción a `weights` con el método del mayor resto:
 * cada uno recibe la parte entera y los centavos sobrantes van a quienes tienen
 * mayor resto (empate → el que aparece primero). La suma da EXACTAMENTE `total`.
 */
export function allocate(total: Cents, weights: number[]): Cents[] {
  assertCents(total);
  if (weights.length === 0) throw new CalcError('NO_WEIGHTS', 'No hay a quién repartir.');
  for (const w of weights) {
    if (!Number.isSafeInteger(w) || w < 0) {
      throw new CalcError('BAD_WEIGHT', 'Los valores para dividir tienen que ser enteros positivos.');
    }
  }
  const sumW = weights.reduce((a, b) => a + b, 0);
  if (sumW === 0) throw new CalcError('ZERO_WEIGHTS', 'Al menos una persona tiene que participar.');

  // BigInt para que total × peso nunca pierda precisión.
  const T = BigInt(total);
  const S = BigInt(sumW);
  const sign = T < 0n ? -1n : 1n;
  const absT = T * sign;

  const base: bigint[] = [];
  const rema: { i: number; r: bigint }[] = [];
  let assigned = 0n;
  weights.forEach((w, i) => {
    const num = absT * BigInt(w);
    const q = num / S;
    base.push(q);
    assigned += q;
    rema.push({ i, r: num % S });
  });

  let leftover = absT - assigned;
  rema.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  for (const { i } of rema) {
    if (leftover === 0n) break;
    base[i]! += 1n;
    leftover -= 1n;
  }
  return base.map((v) => Number(v * sign));
}

function ensureUniqueParticipants(entries: { participantId: ParticipantId }[], label: string) {
  const seen = new Set<ParticipantId>();
  for (const e of entries) {
    if (seen.has(e.participantId)) {
      throw new CalcError('DUPLICATE', `Una persona aparece dos veces en ${label}.`);
    }
    seen.add(e.participantId);
  }
}

/**
 * Calcula cuánto le corresponde pagar a cada participante del gasto.
 * Devuelve un Map participante → centavos cuya suma es exactamente `amountCents`.
 */
export function computeShares(
  amountCents: Cents,
  splitType: SplitType,
  splits: SplitEntry[],
): Map<ParticipantId, Cents> {
  assertCents(amountCents);
  if (amountCents <= 0) throw new CalcError('NON_POSITIVE', 'El monto tiene que ser mayor a cero.');
  if (splits.length === 0) {
    throw new CalcError('NO_PARTICIPANTS', 'Elegí al menos una persona para dividir el gasto.');
  }
  ensureUniqueParticipants(splits, 'la división');

  const values = splits.map((s) => s.value ?? 0);
  let owed: Cents[];

  switch (splitType) {
    case 'iguales':
      owed = allocate(amountCents, splits.map(() => 1));
      break;

    case 'montos': {
      values.forEach((v) => assertCents(v));
      if (values.some((v) => v < 0)) {
        throw new CalcError('NEGATIVE', 'Los montos no pueden ser negativos.');
      }
      const sum = values.reduce((a, b) => a + b, 0);
      if (sum !== amountCents) {
        throw new CalcError(
          'AMOUNTS_MISMATCH',
          sum < amountCents
            ? 'La suma de los montos es menor que el total del gasto.'
            : 'La suma de los montos supera el total del gasto.',
        );
      }
      owed = values;
      break;
    }

    case 'porcentajes': {
      const sum = values.reduce((a, b) => a + b, 0);
      if (sum !== PERCENT_TOTAL) {
        throw new CalcError('PERCENT_MISMATCH', 'Los porcentajes tienen que sumar 100%.');
      }
      owed = allocate(amountCents, values);
      break;
    }

    case 'partes':
      if (values.some((v) => v < 0)) {
        throw new CalcError('NEGATIVE', 'Las partes no pueden ser negativas.');
      }
      owed = allocate(amountCents, values);
      break;

    default:
      throw new CalcError('BAD_SPLIT_TYPE', 'Forma de dividir desconocida.');
  }

  const result = new Map<ParticipantId, Cents>();
  splits.forEach((s, i) => {
    const v = owed[i]!;
    if (v !== 0) result.set(s.participantId, v);
  });
  return result;
}

/** Valida que quienes pagaron sumen exactamente el total. */
export function validatePayers(expense: Pick<Expense, 'amountCents' | 'payers'>): void {
  if (expense.payers.length === 0) {
    throw new CalcError('NO_PAYERS', 'Indicá quién pagó.');
  }
  ensureUniqueParticipants(expense.payers, 'quienes pagaron');
  let sum = 0;
  for (const p of expense.payers) {
    assertCents(p.amountCents);
    if (p.amountCents <= 0) {
      throw new CalcError('NON_POSITIVE', 'Lo que pagó cada persona tiene que ser mayor a cero.');
    }
    sum += p.amountCents;
  }
  if (sum !== expense.amountCents) {
    throw new CalcError('PAYERS_MISMATCH', 'Lo que pagó cada uno no suma el total del gasto.');
  }
}

/** Valida un gasto completo y devuelve lo que le corresponde a cada uno. */
export function validateExpense(expense: Expense): Map<ParticipantId, Cents> {
  validatePayers(expense);
  return computeShares(expense.amountCents, expense.splitType, expense.splits);
}

export { ONE_SHARE, PERCENT_TOTAL };
