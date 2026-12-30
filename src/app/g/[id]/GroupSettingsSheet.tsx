'use client';

import { useState } from 'react';
import { Button, Chip, ErrorBox, Sheet } from '@/components/ui';
import type { Currency } from '@/lib/calc/types';
import { updateGroup, type GroupType } from '@/lib/groups/api';
import { GROUP_TYPES } from '@/lib/groups/group-types';
import type { GroupCtx } from './types';

/** Ajustes del grupo. Solo los ve quien lo creó. */
export function GroupSettingsSheet({ ctx, onClose }: { ctx: GroupCtx; onClose: () => void }) {
  const g = ctx.group;
  const [name, setName] = useState(g.name);
  const [emoji, setEmoji] = useState(g.emoji);
  const [type, setType] = useState<GroupType>(g.type);
  const [currency, setCurrency] = useState<Currency>(g.default_currency);
  const [start, setStart] = useState(g.start_date ?? '');
  const [end, setEnd] = useState(g.end_date ?? '');
  const [shareContacts, setShareContacts] = useState(g.share_contacts_with_viewers);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!name.trim()) return setError('Poné un nombre para el grupo.');
    if (start && end && end < start) return setError('La fecha de vuelta no puede ser antes que la de ida.');
    setSaving(true);
    try {
      await updateGroup(g.id, {
        name: name.trim(), emoji: emoji.trim() || '💸', type, default_currency: currency,
        start_date: start || null, end_date: end || null, share_contacts_with_viewers: shareContacts,
      });
      await ctx.reload();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  return (
    <Sheet open onClose={onClose} title="Ajustes del grupo">
      <div className="space-y-5">
        <div className="flex gap-2">
          <input value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={4} aria-label="Emoji"
            className="w-16 rounded-xl border border-stone-300 bg-white px-2 py-3 text-center text-2xl" />
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Nombre del grupo"
            className="min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-4 py-3 text-lg" />
        </div>

        <div className="flex flex-wrap gap-2">
          {GROUP_TYPES.map((t) => <Chip key={t.value} active={type === t.value} onClick={() => setType(t.value)}>{t.emoji} {t.label}</Chip>)}
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-stone-600">Moneda que aparece al cargar un gasto</p>
          <div className="flex gap-2">
            <Chip active={currency === 'ARS'} onClick={() => setCurrency('ARS')}>$ Pesos</Chip>
            <Chip active={currency === 'USD'} onClick={() => setCurrency('USD')}>US$ Dólares</Chip>
          </div>
          <p className="mt-2 text-xs text-stone-500">
            Cada gasto queda en su moneda. Los pesos y los dólares se cuentan por separado y nunca se convierten,
            así nadie discute la cotización.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-sm text-stone-600">Desde</span>
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2" />
          </label>
          <label className="block">
            <span className="text-sm text-stone-600">Hasta</span>
            <input type="date" value={end} onChange={(e) => setEnd(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2" />
          </label>
        </div>

        <label className="flex items-start gap-3">
          <input type="checkbox" checked={shareContacts} onChange={(e) => setShareContacts(e.target.checked)}
            className="mt-1 h-5 w-5 accent-marca" />
          <span className="text-sm">
            Mostrar los alias y CBU también a quienes solo pueden ver
            <span className="block text-xs text-stone-500">Se cargan en Personas, tocando cada nombre, y aparecen en Saldos para copiarlos. Si no activás esto, solo los ven quienes pueden cargar gastos.</span>
          </span>
        </label>

        <ErrorBox>{error}</ErrorBox>
        <Button onClick={save} disabled={saving} className="w-full py-4">{saving ? 'Guardando…' : 'Guardar'}</Button>
      </div>
    </Sheet>
  );
}
