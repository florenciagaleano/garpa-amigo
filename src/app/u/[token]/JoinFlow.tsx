'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { identify, track } from '@/lib/analytics';
import { ensureSession, supabaseBrowser } from '@/lib/supabase/client';
import { isValidTokenShape } from '@/lib/share';

type Preview = { group_name: string; emoji: string; kind: 'editor' | 'viewer' };

export function JoinFlow({ token }: { token: string }) {
  const router = useRouter();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!isValidTokenShape(token)) {
      setError('Este link no es válido. Pedile uno nuevo a quien te lo pasó.');
      return;
    }
    (async () => {
      try {
        identify(await ensureSession());
        const { data, error: e } = await supabaseBrowser().rpc('preview_link', { p_token: token });
        const row = (data as Preview[] | null)?.[0];
        if (e || !row) throw new Error('El link no es válido o fue regenerado. Pedile uno nuevo a quien te lo pasó.');
        setPreview(row);
      } catch (err) {
        setError((err as Error).message);
      }
    })();
  }, [token]);

  async function join() {
    setJoining(true);
    const { data, error: e } = await supabaseBrowser().rpc('join_group', { p_token: token });
    const row = (data as { group_id: string; role: 'editor' | 'viewer' | 'owner' }[] | null)?.[0];
    if (e || !row) {
      setError(e?.message ?? 'No pudimos sumarte al grupo. Probá de nuevo.');
      setJoining(false);
      return;
    }
    track({ name: 'entrada_por_link', props: { permiso: row.role === 'viewer' ? 'viewer' : 'editor' } });
    router.replace(`/g/${row.group_id}?bienvenida=1`);
  }

  if (error) {
    return <p className="mt-16 rounded-xl bg-en-contra-fondo p-4 text-center text-en-contra">{error}</p>;
  }
  if (!preview) {
    return <p className="mt-16 text-center text-stone-500">Abriendo el grupo…</p>;
  }
  return (
    <section className="mt-16 text-center">
      <div className="text-5xl">{preview.emoji}</div>
      <h1 className="mt-3 break-words text-2xl font-semibold">{preview.group_name}</h1>
      <p className="mt-2 text-stone-600">
        {preview.kind === 'editor'
          ? 'Te invitaron a cargar y ver los gastos de este grupo.'
          : 'Te invitaron a ver los gastos de este grupo.'}
      </p>
      <p className="mt-1 text-sm text-stone-500">No hace falta registrarte.</p>
      <button
        onClick={join}
        disabled={joining}
        className="mt-8 w-full rounded-xl bg-marca py-4 text-lg font-semibold text-white active:scale-[0.98] disabled:opacity-60"
      >
        {joining ? 'Entrando…' : 'Entrar al grupo'}
      </button>
    </section>
  );
}
