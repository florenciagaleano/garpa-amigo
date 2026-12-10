'use client';

import { useEffect, useState } from 'react';
import { track } from '@/lib/analytics';
import { isIos, isStandalone } from '@/lib/push/client';

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

// Chrome y Edge avisan muy temprano que la app se puede instalar: lo guardamos
// apenas carga el código, aunque el botón todavía no esté en pantalla.
let saved: PromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    saved = e as PromptEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => {
    saved = null;
    track({ name: 'pwa_instalada' });
    listeners.forEach((l) => l());
  });
}

type Mode = 'cargando' | 'instalada' | 'boton' | 'iphone' | 'manual';

function detect(): Mode {
  if (isStandalone()) return 'instalada';
  if (saved) return 'boton';
  if (isIos()) return 'iphone';
  return 'manual';
}

/**
 * Cómo instalar Garpa Amigo en este dispositivo: botón directo donde el navegador
 * lo permite (Chrome/Edge en Android y en la compu) e instrucciones en el resto.
 */
export function InstallApp({ compact = false }: { compact?: boolean }) {
  const [mode, setMode] = useState<Mode>('cargando');

  useEffect(() => {
    const update = () => setMode(detect());
    update();
    listeners.add(update);
    return () => void listeners.delete(update);
  }, []);

  if (mode === 'cargando') return null;
  if (mode === 'instalada') {
    return compact ? null : <p className="text-center text-sm text-a-favor">✓ Ya la tenés instalada en este dispositivo.</p>;
  }

  async function install() {
    if (!saved) return;
    await saved.prompt();
    await saved.userChoice;
    saved = null;
    setMode(detect());
  }

  return (
    <div className={compact ? 'rounded-2xl bg-white p-4 shadow-sm' : ''}>
      {compact && <p className="mb-2 font-medium">📲 Tenela a mano: instalá la app</p>}
      {mode === 'boton' && (
        <button onClick={install} className="w-full rounded-xl bg-marca-oscuro py-3.5 font-semibold text-white active:scale-[0.98]">
          Instalar Garpa Amigo
        </button>
      )}
      {mode === 'iphone' && (
        <ol className="list-decimal space-y-1 pl-5 text-sm text-stone-700">
          <li>Abrí esta página en <b>Safari</b>.</li>
          <li>Tocá <b>Compartir</b> (el cuadrado con la flechita ↑).</li>
          <li>Elegí <b>“Agregar a inicio”</b> y después <b>Agregar</b>.</li>
        </ol>
      )}
      {mode === 'manual' && (
        <ul className="space-y-1 text-sm text-stone-700">
          <li><b>Android:</b> en Chrome, menú ⋮ → <b>“Instalar app”</b> o <b>“Agregar a pantalla principal”</b>.</li>
          <li><b>Compu:</b> en Chrome o Edge, el ícono de instalar en la barra de direcciones (o menú ⋮ → <b>Instalar Garpa Amigo</b>).</li>
          <li><b>Mac con Safari:</b> menú Archivo → <b>Agregar al Dock</b>.</li>
        </ul>
      )}
    </div>
  );
}
