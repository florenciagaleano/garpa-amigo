'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { publicEnv } from '../env';

let client: SupabaseClient | undefined;

/** Cliente de Supabase para el navegador (usa solo la clave pública). */
export function supabaseBrowser(): SupabaseClient {
  if (!client) {
    const env = publicEnv();
    client = createBrowserClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  }
  return client;
}

/**
 * Se asegura de que haya una sesión. Si la persona nunca entró, crea una
 * cuenta anónima (sin email ni contraseña). Devuelve el id interno.
 */
export function ensureSession(): Promise<string> {
  // Varias partes de la pantalla la piden a la vez: compartimos la misma promesa
  // para no crear dos cuentas anónimas para la misma persona.
  inFlight ??= startSession().finally(() => {
    inFlight = undefined;
  });
  return inFlight;
}

let inFlight: Promise<string> | undefined;

async function startSession(): Promise<string> {
  const sb = supabaseBrowser();
  const { data } = await sb.auth.getUser();
  if (data.user) return data.user.id;
  const { data: anon, error } = await sb.auth.signInAnonymously();
  if (error || !anon.user) {
    throw new Error('No pudimos iniciar la sesión. Revisá tu conexión y probá de nuevo.');
  }
  return anon.user.id;
}
