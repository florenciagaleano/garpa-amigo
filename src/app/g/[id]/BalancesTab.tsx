'use client';

import { useMemo, useState } from 'react';
import { PersonAvatar } from '@/components/PersonAvatar';
import { CATEGORY_LABEL } from '@/components/ui';
import type { CurrencySummary } from '@/lib/calc/balances';
import { formatDate } from '@/lib/calc/dates';
import { formatMoney } from '@/lib/calc/money';
import { minimizeTransfers } from '@/lib/calc/settle';
import { deleteSettlement, type FinalTransfer, type SettlementRow } from '@/lib/groups/api';
import type { ExportSource } from '@/lib/groups/export';
import { FinalTransfersCard, GroupActions } from './FinalPanel';
import type { SettlementDraft } from './SettlementSheet';
import { todayInBuenosAires } from '@/lib/calc/dates';
import { dueByPerson, monthLabel, type InstallmentExpenseRow } from '@/lib/groups/installments-view';
import type { GroupCtx } from './types';

export function BalancesTab({ ctx, summaries, settlements, onPay, finalTransfers, installmentExpenses, source, summaryToken, onFinalize }: {
  ctx: GroupCtx; summaries: CurrencySummary[]; settlements: SettlementRow[]; onPay: (d?: SettlementDraft) => void;
  finalTransfers: FinalTransfer[]; installmentExpenses: InstallmentExpenseRow[]; source: ExportSource; summaryToken: string | null; onFinalize: () => void;
}) {
  const finalized = ctx.group.status === 'finalizado';
  // Cuotas: el saldo es el total (como siempre); esto solo separa lo vencido de lo que falta.
  // Con el grupo cerrado no se muestra: al cerrar, cada uno paga su parte completa.
  const due = useMemo(
    () => (finalized ? new Map() : dueByPerson(summaries, installmentExpenses, todayInBuenosAires())),
    [finalized, summaries, installmentExpenses],
  );
  const [copied, setCopied] = useState<string | null>(null);

  async function copy(text: string, key: string) {
    await navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  }

  if (summaries.length === 0) {
    return <p className="mt-12 text-center text-stone-500">Cuando carguen gastos, acá vas a ver quién le debe a quién.</p>;
  }

  return (
    <div className="space-y-8">
      {finalized && <FinalTransfersCard ctx={ctx} transfers={finalTransfers} />}
      {summaries.map((s) => {
        const transfers = minimizeTransfers(s.people, s.currency);
        return (
          <section key={s.currency} className="space-y-4">
            {summaries.length > 1 && (
              <h2 className="text-lg font-semibold text-marca-oscuro">{s.currency === 'ARS' ? 'En pesos' : 'En dólares'}</h2>
            )}

            {!finalized && <div className="rounded-2xl bg-white p-4 shadow-sm">
              <h3 className="font-semibold">Quién le paga a quién</h3>
              {transfers.length === 0 && <p className="mt-2 text-a-favor">¡Están todos al día! 🎉</p>}
              {transfers.length > 0 && due.has(s.currency) && (
                <p className="mt-1 text-xs text-stone-500">Incluye cuotas que todavía no vencieron. Abajo ves cuánto se debe hoy.</p>
              )}
              <ul className="mt-3 space-y-3">
                {transfers.map((t, i) => {
                  const to = ctx.personOf(t.toId);
                  const from = ctx.personOf(t.fromId);
                  const alias = ctx.contacts.find((c) => c.participant_id === t.toId)?.alias_cbu;
                  const key = `${s.currency}-${i}`;
                  return (
                    <li key={key} className="rounded-xl border border-stone-100 p-3">
                      <div className="flex items-center gap-2">
                        {from && <PersonAvatar name={from.name} color={from.color} size={28} />}
                        <span className="text-sm"><b>{from?.name}</b> le paga a <b>{to?.name}</b></span>
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-xl font-semibold tabular-nums">{formatMoney(t.amountCents, s.currency)}</span>
                        {ctx.canEdit && (
                          <button onClick={() => onPay({ from: t.fromId, to: t.toId, currency: s.currency, amountCents: t.amountCents })}
                            className="text-sm font-medium text-marca">Registrar pago</button>
                        )}
                      </div>
                      {alias && (
                        <button onClick={() => copy(alias, key)}
                          className="mt-2 flex w-full items-center justify-between rounded-lg bg-stone-100 px-3 py-2 text-left text-sm">
                          <span className="truncate">Alias/CBU de {to?.name}: <b>{alias}</b></span>
                          <span className="ml-2 shrink-0 font-medium text-marca">{copied === key ? '¡Copiado!' : 'Copiar'}</span>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>}

            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="flex items-baseline justify-between">
                <h3 className="font-semibold">Cada uno</h3>
                <span className="text-sm text-stone-500">Total: {formatMoney(s.totalSpentCents, s.currency)}</span>
              </div>
              <ul className="mt-3 divide-y divide-stone-100">
                {s.people.filter((p) => p.paidCents || p.owedCents || p.sentCents || p.receivedCents).map((p) => {
                  const person = ctx.personOf(p.participantId);
                  const d = due.get(s.currency)?.get(p.participantId);
                  return (
                    <li key={p.participantId} className="flex items-center gap-3 py-2.5">
                      {person && <PersonAvatar name={person.name} color={person.color} size={32} />}
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{person?.name}</span>
                        <span className="block text-xs text-stone-500">
                          Puso {formatMoney(p.paidCents, s.currency)} · Le tocaba {formatMoney(p.owedCents, s.currency)}
                        </span>
                        {d && (
                          <span className="mt-0.5 block text-xs text-stone-600">
                            {d.todayCents === 0 ? 'Hoy: al día' : `${d.todayCents < 0 ? 'Hoy debe' : 'Hoy le deben'} ${formatMoney(Math.abs(d.todayCents), s.currency)}`}
                            {' · '}Falta vencer {formatMoney(Math.abs(d.laterCents), s.currency)}{d.untilOn ? ` (hasta ${monthLabel(d.untilOn)})` : ''}
                          </span>
                        )}
                      </span>
                      <span className={`text-right text-sm font-semibold tabular-nums ${p.balanceCents > 0 ? 'text-a-favor' : p.balanceCents < 0 ? 'text-en-contra' : 'text-stone-500'}`}>
                        {p.balanceCents === 0 ? 'Al día' : `${p.balanceCents > 0 ? '+' : '−'}${formatMoney(Math.abs(p.balanceCents), s.currency)}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <h3 className="font-semibold">Por categoría</h3>
              <ul className="mt-2 space-y-1.5 text-sm">
                {Object.entries(s.byCategory).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0)).map(([cat, v]) => (
                  <li key={cat} className="flex justify-between">
                    <span>{CATEGORY_LABEL[cat] ?? cat}</span>
                    <span className="tabular-nums">{formatMoney(v ?? 0, s.currency)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        );
      })}

      {ctx.canEdit && (
        <button onClick={() => onPay()} className="w-full rounded-xl border border-stone-300 bg-white py-3 font-medium">
          Registrar un pago entre personas
        </button>
      )}

      <GroupActions ctx={ctx} source={source} summaryToken={summaryToken}
        hasExpenses={summaries.some((s) => s.totalSpentCents > 0)} onFinalize={onFinalize} />

      {settlements.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">Pagos registrados</h3>
          <ul className="divide-y divide-stone-100 rounded-2xl bg-white shadow-sm">
            {settlements.map((st) => (
              <li key={st.id} className="flex items-center gap-2 px-4 py-3 text-sm">
                <span className="flex-1">
                  <b>{ctx.nameOf(st.from_participant)}</b> le pagó a <b>{ctx.nameOf(st.to_participant)}</b>
                  <span className="block text-xs text-stone-500">{formatDate(st.paid_on)}{st.note ? ` · ${st.note}` : ''}</span>
                </span>
                <span className="font-semibold tabular-nums">{formatMoney(st.amount_cents, st.currency)}</span>
                {ctx.canEdit && (
                  <button aria-label="Borrar pago" className="px-2 text-stone-400"
                    onClick={async () => { await deleteSettlement(st.id); await ctx.reload(); }}>×</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
