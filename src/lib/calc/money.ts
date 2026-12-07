import { CalcError, type Cents, type Currency } from './types';

/** Monto máximo aceptado: $ 1.000.000.000.000 (evita salir de los enteros seguros). */
export const MAX_AMOUNT_CENTS = 100_000_000_000_000;

export function assertCents(value: number, label = 'monto'): void {
  if (!Number.isSafeInteger(value)) {
    throw new CalcError('NOT_INTEGER', `El ${label} tiene que ser un número entero de centavos.`);
  }
  if (Math.abs(value) > MAX_AMOUNT_CENTS) {
    throw new CalcError('TOO_LARGE', `El ${label} es demasiado grande.`);
  }
}

const SYMBOL: Record<Currency, string> = { ARS: '$', USD: 'US$' };

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Formato argentino: $ 25.000,50 · US$ 100 · -$ 1.500
 * Los decimales se muestran solo si no son cero, salvo `alwaysDecimals`.
 */
export function formatMoney(
  cents: Cents,
  currency: Currency,
  opts: { alwaysDecimals?: boolean } = {},
): string {
  assertCents(cents);
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  let text = `${SYMBOL[currency]} ${groupThousands(String(whole))}`;
  if (frac !== 0 || opts.alwaysDecimals) {
    text += `,${String(frac).padStart(2, '0')}`;
  }
  return negative ? `-${text}` : text;
}

/**
 * Convierte lo que escribe la persona a centavos.
 * - Con coma: la coma es decimal y los puntos son miles ("25.000,50" → 2500050).
 * - Sin coma: los puntos son miles ("1.500" → 150000), salvo un único punto
 *   seguido de 1 o 2 dígitos al final, que se toma como decimal ("12.5" → 1250),
 *   porque algunos teclados de celular solo tienen punto.
 * Devuelve null si no es un monto válido.
 */
export function parseMoney(input: string): Cents | null {
  let s = input.trim().replace(/^(US\$|\$)/i, '').replace(/\s/g, '');
  if (s === '') return null;

  let intPart: string;
  let fracPart = '';

  if (s.includes(',')) {
    const parts = s.split(',');
    if (parts.length !== 2) return null;
    intPart = parts[0]!;
    fracPart = parts[1]!;
    if (!/^\d{1,3}(\.\d{3})*$|^\d*$/.test(intPart)) return null;
    intPart = intPart.replace(/\./g, '');
    if (intPart === '' && fracPart === '') return null;
  } else {
    const decimalDot = /^(\d+)\.(\d{1,2})$/.exec(s);
    if (decimalDot) {
      intPart = decimalDot[1]!;
      fracPart = decimalDot[2]!;
    } else {
      if (!/^\d{1,3}(\.\d{3})*$|^\d+$/.test(s)) return null;
      intPart = s.replace(/\./g, '');
    }
  }

  if (!/^\d*$/.test(fracPart) || fracPart.length > 2) return null;
  if (intPart === '') intPart = '0';

  const cents = Number(intPart) * 100 + Number(fracPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents > MAX_AMOUNT_CENTS) return null;
  return cents;
}
