import type { ExpensePayload } from '../groups/expense-form';

/**
 * Modo sin conexión: guarda en el celular lo último que se vio de cada grupo y
 * una cola con los gastos cargados sin señal, que se suben solos al volver internet.
 * Cada gasto ya trae su id, así que reenviarlo no lo duplica.
 */
export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface QueuedExpense {
  payload: ExpensePayload;
  queuedAt: string;
  /** Si el servidor lo rechazó (no por falta de señal), por qué. */
  error?: string;
}

const QUEUE_KEY = 'ga:cola';
const snapKey = (groupId: string) => `ga:grupo:${groupId}`;
export const QUEUE_EVENT = 'ga:cola';

function storage(kv?: KV): KV | null {
  if (kv) return kv;
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null; // modo privado estricto: sin guardado local
  }
}

function read<T>(kv: KV | null, key: string): T | null {
  try {
    const raw = kv?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(kv: KV | null, key: string, value: unknown) {
  try {
    kv?.setItem(key, JSON.stringify(value));
  } catch {
    // Sin espacio: no es grave, solo no queda guardado.
  }
}

function changed() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(QUEUE_EVENT));
}

// ---------- Lo último que se vio ----------
export interface Snapshot<T> {
  savedAt: string;
  data: T;
}

export function saveSnapshot<T>(key: string, data: T, kv?: KV) {
  write(storage(kv), snapKey(key), { savedAt: new Date().toISOString(), data } satisfies Snapshot<T>);
}

export function loadSnapshot<T>(key: string, kv?: KV): Snapshot<T> | null {
  return read<Snapshot<T>>(storage(kv), snapKey(key));
}

// ---------- Cola de gastos ----------
export function queuedExpenses(kv?: KV): QueuedExpense[] {
  return read<QueuedExpense[]>(storage(kv), QUEUE_KEY) ?? [];
}

export function pendingFor(groupId: string, kv?: KV): QueuedExpense[] {
  return queuedExpenses(kv).filter((q) => q.payload.group_id === groupId);
}

/** Agrega (o reemplaza, si se editó antes de subirlo) un gasto a la cola. */
export function queueExpense(payload: ExpensePayload, kv?: KV) {
  const s = storage(kv);
  const list = queuedExpenses(kv).filter((q) => q.payload.id !== payload.id);
  list.push({ payload, queuedAt: new Date().toISOString() });
  write(s, QUEUE_KEY, list);
  changed();
}

export function discardQueued(id: string, kv?: KV) {
  write(storage(kv), QUEUE_KEY, queuedExpenses(kv).filter((q) => q.payload.id !== id));
  changed();
}

/** ¿El error es por falta de señal (y conviene reintentar) o un rechazo real? */
export function isOfflineError(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = e instanceof Error ? e.message : String(e);
  return /No hay conexión|fetch|network|Failed to|Load failed/i.test(msg);
}

/**
 * Sube los gastos de la cola en orden. Si se corta la señal, para y deja el
 * resto para después. Si el servidor rechaza uno, queda marcado con el motivo.
 */
export async function flushQueue(send: (p: ExpensePayload) => Promise<void>, kv?: KV): Promise<{ sent: ExpensePayload[]; offline: boolean }> {
  const s = storage(kv);
  const sent: ExpensePayload[] = [];
  let offline = false;
  for (const item of queuedExpenses(kv)) {
    if (item.error) continue;
    try {
      await send(item.payload);
      sent.push(item.payload);
      write(s, QUEUE_KEY, queuedExpenses(kv).filter((q) => q.payload.id !== item.payload.id));
    } catch (e) {
      if (isOfflineError(e)) {
        offline = true;
        break;
      }
      write(s, QUEUE_KEY, queuedExpenses(kv).map((q) =>
        q.payload.id === item.payload.id ? { ...q, error: (e as Error).message } : q));
    }
  }
  changed();
  return { sent, offline };
}
