'use client';

import { useEffect, useState } from 'react';
import { bannerDismissed, bannerFor, dismissBanner } from '@/lib/push/banner';
import { enablePush, pushState, type PushState } from '@/lib/push/client';

/** Cartel dentro del grupo: ofrece activar los avisos, que vienen apagados. */
export function NotificationsBanner({ onOpenSettings }: { onOpenSettings: () => void }) {
  const [state, setState] = useState<PushState | null>(null);
  const [closed, setClosed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [justEnabled, setJustEnabled] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (bannerDismissed()) setClosed(true);
    else pushState().then(setState).catch(() => {});
  }, []);

  async function enable() {
    setBusy(true);
    setError(false);
    try {
      const next = await enablePush();
      setState(next);
      if (next === 'prendido') setJustEnabled(true);
      if (next === 'bloqueado') onOpenSettings(); // ahí se explica cómo desbloquearlos
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  function close() {
    dismissBanner();
    setClosed(true);
  }

  if (justEnabled && !closed) {
    return (
      <p role="status" className="mb-4 rounded-2xl bg-a-favor-fondo px-4 py-3 text-sm text-a-favor">
        ✓ Listo, te vamos a avisar en este celular. Se cambia desde la 🔔 de arriba.
      </p>
    );
  }

  const kind = bannerFor(state, closed);
  if (!kind) return null;

  return (
    <section aria-label="Activar avisos" className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
      <p className="font-medium">🔔 ¿Querés que te avisemos?</p>
      <p className="mt-1 text-sm text-stone-600">
        Cuando otra persona cargue un gasto o se cierren las cuentas.
        {kind === 'instalar' && ' En iPhone, primero hay que agregar la app al inicio.'}
      </p>
      {error && <p role="alert" className="mt-2 text-sm text-en-contra">No pudimos activar los avisos. Probá de nuevo.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={kind === 'activar' ? enable : onOpenSettings} disabled={busy}
          className="rounded-xl bg-marca px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
          {kind === 'instalar' ? 'Ver cómo' : busy ? 'Activando…' : 'Activar avisos'}
        </button>
        <button onClick={close} disabled={busy} className="rounded-xl px-4 py-2.5 text-sm font-medium text-stone-600">
          Ahora no
        </button>
      </div>
    </section>
  );
}
