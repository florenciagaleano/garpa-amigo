'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { InstallApp } from '@/components/InstallApp';
import { myGroups, type Group, type Role } from '@/lib/groups/api';
import { isOfflineError, loadSnapshot, saveSnapshot } from '@/lib/offline/store';

type Item = Group & { role: Role };

export default function MisGrupos() {
  const [groups, setGroups] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    myGroups()
      .then((list) => {
        setGroups(list);
        saveSnapshot('mis-grupos', list);
      })
      .catch((e: Error) => {
        // Sin señal: la última lista guardada en el celular.
        const snap = isOfflineError(e) ? loadSnapshot<Item[]>('mis-grupos') : null;
        if (snap) setGroups(snap.data);
        else setError(e.message);
      });
  }, []);

  return (
    <div className="pt-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-marca-oscuro">Tus grupos</h1>
        <div className="flex items-center gap-2">
          <Link href="/ajustes" aria-label="Ajustes" className="rounded-xl px-3 py-2.5 text-xl">⚙️</Link>
          <Link href="/grupos/nuevo" className="rounded-xl bg-marca px-4 py-2.5 font-semibold text-white">+ Nuevo</Link>
        </div>
      </div>
      {error && <p className="mt-6 text-en-contra">{error}</p>}
      {groups === null && !error && <p className="mt-10 text-center text-stone-500">Cargando…</p>}
      {groups?.length === 0 && (
        <div className="mt-16 text-center">
          <p className="text-lg">Todavía no tenés grupos.</p>
          <Link href="/grupos/nuevo" className="mt-6 inline-block w-full rounded-xl bg-marca py-4 text-lg font-semibold text-white">
            Crear mi primer grupo
          </Link>
        </div>
      )}
      <ul className="mt-6 space-y-3">
        {groups?.map((g) => (
          <li key={g.id}>
            <Link href={`/g/${g.id}`} className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-sm active:scale-[0.99]">
              <span className="text-3xl">{g.emoji}</span>
              <span className="min-w-0 flex-1 break-words">
                <span className="block font-semibold">{g.name}</span>
                <span className="text-sm text-stone-500">
                  {g.status === 'finalizado' ? 'Finalizado' : g.role === 'viewer' ? 'Solo ver' : 'Activo'}
                </span>
              </span>
              <span className="text-stone-300">›</span>
            </Link>
          </li>
        ))}
      </ul>
      {groups && groups.length > 0 && (
        <div className="mt-8">
          <InstallApp compact />
        </div>
      )}
    </div>
  );
}
