import webpush from 'web-push';
import { buildMessage, type PushPayload } from './messages';

/**
 * Manda avisos push. Se usa desde el servidor (API y tarea programada):
 * nunca desde el navegador, porque necesita la clave privada.
 */
export interface PushTarget { endpoint: string; p256dh: string; auth: string; payload: PushPayload }

export interface PushConfig { publicKey: string; privateKey: string; subject: string }

export function pushConfigFromEnv(env: Record<string, string | undefined> = process.env): PushConfig | null {
  const publicKey = env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: env.VAPID_SUBJECT || env.URL || 'mailto:avisos@garpa-amigo.app' };
}

/** Manda cada aviso. Las suscripciones que ya no existen se informan para borrarlas. */
export async function sendAll(targets: PushTarget[], config: PushConfig, onGone: (endpoint: string) => Promise<void>) {
  let sent = 0;
  let failed = 0;
  await Promise.all(targets.map(async (t) => {
    try {
      await webpush.sendNotification(
        { endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } },
        JSON.stringify(buildMessage(t.payload)),
        { vapidDetails: config, TTL: 60 * 60 * 24, urgency: 'normal' },
      );
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await onGone(t.endpoint);
      else failed++;
    }
  }));
  return { sent, failed };
}
