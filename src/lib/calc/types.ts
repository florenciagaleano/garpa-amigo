/**
 * Tipos de dominio del módulo de cálculo.
 * Todos los montos son ENTEROS en centavos. Nunca decimales.
 * Pesos y dólares no se mezclan: todo cálculo se hace por moneda.
 */

export const CURRENCIES = ['ARS', 'USD'] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Entero en centavos (ej: $ 25.000,50 → 2500050). */
export type Cents = number;

export type ParticipantId = string;

export type SplitType = 'iguales' | 'montos' | 'porcentajes' | 'partes';

export const CATEGORIES = [
  'comida',
  'transporte',
  'alojamiento',
  'bebida',
  'entradas',
  'super',
  'otro',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** Una persona que pagó (todo o parte de) un gasto. */
export interface Payer {
  participantId: ParticipantId;
  amountCents: Cents;
}

/**
 * Una persona que participa del gasto. El significado de `value` depende del tipo:
 * - iguales:     se ignora (cada uno cuenta 1)
 * - montos:      centavos que le corresponden
 * - porcentajes: centésimas de punto (100% = 10000, 33,33% = 3333)
 * - partes:      milésimas de parte (1 parte = 1000, una pareja = 2000, media = 500)
 */
export interface SplitEntry {
  participantId: ParticipantId;
  value?: number;
}

export interface Expense {
  id: string;
  currency: Currency;
  amountCents: Cents;
  payers: Payer[];
  splitType: SplitType;
  splits: SplitEntry[];
  category?: Category | null;
}

/** "Juan le pagó a Ana $X". */
export interface Settlement {
  id: string;
  currency: Currency;
  fromId: ParticipantId;
  toId: ParticipantId;
  amountCents: Cents;
}

export interface Transfer {
  currency: Currency;
  fromId: ParticipantId;
  toId: ParticipantId;
  amountCents: Cents;
}

export const PERCENT_TOTAL = 10000; // 100,00 %
export const ONE_SHARE = 1000; // 1 parte

/** Error de validación con mensaje listo para mostrar al usuario. */
export class CalcError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'CalcError';
  }
}
