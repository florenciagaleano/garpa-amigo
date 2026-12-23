'use client';

import { useEffect, useState } from 'react';
import { installmentTag, installmentsText } from '@/lib/groups/installments-view';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Button, CATEGORY_LABEL, ErrorBox, Sheet } from '@/components/ui';
import { TIME_ZONE, formatDate, todayInBuenosAires } from '@/lib/calc/dates';
import { formatMoney } from '@/lib/calc/money';
import type { Currency } from '@/lib/calc/types';
import { loadExpenseDetail, setExpenseDeleted, type HistoryRow } from '@/lib/groups/api';
import { payersSignature, splitsSignature } from '@/lib/groups/expense-form';
import type { GroupCtx } from './types';

const SPLIT_TEXT = { iguales: 'en partes iguales', montos: 'por montos', porcentajes: 'por porcentajes', partes: 'por partes' } as const;

function when(ts: string) {
  return new Intl.DateTimeFormat('es-AR', { timeZone: TIME_ZONE, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(ts));
}

/** Resume qué cambió en una edición: "monto: $ 1.000 → $ 1.500". */
export function describeChanges(h: HistoryRow): string[] {
  if (!h.before || !h.after) return [];
  const b = h.before, a = h.after;
  const out: string[] = [];
  if (b.description !== a.description) out.push(`descripción: "${b.description}" → "${a.description}"`);
  if (b.amount_cents !== a.amount_cents || b.currency !== a.currency) {
    out.push(`monto: ${formatMoney(Number(b.amount_cents), b.currency as Currency)} → ${formatMoney(Number(a.amount_cents), a.currency as Currency)}`);
  }
  if (b.spent_on !== a.spent_on) out.push(`fecha: ${formatDate(String(b.spent_on))} → ${formatDate(String(a.spent_on))}`);
  // Cuotas (en el historial viejo la clave no existe: cuenta como "sin cuotas").
  const cuotas = (x: Record<string, unknown>) => (x.installments ? `${x.installments} cuotas desde ${formatDate(String(x.first_installment_on))}` : 'sin cuotas');
  if (cuotas(b) !== cuotas(a)) out.push(`cuotas: ${cuotas(b)} → ${cuotas(a)}`);
  if (payersSignature(b.payers) !== payersSignature(a.payers)) out.push('quién pagó');
  if (splitsSignature(b.splits, b.split_type) !== splitsSignature(a.splits, a.split_type)) out.push('cómo se divide');
  return out;
}

export function ExpenseDetailSheet({ ctx, expenseId, onClose, onEdit }: {
  ctx: GroupCtx; expenseId: string; onClose: () => void; onEdit: () => void;
}) {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadExpenseDetail>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    loadExpenseDetail(expenseId).then(setData).catch((e: Error) => setError(e.message));
  }, [expenseId]);

  async function toggleDeleted(deleted: boolean) {
    try {
      await setExpenseDeleted(expenseId, deleted);
      await ctx.reload();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const e = data?.expense;
  return (
    <Sheet open onClose={onClose} title={e?.description ?? 'Gasto'}>
      {!e && <p className="text-stone-500">{error ?? 'Cargando…'}</p>}
      {e && (
        <div className="space-y-5">
          <div>
            <p className="text-3xl font-semibold tabular-nums">{formatMoney(e.amount_cents, e.currency)}</p>
            <p className="text-sm text-stone-500">
              {formatDate(e.spent_on)}{e.category ? ` · ${CATEGORY_LABEL[e.category]}` : ''}{e.deleted_at ? ' · BORRADO' : ''}
            </p>
            {e.installments && e.first_installment_on && (
              <p className="mt-1 text-sm text-stone-700">
                {installmentsText(e.installments, e.first_installment_on)} · {installmentTag({ count: e.installments, firstDueOn: e.first_installment_on }, todayInBuenosAires())}
              </p>
            )}
          </div>

          <section>
            <h3 className="mb-2 text-sm font-medium text-stone-600">Pagó</h3>
            <ul className="space-y-1.5">
              {e.expense_payers.map((p) => {
                const person = ctx.personOf(p.participant_id);
                return (
                  <li key={p.participant_id} className="flex items-center gap-2">
                    {person && <PersonAvatar name={person.name} color={person.color} size={28} />}
                    <span className="flex-1">{person?.name}</span>
                    <span className="tabular-nums">{formatMoney(p.amount_cents, e.currency)}</span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-medium text-stone-600">Se dividió {SPLIT_TEXT[e.split_type]}</h3>
            <ul className="space-y-1.5">
              {e.expense_splits.map((s) => {
                const person = ctx.personOf(s.participant_id);
                return (
                  <li key={s.participant_id} className="flex items-center gap-2">
                    {person && <PersonAvatar name={person.name} color={person.color} size={28} />}
                    <span className="flex-1">{person?.name}</span>
                    <span className="tabular-nums text-stone-600">{formatMoney(s.owed_cents, e.currency)}</span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-medium text-stone-600">Historial</h3>
            <ul className="space-y-2 text-sm">
              {data!.history.map((h) => {
                const who = h.actor_participant ? ctx.nameOf(h.actor_participant) : 'Alguien';
                const verb = { crear: 'lo cargó', editar: 'lo editó', borrar: 'lo borró', restaurar: 'lo restauró' }[h.action] ?? h.action;
                const changes = h.action === 'editar' ? describeChanges(h) : [];
                return (
                  <li key={h.id} className="rounded-lg bg-stone-100 px-3 py-2">
                    <span className="font-medium">{who}</span> {verb} <span className="text-stone-500">· {when(h.created_at)}</span>
                    {changes.length > 0 && <span className="block text-xs text-stone-600">Cambió {changes.join(', ')}</span>}
                  </li>
                );
              })}
            </ul>
          </section>

          <ErrorBox>{error}</ErrorBox>

          {ctx.canEdit && !e.deleted_at && (
            <div className="space-y-2">
              <Button onClick={onEdit} className="w-full">Editar</Button>
              {confirm
                ? <Button variant="danger" onClick={() => toggleDeleted(true)} className="w-full">Sí, borrar este gasto</Button>
                : <button onClick={() => setConfirm(true)} className="w-full py-2 text-sm text-stone-500">Borrar</button>}
            </div>
          )}
          {ctx.canEdit && e.deleted_at && <Button variant="secondary" onClick={() => toggleDeleted(false)} className="w-full">Restaurar gasto</Button>}
        </div>
      )}
    </Sheet>
  );
}
