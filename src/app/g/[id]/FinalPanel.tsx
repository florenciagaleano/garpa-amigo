'use client';

import { useEffect, useState } from 'react';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Button, ErrorBox } from '@/components/ui';
import { track } from '@/lib/analytics';
import { formatMoney } from '@/lib/calc/money';
import { markFinalTransfer, reopenGroup, type FinalTransfer } from '@/lib/groups/api';
import { canSharePdf, exportCsv, exportPdf, exportXlsx, sharePdf, type ExportSource } from '@/lib/groups/export';
import { canUse } from '@/lib/premium';
import { summaryUrl } from '@/lib/share';
import type { GroupCtx } from './types';

/** Resumen final de un grupo finalizado: quién le paga a quién y qué ya se pagó. */
export function FinalTransfersCard({ ctx, transfers }: { ctx: GroupCtx; transfers: FinalTransfer[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const paid = transfers.filter((t) => t.status === 'pagada').length;
  const canMark = (t: FinalTransfer) =>
    ctx.me.role === 'owner' || ctx.me.role === 'editor' || ctx.me.participant_id === t.to_participant;

  async function toggle(t: FinalTransfer) {
    setBusy(t.id);
    setError(null);
    try {
      await markFinalTransfer(t.id, t.status !== 'pagada');
      await ctx.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function copy(text: string, key: string) {
    await navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  }

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="text-lg font-semibold text-marca-oscuro">Resumen final</h2>
      {transfers.length === 0 ? (
        <p className="mt-2 text-a-favor">Están todos al día: nadie le tiene que pagar a nadie. 🎉</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-stone-600">
            {paid === transfers.length ? '¡Grupo saldado! Ya se pagó todo. 🎉' : `${paid} de ${transfers.length} transferencias pagadas`}
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-200" role="progressbar"
            aria-valuemin={0} aria-valuemax={transfers.length} aria-valuenow={paid}>
            <div className="h-full rounded-full bg-a-favor transition-all" style={{ width: `${(paid / transfers.length) * 100}%` }} />
          </div>
          <ul className="mt-4 space-y-3">
            {transfers.map((t) => {
              const from = ctx.personOf(t.from_participant);
              const to = ctx.personOf(t.to_participant);
              const alias = ctx.contacts.find((c) => c.participant_id === t.to_participant)?.alias_cbu;
              const done = t.status === 'pagada';
              return (
                <li key={t.id} className={`rounded-xl border p-3 ${done ? 'border-a-favor/30 bg-a-favor-fondo/40' : 'border-stone-100'}`}>
                  <div className="flex items-center gap-2">
                    {from && <PersonAvatar name={from.name} color={from.color} size={28} />}
                    <span className="min-w-0 break-words text-sm"><b>{from?.name}</b> le paga a <b>{to?.name}</b></span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className={`text-xl font-semibold tabular-nums ${done ? 'text-stone-500 line-through' : ''}`}>
                      {formatMoney(t.amount_cents, t.currency)}
                    </span>
                    {canMark(t) ? (
                      <button onClick={() => toggle(t)} disabled={busy === t.id}
                        className={`rounded-full px-3 py-1.5 text-sm font-medium ${done ? 'text-stone-500' : 'bg-marca text-white'}`}>
                        {busy === t.id ? '…' : done ? '✓ Pagada · deshacer' : 'Marcar pagada'}
                      </button>
                    ) : (
                      <span className={`text-sm font-medium ${done ? 'text-a-favor' : 'text-stone-500'}`}>{done ? '✓ Pagada' : 'Pendiente'}</span>
                    )}
                  </div>
                  {alias && !done && (
                    <button onClick={() => copy(alias, t.id)}
                      className="mt-2 flex w-full items-center justify-between rounded-lg bg-stone-100 px-3 py-2 text-left text-sm">
                      <span className="min-w-0 break-words">Alias/CBU de {to?.name}: <b>{alias}</b></span>
                      <span className="ml-2 shrink-0 font-medium text-marca">{copied === t.id ? '¡Copiado!' : 'Copiar'}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <ErrorBox>{error}</ErrorBox>
    </section>
  );
}

/** Descargas, compartir el resumen, finalizar y reabrir. */
export function GroupActions({ ctx, source, summaryToken, hasExpenses, onFinalize }: {
  ctx: GroupCtx; source: ExportSource; summaryToken: string | null; hasExpenses: boolean; onFinalize: () => void;
}) {
  const [busy, setBusy] = useState<'pdf' | 'compartir-pdf' | 'xlsx' | 'csv' | 'reabrir' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shared, setShared] = useState(false);
  const [confirmReopen, setConfirmReopen] = useState(false);
  const [shareable, setShareable] = useState(false);
  useEffect(() => setShareable(canSharePdf()), []);
  const owner = ctx.me.role === 'owner';
  const finalized = ctx.group.status === 'finalizado';

  async function run(kind: 'pdf' | 'compartir-pdf' | 'xlsx' | 'csv' | 'reabrir', fn: () => Promise<void>) {
    setBusy(kind);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message || 'No se pudo generar el archivo. Probá de nuevo.');
    } finally {
      setBusy(null);
    }
  }

  async function shareSummary() {
    if (!summaryToken) return;
    const url = summaryUrl(window.location.origin, summaryToken);
    const text = `Resumen de "${ctx.group.name}" en Garpa Amigo: quién le paga a quién.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: ctx.group.name, text, url });
        track({ name: 'link_compartido', props: { metodo: 'compartir', permiso: 'resumen' } });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    await navigator.clipboard.writeText(url);
    track({ name: 'link_compartido', props: { metodo: 'copiar', permiso: 'resumen' } });
    setShared(true);
    setTimeout(() => setShared(false), 2500);
  }

  return (
    <section className="space-y-3">
      {hasExpenses && (
        <div className="grid grid-cols-2 gap-2">
          {canUse('pdf') && (
            <Button variant="secondary" disabled={busy !== null} onClick={() => run('pdf', () => exportPdf(source))}>
              {busy === 'pdf' ? 'Armando PDF…' : '📄 Descargar PDF'}
            </Button>
          )}
          {canUse('excel') && (
            <Button variant="secondary" disabled={busy !== null} onClick={() => run('xlsx', () => exportXlsx(source))}>
              {busy === 'xlsx' ? 'Armando…' : '📊 Excel'}
            </Button>
          )}
          {canUse('pdf') && shareable && (
            <Button variant="secondary" className="col-span-2" disabled={busy !== null}
              onClick={() => run('compartir-pdf', () => sharePdf(source))}>
              {busy === 'compartir-pdf' ? 'Armando PDF…' : 'Compartir PDF'}
            </Button>
          )}
          {canUse('excel') && (
            <button disabled={busy !== null} onClick={() => run('csv', () => exportCsv(source))}
              className="col-span-2 py-2 text-center text-sm text-stone-500 underline disabled:opacity-50">
              {busy === 'csv' ? 'Armando…' : 'Descargar en CSV'}
            </button>
          )}
        </div>
      )}

      {finalized && owner && summaryToken && canUse('share_links') && (
        <Button onClick={shareSummary} className="w-full">{shared ? '¡Link copiado!' : 'Compartir el resumen'}</Button>
      )}

      {!finalized && owner && hasExpenses && (
        <Button onClick={onFinalize} className="w-full py-4">Finalizar el grupo</Button>
      )}

      {finalized && owner && (
        confirmReopen ? (
          <div className="space-y-2 rounded-xl bg-white p-3 text-sm shadow-sm">
            <p>Se va a poder volver a cargar gastos. Las transferencias que falten pagar se recalculan cuando lo finalices otra vez; las ya pagadas quedan registradas.</p>
            <Button variant="danger" className="w-full" disabled={busy !== null}
              onClick={() => run('reabrir', async () => { await reopenGroup(ctx.group.id); await ctx.reload(); setConfirmReopen(false); })}>
              {busy === 'reabrir' ? 'Reabriendo…' : 'Sí, reabrir el grupo'}
            </Button>
          </div>
        ) : (
          <button onClick={() => setConfirmReopen(true)} className="w-full py-2 text-sm text-stone-500">Reabrir el grupo</button>
        )
      )}
      <ErrorBox>{error}</ErrorBox>
    </section>
  );
}
