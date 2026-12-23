import { z } from 'zod';
import { CATEGORIES, CURRENCIES } from './calc/types';

/**
 * Validación de entradas (cliente y servidor). La base vuelve a validar
 * permisos y sumas, así que esto es la primera barrera, no la única.
 */

const uuid = z.uuid();
const cents = z.number().int().positive().max(100_000_000_000_000);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const name = z.string().trim().min(1, 'Poné un nombre').max(40, 'Máximo 40 letras');

export const createGroupSchema = z.object({
  name: z.string().trim().min(1, 'Poné un nombre al grupo').max(60),
  type: z.enum(['viaje', 'salida', 'casa', 'proyecto', 'otro']),
  emoji: z.string().max(16).default(''),
  defaultCurrency: z.enum(CURRENCIES).default('ARS'),
  participants: z.array(name).max(100),
  myName: name.optional(),
  startDate: isoDate.optional(),
  endDate: isoDate.optional(),
});

export const expensePayloadSchema = z.object({
  id: uuid,
  group_id: uuid,
  description: z.string().trim().min(1, 'Poné una descripción').max(80),
  category: z.enum(CATEGORIES).nullable(),
  spent_on: isoDate,
  currency: z.enum(CURRENCIES),
  amount_cents: cents,
  split_type: z.enum(['iguales', 'montos', 'porcentajes', 'partes']),
  notes: z.string().max(500).nullable().optional(),
  payers: z.array(z.object({ participant_id: uuid, amount_cents: cents })).min(1).max(100),
  splits: z
    .array(z.object({ participant_id: uuid, input_value: z.number().int().nonnegative(), owed_cents: z.number().int().nonnegative() }))
    .min(1)
    .max(100),
  installments: z.number().int().min(2).max(24).nullable().optional(),
  first_installment_on: isoDate.nullable().optional(),
});

/** Fotos de tickets: tipo y tamaño permitidos. */
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
export const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'] as const;
export const receiptSchema = z.object({
  type: z.enum(RECEIPT_TYPES, { message: 'La foto tiene que ser JPG, PNG, WebP o HEIC.' }),
  size: z.number().max(RECEIPT_MAX_BYTES, 'La foto no puede pesar más de 5 MB.'),
});
