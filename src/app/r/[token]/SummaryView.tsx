'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PersonAvatar } from '@/components/PersonAvatar';
import { formatDate } from '@/lib/calc/dates';
import { formatMoney } from '@/lib/calc/money';
import { loadPublicSummary, type PublicSummary } from '@/lib/groups/api';
import { buildReport } from '@/lib/groups/report';
import { isValidTokenShape } from '@/lib/share';

/** Resumen final de solo lectura, para quien recibe el link (no hace falta entrar al grupo). */
export function SummaryView({ token }: { token: string }) {
  const [data, setData] = useState<PublicSummary | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isValidTokenShape(token)) return setData(null);
    loadPublicSummary(token).then(setData).catch((e: Error) => setError(e.message));
  }, [token]);

  if (error) return <p className="mt-16 rounded-xl bg-en-contra-fondo p-4 text-center text-en-contra">{error}</p>;
  if (data === undefined) return <p className="mt-16 text-center text-stone-500">Cargando…</p>;
  if (data === null) {
    return (
      <div className="mt-16 space-y-4 text-center">
        <p className="text-lg font-medium">Este link no existe o ya no está activo.</p>
        <Link href="/" className="text-marca underline">Ir a Garpa Amigo</Link>
      </div>
    );
  }

  const g = data.group;
  const report = buildReport({
    group: { name: g.name, start_date: g.start_date, end_date: g.end_date, status: g.status },
    people: data.participants,
    expenses: [],
    balances: data.balances,
    totals: data.totals,
    finalTransfers: g.status === 'finalizado' ? data.transfers : undefined,
  });
  const person = (id: string) => data.participants.find((p) => p.id === id);

  return (
    <div className="space-y-6 pb-10 pt-6">
      <header>
        <p className="text-4xl">{g.emoji}</p>
        <h1 className="mt-1 break-words text-2xl font-semibold text-marca-oscuro">{g.name}</h1>
        <p className="text-sm text-stone-500">
          {[report.dates, g.status === 'finalizado' && g.finalized_at ? `Finalizado el ${formatDate(g.finalized_at.slice(0, 10))}` : null]
            .filter(Boolean).join(' · ')}
        </p>
      </header>

      {g.status !== 'finalizado' && (
        <p className="rounded-xl bg-sol/20 p-3 text-sm">El grupo se reabrió para sumar gastos. Estos números todavía pueden cambiar.</p>
      )}

      {report.transferCount > 0 && g.status === 'finalizado' && (
        <p className="text-sm text-stone-600">
          {report.paidCount === report.transferCount ? '¡Grupo saldado! Ya se pagó todo. 🎉' : `${report.paidCount} de ${report.transferCount} transferencias pagadas`}
        </p>
      )}

      {report.currencies.map((c) => (
        <section key={c.currency} className="space-y-4">
          {report.currencies.length > 1 && <h2 className="text-lg font-semibold text-marca-oscuro">{c.currency === 'ARS' ? 'En pesos' : 'En dólares'}</h2>}
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h3 className="font-semibold">Quién le paga a quién</h3>
            {c.transfers.length === 0 && <p className="mt-2 text-a-favor">Están todos al día. 🎉</p>}
            <ul className="mt-3 space-y-3">
              {c.transfers.map((t, i) => {
                const from = person(t.from);
                const done = t.status === 'pagada';
                return (
                  <li key={i} className="rounded-xl border border-stone-100 p-3">
                    <div className="flex items-center gap-2">
                      {from && <PersonAvatar name={from.name} color={from.color} size={28} />}
                      <span className="min-w-0 break-words text-sm"><b>{t.fromName}</b> le paga a <b>{t.toName}</b></span>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className={`text-xl font-semibold tabular-nums ${done ? 'text-stone-500 line-through' : ''}`}>{formatMoney(t.amount_cents, c.currency)}</span>
                      {t.status && <span className={`text-sm font-medium ${done ? 'text-a-favor' : 'text-stone-500'}`}>{done ? '✓ Pagada' : 'Pendiente'}</span>}
                    </div>
                    {t.toAlias && !done && <p className="mt-2 break-words rounded-lg bg-stone-100 px-3 py-2 text-sm">Alias/CBU de {t.toName}: <b>{t.toAlias}</b></p>}
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex items-baseline justify-between">
              <h3 className="font-semibold">Cada uno</h3>
              <span className="text-sm text-stone-500">Total: {formatMoney(c.totalCents, c.currency)}</span>
            </div>
            <ul className="mt-3 divide-y divide-stone-100">
              {c.people.map((p) => {
                const who = person(p.id);
                return (
                  <li key={p.id} className="flex items-center gap-3 py-2.5">
                    {who && <PersonAvatar name={who.name} color={who.color} size={32} />}
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-medium">{p.name}</span>
                      <span className="block text-xs text-stone-500">Puso {formatMoney(p.paid, c.currency)} · Le tocaba {formatMoney(p.owed, c.currency)}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {c.categories.length > 0 && (
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <h3 className="font-semibold">Por categoría</h3>
              <ul className="mt-2 space-y-1.5 text-sm">
                {c.categories.map((k) => (
                  <li key={k.name} className="flex justify-between"><span>{k.name}</span><span className="tabular-nums">{formatMoney(k.cents, c.currency)}</span></li>
                ))}
              </ul>
            </div>
          )}
        </section>
      ))}

      <div className="rounded-2xl bg-marca-claro/20 p-4 text-center">
        <p className="font-medium">¿Se van de viaje o salen con amigos?</p>
        <Link href="/grupos/nuevo" className="mt-3 inline-block rounded-xl bg-marca px-5 py-3 font-semibold text-white">Creá tu grupo gratis</Link>
      </div>
    </div>
  );
}
