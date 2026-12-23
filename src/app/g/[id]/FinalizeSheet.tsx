'use client';

import { useState } from 'react';
import { monthLabel } from '@/lib/groups/installments-view';
import { Button, ErrorBox, Sheet } from '@/components/ui';
import { track } from '@/lib/analytics';
import type { CurrencySummary } from '@/lib/calc/balances';
import { formatMoney } from '@/lib/calc/money';
import { settleAll } from '@/lib/calc/settle';
import { finalizeGroup } from '@/lib/groups/api';
import { notifyServer } from '@/lib/push/client';
import type { GroupCtx } from './types';

/** Confirmar el cierre del grupo, mostrando antes cómo queda el resumen final. */
export function FinalizeSheet({ ctx, summaries, installmentsUntil, onClose }: {
  ctx: GroupCtx; summaries: CurrencySummary[]; installmentsUntil: string | null; onClose: () => void;
}) {
  const transfers = settleAll(summaries);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function confirm() {
    setSaving(true);
    try {
      await finalizeGroup(ctx.group.id, transfers);
      track({ name: 'grupo_finalizado' });
      notifyServer('grupo_finalizado', ctx.group.id);
      await ctx.reload();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  return (
    <Sheet open onClose={onClose} title="Finalizar el grupo">
      <div className="space-y-5">
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <h3 className="font-semibold">Resumen final</h3>
          {transfers.length === 0 && <p className="mt-2 text-a-favor">Están todos al día: no hace falta que nadie le pague a nadie.</p>}
          <ul className="mt-2 space-y-2">
            {transfers.map((t, i) => (
              <li key={i} className="flex items-center justify-between gap-2 text-sm">
                <span><b>{ctx.nameOf(t.fromId)}</b> le paga a <b>{ctx.nameOf(t.toId)}</b></span>
                <span className="font-semibold tabular-nums">{formatMoney(t.amountCents, t.currency)}</span>
              </li>
            ))}
          </ul>
        </div>
        {installmentsUntil && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            Hay cuotas que vencen hasta {monthLabel(installmentsUntil)}. Si cierran ahora, cada uno paga su parte completa.
          </p>
        )}
        <ul className="space-y-1.5 text-sm text-stone-600">
          <li>· Ya no se van a poder cargar ni editar gastos.</li>
          <li>· Cada uno marca su transferencia como pagada hasta que el grupo quede saldado.</li>
          <li>· Vas a poder descargar el PDF y compartir un link con el resumen.</li>
          <li>· Si te olvidaste de algo, podés reabrirlo.</li>
        </ul>
        <ErrorBox>{error}</ErrorBox>
        <Button onClick={confirm} disabled={saving} className="w-full py-4">{saving ? 'Finalizando…' : 'Sí, finalizar el grupo'}</Button>
      </div>
    </Sheet>
  );
}
