'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NotificationsBanner } from '@/components/NotificationsBanner';
import { NotificationsSheet } from '@/components/NotificationsSheet';
import { PersonAvatar } from '@/components/PersonAvatar';
import { SharePanel } from '@/components/SharePanel';
import { Sheet } from '@/components/ui';
import { summariesFromRows, type CurrencySummary } from '@/lib/calc/balances';
import { formatMoney } from '@/lib/calc/money';
import type { Currency } from '@/lib/calc/types';
import {
  PAGE_SIZE, claimParticipant, loadExpenses, loadFinalTransfers, loadGroupBundle, loadSettlements, subscribeToGroup,
  type ExpenseRow, type FinalTransfer, type SettlementRow,
} from '@/lib/groups/api';
import {
  QUEUE_EVENT, discardQueued, isOfflineError, loadSnapshot, pendingFor, saveSnapshot, type QueuedExpense,
} from '@/lib/offline/store';
import { formatDateTime } from '@/lib/calc/dates';
import { BalancesTab } from './BalancesTab';
import { ExpenseDetailSheet } from './ExpenseDetailSheet';
import { ExpenseFormSheet } from './ExpenseFormSheet';
import { ExpensesTab } from './ExpensesTab';
import { FinalizeSheet } from './FinalizeSheet';
import { GroupSettingsSheet } from './GroupSettingsSheet';
import { PeopleTab } from './PeopleTab';
import { SettlementSheet, type SettlementDraft } from './SettlementSheet';
import type { GroupCtx } from './types';

type Tab = 'gastos' | 'saldos' | 'personas';

interface GroupSnapshot {
  b: Awaited<ReturnType<typeof loadGroupBundle>>;
  e: ExpenseRow[];
  s: SettlementRow[];
  f: FinalTransfer[];
}

export function GroupView({ groupId }: { groupId: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [bundle, setBundle] = useState<Awaited<ReturnType<typeof loadGroupBundle>> | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [settlements, setSettlements] = useState<SettlementRow[]>([]);
  const [finalTransfers, setFinalTransfers] = useState<FinalTransfer[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Sin señal: se muestra lo último guardado en el celular (desde cuándo).
  const [offlineSince, setOfflineSince] = useState<string | null>(null);
  const [pending, setPending] = useState<QueuedExpense[]>([]);
  const [tab, setTab] = useState<Tab>('gastos');
  const [sheet, setSheet] = useState<
    | { kind: 'share'; first?: boolean } | { kind: 'whoami' } | { kind: 'new' } | { kind: 'detail'; id: string }
    | { kind: 'edit'; id: string } | { kind: 'pago'; draft?: SettlementDraft } | { kind: 'ajustes' } | { kind: 'finalizar' } | { kind: 'avisos' } | null
  >(null);
  const pageRef = useRef(0);
  // Filtro de moneda de la lista de gastos (en un ref para no rearmar el tiempo real al cambiarlo).
  const [currencyFilter, setCurrencyFilter] = useState<Currency | null>(null);
  const filterRef = useRef<Currency | null>(null);

  const reload = useCallback(async () => {
    try {
      const [b, e, s, f] = await Promise.all([
        loadGroupBundle(groupId),
        loadExpenses(groupId, 0, filterRef.current ?? undefined),
        loadSettlements(groupId),
        loadFinalTransfers(groupId),
      ]);
      if (!b.group || !b.me) {
        setError('No encontramos este grupo o no tenés acceso. Pedile el link a quien lo creó.');
        return;
      }
      pageRef.current = 0;
      setBundle(b);
      setExpenses(e);
      setHasMore(e.length === PAGE_SIZE);
      setSettlements(s);
      setFinalTransfers(f);
      setError(null);
      setOfflineSince(null);
      saveSnapshot<GroupSnapshot>(groupId, { b, e, s, f });
    } catch (err) {
      const snap = isOfflineError(err) ? loadSnapshot<GroupSnapshot>(groupId) : null;
      if (!snap) return setError((err as Error).message);
      setBundle(snap.data.b);
      setExpenses(snap.data.e);
      setHasMore(false);
      setSettlements(snap.data.s);
      setFinalTransfers(snap.data.f);
      setError(null);
      setOfflineSince(snap.savedAt);
    }
  }, [groupId]);

  useEffect(() => {
    void reload();
    // Tiempo real: cuando otro carga o edita algo, se actualiza solo.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeToGroup(groupId, () => {
      clearTimeout(timer);
      timer = setTimeout(() => void reload(), 300);
    });
    // Gastos cargados sin señal: se muestran hasta que se suben; al subirse, se recarga.
    const onQueue = () => {
      setPending(pendingFor(groupId));
      if (navigator.onLine) void reload();
    };
    const onOnline = () => void reload();
    setPending(pendingFor(groupId));
    window.addEventListener(QUEUE_EVENT, onQueue);
    window.addEventListener('online', onOnline);
    return () => {
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener(QUEUE_EVENT, onQueue);
      window.removeEventListener('online', onOnline);
    };
  }, [groupId, reload]);

  // Primera vez: compartir (si recién se creó) o "¿Quién sos?" (si entró por link).
  useEffect(() => {
    if (!bundle) return;
    if (bundle.group?.status === 'finalizado') setTab('saldos');
    if (params.get('nuevo') === '1') setSheet({ kind: 'share', first: true });
    else if (!bundle.me?.participant_id) setSheet({ kind: 'whoami' });
    if (params.get('nuevo') || params.get('bienvenida')) router.replace(`/g/${groupId}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(bundle)]);

  async function loadMore() {
    const next = pageRef.current + 1;
    const more = await loadExpenses(groupId, next, filterRef.current ?? undefined);
    pageRef.current = next;
    setExpenses((prev) => [...prev, ...more]);
    setHasMore(more.length === PAGE_SIZE);
  }

  async function changeFilter(c: Currency | null) {
    filterRef.current = c;
    setCurrencyFilter(c);
    pageRef.current = 0;
    const list = await loadExpenses(groupId, 0, c ?? undefined);
    setExpenses(list);
    setHasMore(list.length === PAGE_SIZE);
  }

  const summaries: CurrencySummary[] = useMemo(() => {
    if (!bundle) return [];
    const active = bundle.participants.filter((p) => !p.archived_at).map((p) => p.id);
    return summariesFromRows(active, bundle.balanceRows, bundle.totalRows);
  }, [bundle]);

  if (error) {
    return (
      <div className="mt-16 space-y-4 text-center">
        <p className="rounded-xl bg-en-contra-fondo p-4 text-en-contra">{error}</p>
        <Link href="/grupos" className="text-marca underline">Ir a mis grupos</Link>
      </div>
    );
  }
  if (!bundle || !bundle.group || !bundle.me) return <p className="mt-16 text-center text-stone-500">Cargando…</p>;

  const { group, me, participants, contacts, links } = bundle;
  const active = participants.filter((p) => !p.archived_at);
  const canEdit = (me.role === 'owner' || me.role === 'editor') && group.status === 'activo';
  const ctx: GroupCtx = {
    group, me, participants, active, contacts, canEdit,
    nameOf: (id) => participants.find((p) => p.id === id)?.name ?? '¿?',
    personOf: (id) => participants.find((p) => p.id === id),
    reload,
  };
  const myBalances = summaries
    .map((s) => ({ currency: s.currency, cents: s.people.find((p) => p.participantId === me.participant_id)?.balanceCents ?? 0 }))
    .filter((b) => b.cents !== 0);
  const editorLink = links.find((l) => l.kind === 'editor');
  const viewerLink = links.find((l) => l.kind === 'viewer');
  const myPerson = ctx.personOf(me.participant_id ?? '');

  return (
    <div className="pb-4">
      <header className="sticky top-0 z-10 -mx-4 [@media(max-height:30rem)]:static bg-fondo/95 px-4 pb-2 pt-5 backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link href="/grupos" aria-label="Volver a mis grupos" className="-mx-3 flex h-11 w-9 shrink-0 items-center justify-center text-2xl text-stone-500">‹</Link>
          <span className="mr-auto text-3xl">{group.emoji}</span>
          {/* El nombre va en su propio renglón: al lado de los botones, en un celu angosto quedaba una sola letra. */}
          <h1 className="order-last line-clamp-2 w-full break-words text-xl font-semibold text-marca-oscuro">{group.name}</h1>
          <button onClick={() => setSheet({ kind: 'avisos' })} aria-label="Avisos"
            className="flex h-9 w-9 items-center justify-center rounded-full text-lg text-stone-500 active:bg-stone-200">🔔</button>
          {me.role === 'owner' && group.status === 'activo' && (
            <button onClick={() => setSheet({ kind: 'ajustes' })} aria-label="Ajustes del grupo"
              className="flex h-9 w-9 items-center justify-center rounded-full text-xl text-stone-500 active:bg-stone-200">⚙︎</button>
          )}
          {editorLink && (
            <button onClick={() => setSheet({ kind: 'share' })} className="rounded-full border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium">
              Compartir
            </button>
          )}
        </div>

        <button onClick={() => setSheet({ kind: 'whoami' })} className="mt-2 flex min-h-9 w-full items-center gap-2 text-left">
          {myPerson ? <PersonAvatar name={myPerson.name} color={myPerson.color} size={28} /> : null}
          <span className="flex flex-wrap gap-2">
            {!me.participant_id && <span className="text-sm text-marca underline">Elegí quién sos para ver tu saldo</span>}
            {me.participant_id && myBalances.length === 0 && <span className="text-sm text-stone-600">Estás al día</span>}
            {myBalances.map((b) => (
              <span key={b.currency} className={`rounded-lg px-2 py-0.5 text-sm font-medium ${b.cents > 0 ? 'bg-a-favor-fondo text-a-favor' : 'bg-en-contra-fondo text-en-contra'}`}>
                {b.cents > 0 ? 'Te deben ' : 'Debés '}{formatMoney(Math.abs(b.cents), b.currency)}
              </span>
            ))}
          </span>
        </button>

        {offlineSince && (
          <p className="mt-2 rounded-lg bg-stone-200 px-3 py-1.5 text-sm text-stone-700">
            📵 Sin conexión. Estás viendo lo guardado el {formatDateTime(offlineSince)}. Podés cargar gastos igual.
          </p>
        )}
        {group.status === 'finalizado' && (
          <button onClick={() => setTab('saldos')} className="mt-2 w-full rounded-lg bg-sol/20 px-3 py-1.5 text-left text-sm text-stone-800">
            🏁 Grupo finalizado: ya no se cargan gastos. <span className="font-medium underline">Ver el resumen final</span>
          </button>
        )}

        <nav className="mt-3 grid grid-cols-3 rounded-xl bg-stone-200/70 p-1 text-sm font-medium">
          {(['gastos', 'saldos', 'personas'] as Tab[]).map((t) => (
            <button key={t} onClick={() => setTab(t)}
              className={`rounded-lg py-2 capitalize ${tab === t ? 'bg-white text-marca-oscuro shadow-sm' : 'text-stone-600'}`}>
              {t}
            </button>
          ))}
        </nav>
      </header>

      <div className="pt-3">
        {/* Se vuelve a armar al cerrar la hoja de avisos, por si los activó ahí. */}
        {tab === 'gastos' && group.status === 'activo' && me.participant_id && !offlineSince && sheet?.kind !== 'avisos' && (
          <NotificationsBanner onOpenSettings={() => setSheet({ kind: 'avisos' })} />
        )}
        {tab === 'gastos' && pending.length > 0 && (
          <section className="mb-4 rounded-2xl border border-dashed border-stone-300 bg-white p-4">
            <h2 className="font-semibold">Por subir ({pending.length})</h2>
            <p className="text-sm text-stone-500">Se suben solos cuando vuelva la señal. Los saldos se actualizan después.</p>
            <ul className="mt-2 divide-y divide-stone-100">
              {pending.map((q) => (
                <li key={q.payload.id} className="py-2">
                  <div className="flex justify-between gap-2">
                    <span className="truncate">⏳ {q.payload.description}</span>
                    <span className="font-medium tabular-nums">{formatMoney(q.payload.amount_cents, q.payload.currency)}</span>
                  </div>
                  {q.error && (
                    <p className="mt-1 text-sm text-en-contra">
                      No se pudo subir: {q.error}{' '}
                      <button onClick={() => discardQueued(q.payload.id)} className="underline">Descartar</button>
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        {tab === 'gastos' && (
          <ExpensesTab ctx={ctx} expenses={expenses} hasMore={hasMore} onMore={loadMore}
            summaries={summaries} filter={currencyFilter} onFilter={changeFilter}
            onOpen={(id) => setSheet({ kind: 'detail', id })} onNew={() => setSheet({ kind: 'new' })} />
        )}
        {tab === 'saldos' && (
          <BalancesTab ctx={ctx} summaries={summaries} settlements={settlements}
            onPay={(draft) => setSheet({ kind: 'pago', draft })}
            finalTransfers={finalTransfers}
            summaryToken={links.find((l) => l.kind === 'resumen')?.token ?? null}
            onFinalize={() => setSheet({ kind: 'finalizar' })}
            source={{
              groupId: group.id,
              group: { name: group.name, start_date: group.start_date, end_date: group.end_date, status: group.status },
              people: participants.map((p) => ({ ...p, alias: contacts.find((c) => c.participant_id === p.id)?.alias_cbu ?? null })),
              balances: bundle.balanceRows, totals: bundle.totalRows,
              finalTransfers: group.status === 'finalizado'
                ? finalTransfers.map((t) => ({ from: t.from_participant, to: t.to_participant, currency: t.currency, amount_cents: t.amount_cents, status: t.status }))
                : undefined,
            }} />
        )}
        {tab === 'personas' && <PeopleTab ctx={ctx} />}
      </div>

      {me.role !== 'owner' && (
        <p className="mt-10 text-center text-sm text-stone-500">
          ¿Te gustó? <Link href="/grupos/nuevo" className="font-medium text-marca underline">Creá tu propio grupo gratis</Link>
        </p>
      )}

      {canEdit && (
        <button onClick={() => setSheet({ kind: 'new' })} aria-label="Cargar gasto" data-boton-flotante
          className="fixed bottom-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-marca px-6 py-4 text-lg font-semibold text-white shadow-lg active:scale-95">
          <span className="text-2xl leading-none">+</span> Cargar gasto
        </button>
      )}

      <Sheet open={sheet?.kind === 'share'} onClose={() => setSheet(null)} title={sheet?.kind === 'share' && sheet.first ? '¡Grupo creado!' : 'Compartir'}>
        {editorLink && (
          <SharePanel groupName={group.name} editorToken={editorLink.token} viewerToken={viewerLink?.token ?? null}
            onSkip={sheet?.kind === 'share' && sheet.first ? () => setSheet({ kind: 'new' }) : undefined} />
        )}
      </Sheet>

      <Sheet open={sheet?.kind === 'whoami'} onClose={() => setSheet(null)} title="¿Quién sos?">
        <div className="grid grid-cols-2 gap-3">
          {active.map((p) => (
            <button key={p.id}
              onClick={async () => { await claimParticipant(group.id, p.id); setSheet(null); await reload(); }}
              className={`flex items-center gap-2 rounded-xl border p-3 text-left active:scale-[0.98] ${p.id === me.participant_id ? 'border-marca bg-marca-claro/20' : 'border-stone-200 bg-white'}`}>
              <PersonAvatar name={p.name} color={p.color} size={32} />
              <span className="min-w-0 break-words font-medium">{p.name}</span>
            </button>
          ))}
        </div>
        {canEdit && <p className="mt-4 text-sm text-stone-500">¿No estás en la lista? Sumate desde la pestaña Personas.</p>}
      </Sheet>

      {(sheet?.kind === 'new' || sheet?.kind === 'edit') && (
        <ExpenseFormSheet ctx={ctx} expenseId={sheet.kind === 'edit' ? sheet.id : null} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === 'detail' && (
        <ExpenseDetailSheet ctx={ctx} expenseId={sheet.id} onClose={() => setSheet(null)}
          onEdit={() => setSheet({ kind: 'edit', id: sheet.id })} />
      )}
      {sheet?.kind === 'avisos' && <NotificationsSheet onClose={() => setSheet(null)} />}
      {sheet?.kind === 'finalizar' && <FinalizeSheet ctx={ctx} summaries={summaries} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'ajustes' && <GroupSettingsSheet ctx={ctx} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'pago' && <SettlementSheet ctx={ctx} draft={sheet.draft} onClose={() => setSheet(null)} />}
    </div>
  );
}
