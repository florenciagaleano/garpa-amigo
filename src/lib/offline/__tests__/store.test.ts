import { describe, expect, it } from 'vitest';
import type { ExpensePayload } from '../../groups/expense-form';
import { flushQueue, loadSnapshot, pendingFor, queueExpense, queuedExpenses, saveSnapshot, type KV } from '../store';

function memory(): KV {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

const p = (id: string, group = 'g1') => ({ id, group_id: group, description: id, amount_cents: 100 }) as unknown as ExpensePayload;

describe('modo sin conexión', () => {
  it('guarda y recupera lo último que se vio', () => {
    const kv = memory();
    expect(loadSnapshot('g1', kv)).toBeNull();
    saveSnapshot('g1', { name: 'Bariloche' }, kv);
    expect(loadSnapshot<{ name: string }>('g1', kv)!.data.name).toBe('Bariloche');
  });

  it('editar un gasto que todavía no se subió lo reemplaza en la cola', () => {
    const kv = memory();
    queueExpense(p('a'), kv);
    queueExpense(p('b', 'g2'), kv);
    queueExpense({ ...p('a'), description: 'editado' } as ExpensePayload, kv);
    expect(queuedExpenses(kv)).toHaveLength(2);
    expect(pendingFor('g1', kv)[0]!.payload.description).toBe('editado');
  });

  it('sube en orden y, si se corta la señal, deja el resto', async () => {
    const kv = memory();
    ['a', 'b', 'c'].forEach((id) => queueExpense(p(id), kv));
    const sent: string[] = [];
    const r = await flushQueue(async (x) => {
      if (x.id === 'b') throw new Error('No hay conexión. Probá de nuevo cuando tengas señal.');
      sent.push(x.id);
    }, kv);
    expect(sent).toEqual(['a']);
    expect(r.offline).toBe(true);
    expect(queuedExpenses(kv).map((q) => q.payload.id)).toEqual(['b', 'c']);
  });

  it('si el servidor rechaza uno, lo marca con el motivo y sigue con los demás', async () => {
    const kv = memory();
    ['a', 'b'].forEach((id) => queueExpense(p(id), kv));
    const r = await flushQueue(async (x) => {
      if (x.id === 'a') throw new Error('Este grupo está finalizado.');
    }, kv);
    expect(r.sent.map((x) => x.id)).toEqual(['b']);
    expect(queuedExpenses(kv)).toEqual([expect.objectContaining({ error: 'Este grupo está finalizado.' })]);
    // Los rechazados no se reintentan solos.
    const again = await flushQueue(async () => { throw new Error('no debería llamarse'); }, kv);
    expect(again.sent).toHaveLength(0);
  });
});
