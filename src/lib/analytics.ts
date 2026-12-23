'use client';

import posthog from 'posthog-js';
import { publicEnv } from './env';

/**
 * Analítica con PostHog, SIN cookies (todo en memoria) para no necesitar banner.
 * Nunca se mandan nombres, emails, alias ni montos: solo ids internos y tipos.
 */
export type AnalyticsEvent =
  | { name: 'landing_visitada' }
  | { name: 'grupo_creado'; props: { tipo: string; personas: number } }
  | { name: 'participante_sumado' }
  | { name: 'link_compartido'; props: { metodo: 'compartir' | 'copiar' | 'qr'; permiso: 'editor' | 'viewer' | 'resumen' } }
  | { name: 'entrada_por_link'; props: { permiso: 'editor' | 'viewer' } }
  | { name: 'gasto_cargado'; props: { division: string; moneda: string; varios_pagaron: boolean; cuotas?: number } }
  | { name: 'grupo_finalizado' }
  | { name: 'pdf_descargado' }
  | { name: 'premium_clic'; props: { donde: string } }
  | { name: 'pwa_instalada' };

let started = false;

/** Saca de las URLs los tokens de los links compartidos: /u/<token> → /u/:token */
export function scrubUrl(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return value.replace(/\/(u|r)\/[0-9a-f]{16,}/gi, '/$1/:token').replace(/([?&])(token|code)=[^&#]*/gi, '$1$2=:x');
}

export function initAnalytics() {
  if (started || typeof window === 'undefined') return;
  const env = publicEnv();
  if (!env.NEXT_PUBLIC_POSTHOG_KEY) return;
  started = true;
  posthog.init(env.NEXT_PUBLIC_POSTHOG_KEY, {
    api_host: env.NEXT_PUBLIC_POSTHOG_HOST,
    persistence: 'memory',
    disable_session_recording: true,
    autocapture: false,
    capture_pageview: 'history_change',
    capture_pageleave: false,
    person_profiles: 'identified_only',
    before_send: (event) => {
      if (!event) return event;
      for (const k of ['$current_url', '$pathname', '$referrer', '$initial_referrer', '$initial_current_url']) {
        if (k in event.properties) event.properties[k] = scrubUrl(event.properties[k]);
      }
      return event;
    },
  });
}

export function track(e: AnalyticsEvent) {
  if (!started) return;
  posthog.capture(e.name, 'props' in e ? e.props : undefined);
}

/** Identifica solo con el id interno (uuid), nunca con email ni nombre. */
export function identify(userId: string) {
  if (!started) return;
  posthog.identify(userId);
}

/** Olvida el id interno en este dispositivo (después de borrar los datos). */
export function resetAnalytics() {
  if (!started) return;
  posthog.reset();
}
