import { describe, expect, it } from 'vitest';
import { scrubUrl } from '../analytics';
import { inviteUrl, isValidTokenShape } from '../share';
import { expensePayloadSchema, receiptSchema } from '../schemas';

const token = 'a'.repeat(64);

describe('analítica sin datos sensibles', () => {
  it('saca los tokens de las URLs antes de mandarlas a PostHog', () => {
    expect(scrubUrl(`https://garpa.app/u/${token}`)).toBe('https://garpa.app/u/:token');
    expect(scrubUrl(`https://garpa.app/r/${token}?x=1`)).toBe('https://garpa.app/r/:token?x=1');
    expect(scrubUrl('https://garpa.app/auth?code=secreto&a=1')).toBe('https://garpa.app/auth?code=:x&a=1');
    expect(scrubUrl('https://garpa.app/g/123')).toBe('https://garpa.app/g/123');
  });
});

describe('links', () => {
  it('solo acepta tokens con la forma correcta', () => {
    expect(isValidTokenShape(token)).toBe(true);
    expect(isValidTokenShape('123')).toBe(false);
    expect(isValidTokenShape(`${token}'; drop table`)).toBe(false);
  });
  it('arma la URL de invitación', () => {
    expect(inviteUrl('https://garpa.app/', token)).toBe(`https://garpa.app/u/${token}`);
  });
});

describe('validación de entradas', () => {
  it('rechaza montos con decimales o negativos', () => {
    const base = {
      id: crypto.randomUUID(), group_id: crypto.randomUUID(), description: 'Pizza', category: null,
      spent_on: '2026-12-07', currency: 'ARS', amount_cents: 1000, split_type: 'iguales',
      payers: [{ participant_id: crypto.randomUUID(), amount_cents: 1000 }],
      splits: [{ participant_id: crypto.randomUUID(), input_value: 1, owed_cents: 1000 }],
    };
    expect(expensePayloadSchema.safeParse(base).success).toBe(true);
    expect(expensePayloadSchema.safeParse({ ...base, amount_cents: 10.5 }).success).toBe(false);
    expect(expensePayloadSchema.safeParse({ ...base, amount_cents: -1 }).success).toBe(false);
    expect(expensePayloadSchema.safeParse({ ...base, currency: 'EUR' }).success).toBe(false);
  });
  it('fotos: solo imágenes de hasta 5 MB', () => {
    expect(receiptSchema.safeParse({ type: 'image/jpeg', size: 1_000_000 }).success).toBe(true);
    expect(receiptSchema.safeParse({ type: 'application/pdf', size: 1000 }).success).toBe(false);
    expect(receiptSchema.safeParse({ type: 'image/png', size: 6 * 1024 * 1024 }).success).toBe(false);
  });
});
