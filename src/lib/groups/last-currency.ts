import type { Currency } from '../calc/types';

/**
 * Recuerda en este celular la última moneda que usaste en cada grupo, para que
 * si estás cargando varios gastos en dólares no tengas que cambiarla cada vez.
 * Solo se guarda "ARS" o "USD" (nada personal) y si el navegador no deja, se ignora.
 */
const key = (groupId: string) => `garpa:moneda:${groupId}`;

export function rememberCurrency(groupId: string, currency: Currency, storage: Pick<Storage, 'setItem'> | undefined = safeStorage()) {
  try {
    storage?.setItem(key(groupId), currency);
  } catch {
    // modo privado o almacenamiento lleno: no pasa nada
  }
}

export function preferredCurrency(groupId: string, groupDefault: Currency, storage: Pick<Storage, 'getItem'> | undefined = safeStorage()): Currency {
  try {
    const v = storage?.getItem(key(groupId));
    return v === 'ARS' || v === 'USD' ? v : groupDefault;
  } catch {
    return groupDefault;
  }
}

function safeStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}
