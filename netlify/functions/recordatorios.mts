// Tarea programada de Netlify: una vez por día manda los recordatorios de
// deudas pendientes (3 días después de finalizar, uno solo por transferencia).
import { createClient } from '@supabase/supabase-js';
import { pushConfigFromEnv, sendAll, type PushTarget } from '../../src/lib/push/send';

export default async function recordatorios() {
  const config = pushConfigFromEnv();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!config || !url || !key) return new Response('Avisos sin configurar', { status: 200 });

  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await admin.rpc('claim_debt_reminders');
  if (error) return new Response('Error al buscar recordatorios', { status: 500 });

  const result = await sendAll((data ?? []) as PushTarget[], config, async (endpoint) => {
    await admin.rpc('drop_push_subscription', { p_endpoint: endpoint });
  });
  return Response.json(result);
}

// 13:00 UTC = 10 de la mañana en Argentina.
export const config = { schedule: '0 13 * * *' };
