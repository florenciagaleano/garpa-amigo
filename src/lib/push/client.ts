'use client';

import { ensureSession, supabaseBrowser } from '../supabase/client';

export type PushEvent = 'gasto_nuevo' | 'grupo_finalizado' | 'recordatorio_deuda';

const VAPID_PUBLIC = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';

/** Le avisa al servidor que pasó algo, para que mande los avisos. No bloquea ni falla. */
export function notifyServer(event: Exclude<PushEvent, 'recordatorio_deuda'>, ref: string) {
  if (!VAPID_PUBLIC) return;
  void fetch('/api/avisos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, ref }),
    keepalive: true,
  }).catch(() => {});
}

export function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

export type PushState =
  | 'sin-configurar' // falta la clave del servidor
  | 'no-soportado'
  | 'ios-instalar' // iPhone: solo funcionan con la app en la pantalla de inicio
  | 'bloqueado' // la persona los bloqueó en el navegador
  | 'apagado'
  | 'prendido';

export async function pushState(): Promise<PushState> {
  if (!VAPID_PUBLIC) return 'sin-configurar';
  if (isIos() && !isStandalone()) return 'ios-instalar';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'no-soportado';
  if (Notification.permission === 'denied') return 'bloqueado';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'prendido' : 'apagado';
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Pide permiso y activa los avisos en este celular. */
export async function enablePush(): Promise<PushState> {
  if (Notification.permission !== 'granted') {
    const answer = await Notification.requestPermission();
    if (answer !== 'granted') return answer === 'denied' ? 'bloqueado' : 'apagado';
  }
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'));
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC) }));
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await ensureSession();
  const { error } = await supabaseBrowser().rpc('save_push_subscription', {
    p_endpoint: json.endpoint, p_p256dh: json.keys.p256dh, p_auth: json.keys.auth, p_user_agent: navigator.userAgent,
  });
  if (error) throw new Error('No pudimos activar los avisos. Probá de nuevo.');
  return 'prendido';
}

/** Apaga los avisos en este celular. */
export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabaseBrowser().from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  }
  return 'apagado';
}

export async function loadPushPrefs(): Promise<Record<PushEvent, boolean>> {
  await ensureSession();
  const { data } = await supabaseBrowser().from('notification_prefs')
    .select('event, enabled').is('group_id', null).eq('channel', 'push');
  const prefs: Record<PushEvent, boolean> = { gasto_nuevo: true, grupo_finalizado: true, recordatorio_deuda: true };
  for (const r of (data ?? []) as { event: PushEvent; enabled: boolean }[]) prefs[r.event] = r.enabled;
  return prefs;
}

export async function setPushPref(event: PushEvent, enabled: boolean) {
  const { error } = await supabaseBrowser().rpc('set_notification_pref', { p_event: event, p_enabled: enabled });
  if (error) throw new Error('No se pudo guardar. Probá de nuevo.');
}
