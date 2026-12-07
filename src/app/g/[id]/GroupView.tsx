'use client';

import { useCallback, useEffect, useState } from 'react';
import { PersonAvatar } from '@/components/PersonAvatar';
import { SharePanel } from '@/components/SharePanel';
import { ensureSession, supabaseBrowser } from '@/lib/supabase/client';

type Group = { id: string; name: string; emoji: string; status: string };
type Participant = { id: string; name: string; color: string | null };
type Member = { role: 'owner' | 'editor' | 'viewer'; participant_id: string | null };
type Link = { kind: 'editor' | 'viewer'; token: string };

/**
 * Vista mínima del grupo (etapa 3): quién sos, personas y compartir.
 * Gastos y saldos llegan en la etapa 4.
 */
export function GroupView({ groupId }: { groupId: string }) {
  const [group, setGroup] = useState<Group | null>(null);
  const [people, setPeople] = useState<Participant[]>([]);
  const [me, setMe] = useState<Member | null>(null);
  const [links, setLinks] = useState<Link[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const uid = await ensureSession();
    const sb = supabaseBrowser();
    const [g, p, m, l] = await Promise.all([
      sb.from('groups').select('id, name, emoji, status').eq('id', groupId).maybeSingle(),
      sb.from('participants').select('id, name, color').eq('group_id', groupId).is('archived_at', null).order('sort_order'),
      sb.from('group_members').select('role, participant_id').eq('group_id', groupId).eq('user_id', uid).maybeSingle(),
      sb.from('share_links').select('kind, token').eq('group_id', groupId).is('revoked_at', null),
    ]);
    if (!g.data) {
      setError('No encontramos este grupo o no tenés acceso. Pedile el link a quien lo creó.');
      return;
    }
    setGroup(g.data as Group);
    setPeople((p.data ?? []) as Participant[]);
    setMe(m.data as Member | null);
    setLinks((l.data ?? []) as Link[]);
  }, [groupId]);

  useEffect(() => {
    load().catch((e: Error) => setError(e.message));
  }, [load]);

  async function claim(participantId: string) {
    await supabaseBrowser().rpc('claim_participant', { p_group: groupId, p_participant: participantId });
    await load();
  }

  if (error) return <p className="mt-16 rounded-xl bg-en-contra-fondo p-4 text-center text-en-contra">{error}</p>;
  if (!group || !me) return <p className="mt-16 text-center text-stone-500">Cargando…</p>;

  const editorLink = links.find((l) => l.kind === 'editor');
  const viewerLink = links.find((l) => l.kind === 'viewer');

  return (
    <div className="space-y-8 pt-8">
      <header className="flex items-center gap-3">
        <span className="text-4xl">{group.emoji}</span>
        <h1 className="text-2xl font-semibold">{group.name}</h1>
      </header>

      {!me.participant_id && (
        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <p className="text-lg font-semibold">¿Quién sos?</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {people.map((p) => (
              <button key={p.id} onClick={() => claim(p.id)} className="flex items-center gap-2 rounded-xl border border-stone-200 p-3 text-left active:scale-[0.98]">
                <PersonAvatar name={p.name} color={p.color} size={32} />
                <span className="font-medium">Soy {p.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 font-semibold text-stone-700">Personas</h2>
        <ul className="space-y-2">
          {people.map((p) => (
            <li key={p.id} className="flex items-center gap-3">
              <PersonAvatar name={p.name} color={p.color} />
              <span>{p.name}</span>
              {p.id === me.participant_id && <span className="text-sm text-stone-500">(vos)</span>}
            </li>
          ))}
        </ul>
      </section>

      {editorLink && <SharePanel groupName={group.name} editorToken={editorLink.token} viewerToken={viewerLink?.token ?? null} />}
    </div>
  );
}
