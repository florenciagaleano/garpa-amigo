'use client';

import { useEffect, useMemo, useState } from 'react';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Button, CATEGORY_LABEL, Chip, ErrorBox, Sheet } from '@/components/ui';
import { track } from '@/lib/analytics';
import { todayInBuenosAires } from '@/lib/calc/dates';
import { formatMoney } from '@/lib/calc/money';
import { CATEGORIES, type SplitType } from '@/lib/calc/types';
import { loadExpenseDetail, saveExpense } from '@/lib/groups/api';
import {
  buildExpensePayload, defaultForm, formFromExpense, guessCategory, type ExpenseFormState,
} from '@/lib/groups/expense-form';
import { preferredCurrency, rememberCurrency } from '@/lib/groups/last-currency';
import { isOfflineError, queueExpense } from '@/lib/offline/store';
import { notifyServer } from '@/lib/push/client';
import type { GroupCtx } from './types';

const SPLIT_LABEL: Record<SplitType, string> = { iguales: 'Iguales', montos: 'Montos', porcentajes: '%', partes: 'Partes' };

/** Cargar o editar un gasto. Lo normal (monto + qué fue + Guardar) entra en segundos. */
export function ExpenseFormSheet({ ctx, expenseId, onClose }: { ctx: GroupCtx; expenseId: string | null; onClose: () => void }) {
  const ids = ctx.active.map((p) => p.id);
  const [form, setForm] = useState<ExpenseFormState | null>(() =>
    expenseId ? null : defaultForm({
      participantIds: ids, meId: ctx.me.participant_id, currency: preferredCurrency(ctx.group.id, ctx.group.default_currency), today: todayInBuenosAires(),
      defaultShares: Object.fromEntries(ctx.active.map((p) => [p.id, p.default_shares])),
    }),
  );
  const [categoryTouched, setCategoryTouched] = useState(Boolean(expenseId));
  const [advanced, setAdvanced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!expenseId) return;
    loadExpenseDetail(expenseId).then(({ expense }) => {
      if (!expense) return setError('No encontramos el gasto.');
      const f = formFromExpense({ ...expense, payers: expense.expense_payers, splits: expense.expense_splits },
        ctx.participants.map((p) => p.id));
      setForm(f);
      setAdvanced(f.splitType !== 'iguales' || f.payerMode === 'varios' || f.included.length !== ids.length);
    }).catch((e: Error) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expenseId]);

  const preview = useMemo(() => (form ? buildExpensePayload(form, { id: 'x', groupId: ctx.group.id }) : null), [form, ctx.group.id]);

  if (!form) {
    return <Sheet open onClose={onClose} title="Editar gasto"><p className="text-stone-500">{error ?? 'Cargando…'}</p></Sheet>;
  }

  const set = (patch: Partial<ExpenseFormState>) => setForm({ ...form, ...patch });
  // Personas a mostrar: las activas + las archivadas que ya estaban en este gasto.
  const people = ctx.participants.filter((p) => !p.archived_at || form.included.includes(p.id) || form.payerAmounts[p.id]);

  function toggleIncluded(id: string) {
    set({ included: form!.included.includes(id) ? form!.included.filter((x) => x !== id) : [...form!.included, id] });
  }

  async function save() {
    const id = expenseId ?? crypto.randomUUID();
    const r = buildExpensePayload(form!, { id, groupId: ctx.group.id });
    if (!r.ok) return setError(r.error);
    setSaving(true);
    try {
      try {
        if (!navigator.onLine) throw new Error('No hay conexión.');
        await saveExpense(r.payload);
        if (!expenseId) notifyServer('gasto_nuevo', id);
      } catch (e) {
        // Sin señal: queda guardado en el celular y se sube solo cuando vuelva internet.
        if (!isOfflineError(e)) throw e;
        queueExpense(r.payload);
      }
      rememberCurrency(ctx.group.id, r.payload.currency);
      track({ name: 'gasto_cargado', props: { division: r.payload.split_type, moneda: r.payload.currency, varios_pagaron: r.payload.payers.length > 1 } });
      await ctx.reload();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  const perPerson = preview?.ok && form.splitType === 'iguales' && preview.payload.splits.length > 0
    ? `${formatMoney(preview.payload.splits[0]!.owed_cents, form.currency)} cada uno`
    : null;

  return (
    <Sheet open onClose={onClose} title={expenseId ? 'Editar gasto' : 'Nuevo gasto'}>
      <div className="space-y-5">
        <div className="flex items-center gap-2">
          <button onClick={() => set({ currency: form.currency === 'ARS' ? 'USD' : 'ARS' })}
            className="rounded-xl border border-stone-300 bg-white px-3 py-3 text-lg font-semibold" aria-label="Cambiar moneda">
            {form.currency === 'ARS' ? '$' : 'US$'}
          </button>
          <input value={form.amountText} onChange={(e) => set({ amountText: e.target.value })} inputMode="decimal" autoFocus={!expenseId}
            placeholder="0" aria-label="Monto" className="min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-4 py-3 text-3xl font-semibold tabular-nums" />
        </div>

        <input value={form.description} maxLength={80} placeholder="¿Qué fue? (ej: Súper)" aria-label="Descripción"
          onChange={(e) => {
            const d = e.target.value;
            set({ description: d, ...(categoryTouched ? {} : { category: guessCategory(d) }) });
          }}
          className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-lg" />

        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {CATEGORIES.map((c) => (
            <Chip key={c} active={form.category === c} onClick={() => { setCategoryTouched(true); set({ category: form.category === c ? null : c }); }}>
              {CATEGORY_LABEL[c]}
            </Chip>
          ))}
        </div>

        {/* Quién pagó */}
        <div>
          <p className="mb-2 text-sm font-medium text-stone-600">Pagó</p>
          <div className="flex flex-wrap gap-2">
            {people.filter((p) => !p.archived_at).map((p) => (
              <Chip key={p.id} active={form.payerMode === 'uno' && form.payerId === p.id} onClick={() => set({ payerMode: 'uno', payerId: p.id })}>
                {p.name}{p.id === ctx.me.participant_id ? ' (vos)' : ''}
              </Chip>
            ))}
            <Chip active={form.payerMode === 'varios'} onClick={() => set({ payerMode: 'varios' })}>Varios</Chip>
          </div>
          {form.payerMode === 'varios' && (
            <ul className="mt-3 space-y-2">
              {people.map((p) => (
                <li key={p.id} className="flex items-center gap-2">
                  <PersonAvatar name={p.name} color={p.color} size={28} />
                  <span className="min-w-0 flex-1 break-words text-sm">{p.name}</span>
                  <input value={form.payerAmounts[p.id] ?? ''} inputMode="decimal" placeholder="0" aria-label={`Lo que pagó ${p.name}`}
                    onChange={(e) => set({ payerAmounts: { ...form.payerAmounts, [p.id]: e.target.value } })}
                    className="w-32 min-w-0 rounded-lg border border-stone-300 bg-white px-3 py-2 text-right tabular-nums" />
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Entre quiénes */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium text-stone-600">
              Entre {form.included.length === ctx.active.length && form.splitType === 'iguales' ? 'todos, en partes iguales' : 'quiénes'}
            </p>
            <button onClick={() => setAdvanced(!advanced)} className="py-2 text-sm font-medium text-marca">{advanced ? 'Listo' : 'Cambiar'}</button>
          </div>
          {advanced && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {(Object.keys(SPLIT_LABEL) as SplitType[]).map((t) => (
                  <Chip key={t} active={form.splitType === t} onClick={() => set({ splitType: t })}>{SPLIT_LABEL[t]}</Chip>
                ))}
              </div>
              <ul className="space-y-2">
                {people.map((p) => {
                  const on = form.included.includes(p.id);
                  const owed = preview?.ok ? preview.payload.splits.find((s) => s.participant_id === p.id)?.owed_cents : undefined;
                  return (
                    <li key={p.id} className="flex items-center gap-2">
                      <button onClick={() => toggleIncluded(p.id)} aria-pressed={on}
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${on ? 'border-marca bg-marca text-white' : 'border-stone-300 bg-white'}`}>
                        {on ? '✓' : ''}
                      </button>
                      <PersonAvatar name={p.name} color={p.color} size={28} />
                      <span className={`min-w-0 flex-1 break-words text-sm ${on ? '' : 'text-stone-400'}`}>{p.name}</span>
                      {on && form.splitType !== 'iguales' && (
                        <input value={form.splitValues[p.id] ?? ''} inputMode="decimal" aria-label={`Valor para ${p.name}`}
                          placeholder={form.splitType === 'porcentajes' ? '%' : form.splitType === 'partes' ? '1' : '0'}
                          onChange={(e) => set({ splitValues: { ...form.splitValues, [p.id]: e.target.value } })}
                          className="w-24 min-w-0 rounded-lg border border-stone-300 bg-white px-3 py-2 text-right tabular-nums" />
                      )}
                      {on && owed !== undefined && (
                        <span className="w-24 text-right text-sm tabular-nums text-stone-500">{formatMoney(owed, form.currency)}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {perPerson && <p className="mt-1 text-sm text-stone-500">{perPerson}</p>}
        </div>

        <label className="flex items-center justify-between">
          <span className="text-sm font-medium text-stone-600">Fecha</span>
          <input type="date" value={form.spentOn} onChange={(e) => set({ spentOn: e.target.value })}
            className="rounded-lg border border-stone-300 bg-white px-3 py-2" />
        </label>

        <ErrorBox>{error}</ErrorBox>
        <Button onClick={save} disabled={saving} className="w-full py-4 text-lg">{saving ? 'Guardando…' : 'Guardar'}</Button>
      </div>
    </Sheet>
  );
}
