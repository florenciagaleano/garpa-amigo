'use client';

import { resetAnalytics } from '../analytics';
import { disablePush } from '../push/client';
import { supabaseBrowser } from '../supabase/client';
import type { DeleteResult } from './delete';

/**
 * Borra los datos en el servidor y después todo lo que la app guardó en este
 * celular: copia sin conexión, cola de gastos, cache de páginas, avisos y sesión.
 */
export async function deleteMyData(): Promise<DeleteResult> {
  // Primero los avisos (necesita la sesión). Si falla, el servidor igual los borra.
  await disablePush().catch(() => {});

  const res = await fetch('/api/cuenta/borrar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirm: 'BORRAR' }),
  }).catch(() => null);
  if (!res) throw new Error('No hay conexión. Para borrar tus datos necesitás internet.');
  const body = (await res.json().catch(() => ({}))) as Partial<DeleteResult> & { error?: string };
  if (!res.ok) throw new Error(body.error ?? 'No pudimos borrar tus datos. Probá de nuevo en un rato.');

  await clearThisDevice();
  return body as DeleteResult;
}

export async function clearThisDevice() {
  try {
    window.localStorage.clear();
  } catch {
    // modo privado: no había nada guardado
  }
  try {
    for (const key of await caches.keys()) await caches.delete(key);
  } catch {
    // navegador sin Cache Storage
  }
  await supabaseBrowser().auth.signOut({ scope: 'local' }).catch(() => {});
  resetAnalytics();
}
