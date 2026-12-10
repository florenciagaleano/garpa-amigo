'use client';

import { useState } from 'react';
import { Button, Chip, ErrorBox, Sheet } from '@/components/ui';
import { todayInBuenosAires } from '@/lib/calc/dates';
import { formatMoney, parseMoney } from '@/lib/calc/money';
import type { Currency } from '@/lib/calc/types';
import { formatDecimal } from '@/lib/groups/expense-form';
import { addSettlement } from '@/lib/groups/api';
import { preferredCurrency } from '@/lib/groups/last-currency';
import type { GroupCtx } from './types';

export interface SettlementDraft { from: string; to: string; currency: Currency; amountCents: number }

/** "Juan le pagó a Ana $X" (sirve para pagos parciales). */
export function SettlementSheet({ ctx, draft, onClose }: { ctx: GroupCtx; draft?: SettlementDraft; onClose: () => void }) {
  const [from, setFrom] = useState(draft?.from ?? ctx.me.participant_id ?? '');
  const [to, setTo] = useState(draft?.to ?? '');
  const [currency, setCurrency] = useState<Currency>(() => draft?.currency ?? preferredCurrency(ctx.group.id, ctx.group.default_currency));
  const [amount, setAmount] = useState(draft ? formatDecimal(draft.amountCents, 2) : '');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    const cents = parseMoney(amount);
    if (!from || !to) return setError('Elegí quién pagó y a quién.');
    if (from === to) return setError('Una persona no se puede pagar a sí misma.');
    if (!cents) return setError('Poné el monto.');
    setSaving(true);
    try {
      await addSettlement({ id: crypto.randomUUID(), groupId: ctx.group.id, from, to, currency, amountCents: cents, paidOn: todayInBuenosAires(), note });
      await ctx.reload();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  const cents = parseMoney(amount);
  return (
    <Sheet open onClose={onClose} title="Registrar pago">
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-sm font-medium text-stone-600">¿Quién pagó?</p>
          <div className="flex flex-wrap gap-2">
            {ctx.active.map((p) => <Chip key={p.id} active={from === p.id} onClick={() => setFrom(p.id)}>{p.name}</Chip>)}
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium text-stone-600">¿A quién?</p>
          <div className="flex flex-wrap gap-2">
            {ctx.active.filter((p) => p.id !== from).map((p) => <Chip key={p.id} active={to === p.id} onClick={() => setTo(p.id)}>{p.name}</Chip>)}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setCurrency(currency === 'ARS' ? 'USD' : 'ARS')} className="rounded-xl border border-stone-300 bg-white px-3 py-3 text-lg font-semibold">
            {currency === 'ARS' ? '$' : 'US$'}
          </button>
          <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0" aria-label="Monto"
            className="min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-4 py-3 text-2xl font-semibold tabular-nums" />
        </div>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Nota (opcional)"
          className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3" />
        <ErrorBox>{error}</ErrorBox>
        <Button onClick={save} disabled={saving} className="w-full py-4">
          {saving ? 'Guardando…' : from && to && cents ? `${ctx.nameOf(from)} le pagó ${formatMoney(cents, currency)} a ${ctx.nameOf(to)}` : 'Guardar pago'}
        </Button>
      </div>
    </Sheet>
  );
}
