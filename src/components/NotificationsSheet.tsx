'use client';

import { useEffect, useState } from 'react';
import { Button, ErrorBox, Sheet } from '@/components/ui';
import {
  disablePush, enablePush, loadPushPrefs, pushState, setPushPref, type PushEvent, type PushState,
} from '@/lib/push/client';

const EVENTS: { event: PushEvent; label: string; hint: string }[] = [
  { event: 'gasto_nuevo', label: 'Gastos nuevos', hint: 'Cuando alguien carga un gasto en tus grupos.' },
  { event: 'grupo_finalizado', label: 'Grupo finalizado', hint: 'Cuánto tenés que pagar y a quién.' },
  { event: 'recordatorio_deuda', label: 'Recordatorio de pago', hint: 'Si a los 3 días seguís debiendo. Uno solo.' },
];

/** Prender, apagar y elegir los avisos de este celular. */
export function NotificationsSheet({ onClose }: { onClose: () => void }) {
  const [state, setState] = useState<PushState | null>(null);
  const [prefs, setPrefs] = useState<Record<PushEvent, boolean> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    pushState().then(setState).catch(() => setState('no-soportado'));
    loadPushPrefs().then(setPrefs).catch(() => {});
  }, []);

  async function run(fn: () => Promise<PushState>) {
    setBusy(true);
    setError(null);
    try {
      setState(await fn());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(event: PushEvent) {
    if (!prefs) return;
    const next = { ...prefs, [event]: !prefs[event] };
    setPrefs(next);
    try {
      await setPushPref(event, next[event]);
    } catch (e) {
      setPrefs(prefs);
      setError((e as Error).message);
    }
  }

  return (
    <Sheet open onClose={onClose} title="Avisos">
      <div className="space-y-4">
        {state === null && <p className="text-stone-500">Cargando…</p>}
        {state === 'sin-configurar' && <p className="text-stone-600">Los avisos todavía no están disponibles en esta versión de la app.</p>}
        {state === 'no-soportado' && <p className="text-stone-600">Este navegador no permite avisos. Probá con Chrome, o instalando la app.</p>}
        {state === 'ios-instalar' && (
          <div className="space-y-2 rounded-xl bg-white p-4 text-sm shadow-sm">
            <p className="font-medium">En iPhone, los avisos funcionan con la app instalada:</p>
            <ol className="list-decimal space-y-1 pl-5 text-stone-700">
              <li>Tocá el botón <b>Compartir</b> de Safari (el cuadrado con la flecha ↑).</li>
              <li>Elegí <b>Agregar a inicio</b>.</li>
              <li>Abrí Garpa Amigo desde el ícono nuevo y volvé a esta pantalla.</li>
            </ol>
          </div>
        )}
        {state === 'bloqueado' && (
          <p className="text-stone-600">
            Bloqueaste los avisos para esta app. Para activarlos, tocá el candado 🔒 al lado de la dirección (o andá a la
            configuración del celular) y permití las notificaciones.
          </p>
        )}
        {state === 'apagado' && (
          <>
            <p className="text-stone-600">Te avisamos cuando se carga un gasto, cuando se finaliza un grupo y si te quedó algo por pagar. Nada más.</p>
            <Button className="w-full" disabled={busy} onClick={() => run(enablePush)}>{busy ? 'Activando…' : '🔔 Activar avisos en este celular'}</Button>
          </>
        )}
        {state === 'prendido' && (
          <>
            <p className="text-sm text-a-favor">✓ Avisos activados en este celular.</p>
            <ul className="divide-y divide-stone-100 rounded-xl bg-white px-4 shadow-sm">
              {EVENTS.map(({ event, label, hint }) => (
                <li key={event}>
                  <label className="flex cursor-pointer items-center gap-3 py-3">
                    <span className="flex-1">
                      <span className="block font-medium">{label}</span>
                      <span className="block text-sm text-stone-500">{hint}</span>
                    </span>
                    <input type="checkbox" role="switch" className="h-5 w-5 accent-marca"
                      checked={prefs?.[event] ?? true} disabled={!prefs} onChange={() => toggle(event)} />
                  </label>
                </li>
              ))}
            </ul>
            <button className="w-full py-2 text-sm text-stone-500" disabled={busy} onClick={() => run(disablePush)}>
              Apagar los avisos en este celular
            </button>
          </>
        )}
        <ErrorBox>{error}</ErrorBox>
      </div>
    </Sheet>
  );
}
