'use client';

import type React from 'react';
import { installmentTag } from '@/lib/groups/installments-view';
import { PersonAvatar } from '@/components/PersonAvatar';
import { CATEGORY_LABEL, Chip } from '@/components/ui';
import type { CurrencySummary } from '@/lib/calc/balances';
import { formatDate, todayInBuenosAires } from '@/lib/calc/dates';
import { formatMoney } from '@/lib/calc/money';
import type { Currency } from '@/lib/calc/types';
import type { ExpenseRow } from '@/lib/groups/api';
import type { GroupCtx } from './types';

function dayLabel(iso: string) {
  const today = todayInBuenosAires();
  const y = new Date(Date.now() - 86_400_000);
  const yesterday = todayInBuenosAires(y);
  if (iso === today) return 'Hoy';
  if (iso === yesterday) return 'Ayer';
  return formatDate(iso);
}

export function ExpensesTab({ ctx, expenses, hasMore, onMore, onOpen, onNew, summaries, filter, onFilter }: {
  ctx: GroupCtx; expenses: ExpenseRow[]; hasMore: boolean; onMore: () => void; onOpen: (id: string) => void; onNew: () => void;
  summaries: CurrencySummary[]; filter: Currency | null; onFilter: (c: Currency | null) => void;
}) {
  const spent = summaries.filter((s) => s.totalSpentCents > 0);
  // Total gastado por moneda y, si hay de las dos, filtro para ver solo pesos o solo dólares.
  const header = spent.length > 0 && (
    <div className="mb-4 space-y-3">
      <p className="text-sm text-stone-600">
        Gastaron {spent.map((s) => <strong key={s.currency} className="font-semibold text-stone-800">{formatMoney(s.totalSpentCents, s.currency)}</strong>)
          .reduce<React.ReactNode[]>((acc, el, i) => (i === 0 ? [el] : [...acc, ' y ', el]), [])} en total
      </p>
      {spent.length > 1 && (
        <div className="flex gap-2">
          <Chip active={filter === null} onClick={() => onFilter(null)}>Todos</Chip>
          <Chip active={filter === 'ARS'} onClick={() => onFilter('ARS')}>$ Pesos</Chip>
          <Chip active={filter === 'USD'} onClick={() => onFilter('USD')}>US$ Dólares</Chip>
        </div>
      )}
    </div>
  );

  if (expenses.length === 0 && filter) {
    return (
      <div>
        {header}
        <p className="mt-8 text-center text-stone-500">No hay gastos en {filter === 'USD' ? 'dólares' : 'pesos'}.</p>
      </div>
    );
  }
  if (expenses.length === 0) {
    return (
      <div className="mt-12 text-center">
        <p className="text-4xl">🧾</p>
        <p className="mt-3 text-lg font-medium">Todavía no hay gastos</p>
        {ctx.canEdit && (
          <button onClick={onNew} className="mt-6 w-full rounded-xl bg-marca py-4 text-lg font-semibold text-white">
            Cargar el primer gasto
          </button>
        )}
      </div>
    );
  }

  const today = todayInBuenosAires();
  const byDay = new Map<string, ExpenseRow[]>();
  for (const e of expenses) byDay.set(e.spent_on, [...(byDay.get(e.spent_on) ?? []), e]);

  return (
    <div className="space-y-5">
      {header}
      {[...byDay.entries()].map(([day, list]) => (
        <section key={day}>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">{dayLabel(day)}</h3>
          <ul className="divide-y divide-stone-100 overflow-hidden rounded-2xl bg-white shadow-sm">
            {list.map((e) => {
              const payers = e.expense_payers;
              const first = ctx.personOf(payers[0]?.participant_id ?? '');
              return (
                <li key={e.id}>
                  <button onClick={() => onOpen(e.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-stone-50">
                    {first && <PersonAvatar name={first.name} color={first.color} size={36} />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{e.description}</span>
                      <span className="block truncate text-sm text-stone-500">
                        {payers.length > 1 ? `Pagaron ${payers.length}` : `Pagó ${ctx.nameOf(payers[0]?.participant_id ?? '')}`}
                        {e.category ? ` · ${CATEGORY_LABEL[e.category]?.split(' ')[1] ?? ''}` : ''}
                      </span>
                      {e.installments && e.first_installment_on && (
                        <span className="mt-0.5 inline-block rounded-full bg-marca-claro/30 px-2 py-0.5 text-xs font-medium text-marca-oscuro">
                          {installmentTag({ count: e.installments, firstDueOn: e.first_installment_on }, today)}
                        </span>
                      )}
                    </span>
                    <span className="font-semibold tabular-nums">{formatMoney(e.amount_cents, e.currency)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {hasMore && (
        <button onClick={onMore} className="w-full rounded-xl border border-stone-300 bg-white py-3 font-medium">Ver más gastos</button>
      )}
    </div>
  );
}
