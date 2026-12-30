'use client';

import { useState } from 'react';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Button, ErrorBox, Sheet } from '@/components/ui';
import { track } from '@/lib/analytics';
import { formatDecimal, parseDecimal } from '@/lib/groups/expense-form';
import { addParticipant, saveContact, updateParticipant, type Participant } from '@/lib/groups/api';
import type { GroupCtx } from './types';

export function PeopleTab({ ctx }: { ctx: GroupCtx }) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Participant | null>(null);

  async function add() {
    if (!name.trim()) return;
    try {
      await addParticipant(ctx.group.id, name, ctx.participants.length);
      track({ name: 'participante_sumado' });
      setName('');
      setError(null);
      await ctx.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-stone-100 rounded-2xl bg-white shadow-sm">
        {ctx.active.map((p) => {
          const contact = ctx.contacts.find((c) => c.participant_id === p.id);
          return (
            <li key={p.id}>
              <button disabled={!ctx.canEdit} onClick={() => setEditing(p)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                <PersonAvatar name={p.name} color={p.color} />
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-medium">
                    {p.name}{p.id === ctx.me.participant_id && <span className="font-normal text-stone-500"> (vos)</span>}
                  </span>
                  <span className="block truncate text-sm text-stone-500">
                    {contact?.alias_cbu ? `Alias: ${contact.alias_cbu}` : ctx.canEdit ? 'Tocá para agregar alias o CBU' : ''}
                    {p.default_shares !== 1000 ? ` · cuenta como ${formatDecimal(p.default_shares, 3)}` : ''}
                  </span>
                </span>
                {ctx.canEdit && <span className="text-stone-300">›</span>}
              </button>
            </li>
          );
        })}
      </ul>

      {ctx.canEdit && (
        <div className="flex gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()}
            placeholder="Sumar persona" maxLength={40} className="min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-4 py-3" />
          <Button onClick={add}>Sumar</Button>
        </div>
      )}
      <ErrorBox>{error}</ErrorBox>

      {editing && <PersonSheet ctx={ctx} person={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function PersonSheet({ ctx, person, onClose }: { ctx: GroupCtx; person: Participant; onClose: () => void }) {
  const contact = ctx.contacts.find((c) => c.participant_id === person.id);
  const [name, setName] = useState(person.name);
  const [alias, setAlias] = useState(contact?.alias_cbu ?? '');
  const [email, setEmail] = useState(contact?.email ?? '');
  const [shares, setShares] = useState(formatDecimal(person.default_shares, 3));
  const [error, setError] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);

  async function save() {
    const sharesValue = parseDecimal(shares, 3);
    if (!name.trim()) return setError('Poné un nombre.');
    if (!sharesValue) return setError('"Cuenta como" tiene que ser un número mayor a cero (por ejemplo 1 o 2).');
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError('Ese email no parece válido.');
    try {
      await updateParticipant(person.id, { name: name.trim(), default_shares: sharesValue });
      if (alias !== (contact?.alias_cbu ?? '') || email !== (contact?.email ?? '')) await saveContact(person.id, alias, email);
      await ctx.reload();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function archive() {
    await updateParticipant(person.id, { archived_at: new Date().toISOString() });
    await ctx.reload();
    onClose();
  }

  return (
    <Sheet open onClose={onClose} title={person.name}>
      <div className="space-y-4">
        <label className="block">
          <span className="text-sm text-stone-600">Nombre</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-4 py-3" />
        </label>
        <label className="block">
          <span className="text-sm text-stone-600">Alias o CBU (para que le transfieran)</span>
          <input value={alias} onChange={(e) => setAlias(e.target.value)} maxLength={60} placeholder="flor.mp" className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-4 py-3" />
        </label>
        <label className="block">
          <span className="text-sm text-stone-600">Email (opcional)</span>
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-4 py-3" />
        </label>
        <label className="block">
          <span className="text-sm text-stone-600">Cuenta como (al dividir por partes)</span>
          <input value={shares} onChange={(e) => setShares(e.target.value)} inputMode="decimal" className="mt-1 w-24 rounded-xl border border-stone-300 bg-white px-4 py-3" />
          <span className="mt-1 block text-xs text-stone-500">Por ejemplo, una pareja que paga junta cuenta como 2.</span>
        </label>
        <p className="text-xs text-stone-500">El alias y el email solo los ven quienes pueden cargar gastos.</p>
        <ErrorBox>{error}</ErrorBox>
        <Button onClick={save} className="w-full">Guardar</Button>
        {person.id !== ctx.me.participant_id && (
          confirmArchive
            ? <Button variant="danger" onClick={archive} className="w-full">Sí, sacar a {person.name} del grupo</Button>
            : <button onClick={() => setConfirmArchive(true)} className="w-full text-sm text-stone-500">Sacar del grupo</button>
        )}
        {confirmArchive && <p className="text-xs text-stone-500">Sus gastos ya cargados se mantienen y siguen contando en los saldos.</p>}
      </div>
    </Sheet>
  );
}
