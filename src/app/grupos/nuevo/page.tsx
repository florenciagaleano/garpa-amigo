'use client';

import { useRouter } from 'next/navigation';
import { useState, type KeyboardEvent } from 'react';
import { Button, Chip, ErrorBox } from '@/components/ui';
import { track } from '@/lib/analytics';
import { createGroup, type GroupType } from '@/lib/groups/api';
import type { Currency } from '@/lib/calc/types';

const TYPES: { value: GroupType; label: string; emoji: string }[] = [
  { value: 'viaje', label: 'Viaje', emoji: '✈️' },
  { value: 'salida', label: 'Salida', emoji: '🍻' },
  { value: 'casa', label: 'Casa', emoji: '🏠' },
  { value: 'proyecto', label: 'Proyecto', emoji: '🧩' },
  { value: 'otro', label: 'Otro', emoji: '💸' },
];

/** Crear grupo en una sola pantalla: nombre, tipo y personas. Lo demás, opcional. */
export default function NuevoGrupo() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [type, setType] = useState<GroupType>('viaje');
  const [emoji, setEmoji] = useState('✈️');
  const [myName, setMyName] = useState('');
  const [people, setPeople] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [currency, setCurrency] = useState<Currency>('ARS');
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function pickType(t: (typeof TYPES)[number]) {
    setType(t.value);
    setEmoji(t.emoji);
  }

  function addPerson() {
    const n = draft.trim();
    if (!n) return;
    if ([myName, ...people].some((p) => p.trim().toLowerCase() === n.toLowerCase())) {
      setError(`"${n}" ya está en la lista.`);
      return;
    }
    setPeople([...people, n.slice(0, 40)]);
    setDraft('');
    setError(null);
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addPerson();
    }
  }

  async function submit() {
    const pending = draft.trim() ? [...people, draft.trim()] : people;
    if (!name.trim()) return setError('Ponele un nombre al grupo.');
    if (!myName.trim()) return setError('Poné tu nombre.');
    setSaving(true);
    setError(null);
    try {
      const id = await createGroup({ name, type, emoji, currency, participants: pending, myName });
      track({ name: 'grupo_creado', props: { tipo: type, personas: pending.length + 1 } });
      router.replace(`/g/${id}?nuevo=1`);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 pt-8 pb-10">
      <h1 className="text-2xl font-semibold text-marca-oscuro">Nuevo grupo</h1>

      <div className="flex gap-3">
        <input value={emoji} onChange={(e) => setEmoji(e.target.value.slice(0, 4))} aria-label="Emoji"
          className="w-16 rounded-xl border border-stone-300 bg-white text-center text-3xl" />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Bariloche 2027" maxLength={60} autoFocus
          aria-label="Nombre del grupo" className="flex-1 rounded-xl border border-stone-300 bg-white px-4 py-3 text-lg" />
      </div>

      <div className="flex flex-wrap gap-2">
        {TYPES.map((t) => <Chip key={t.value} active={type === t.value} onClick={() => pickType(t)}>{t.emoji} {t.label}</Chip>)}
      </div>

      <label className="block">
        <span className="text-sm font-medium text-stone-600">Tu nombre</span>
        <input value={myName} onChange={(e) => setMyName(e.target.value)} placeholder="Flor" maxLength={40}
          className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-4 py-3" />
      </label>

      <div>
        <span className="text-sm font-medium text-stone-600">¿Quiénes más participan?</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {people.map((p) => (
            <span key={p} className="flex items-center gap-1 rounded-full bg-marca-claro/40 py-1 pl-3 pr-1 text-sm">
              {p}
              <button onClick={() => setPeople(people.filter((x) => x !== p))} aria-label={`Sacar a ${p}`} className="px-2 text-stone-500">×</button>
            </span>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} placeholder="Nombre y Enter" maxLength={40}
            enterKeyHint="next" className="flex-1 rounded-xl border border-stone-300 bg-white px-4 py-3" />
          <Button variant="secondary" onClick={addPerson}>Sumar</Button>
        </div>
        <p className="mt-1 text-xs text-stone-500">Solo el nombre. Después podés sumar más gente o compartir el link.</p>
      </div>

      <div>
        <button onClick={() => setMore(!more)} className="text-sm font-medium text-marca">
          {more ? '− Menos opciones' : '+ Más opciones'}
        </button>
        {more && (
          <div className="mt-3">
            <span className="text-sm text-stone-600">Moneda que aparece por defecto</span>
            <div className="mt-2 flex gap-2">
              <Chip active={currency === 'ARS'} onClick={() => setCurrency('ARS')}>$ Pesos</Chip>
              <Chip active={currency === 'USD'} onClick={() => setCurrency('USD')}>US$ Dólares</Chip>
            </div>
          </div>
        )}
      </div>

      <ErrorBox>{error}</ErrorBox>
      <Button onClick={submit} disabled={saving} className="w-full py-4 text-lg">{saving ? 'Creando…' : 'Crear grupo'}</Button>
    </div>
  );
}
