import { NextResponse } from 'next/server';
import { z } from 'zod';
import { pushConfigFromEnv, sendAll, type PushTarget } from '@/lib/push/send';
import { supabaseAdmin, supabaseServer } from '@/lib/supabase/server';

const body = z.object({
  event: z.enum(['gasto_nuevo', 'grupo_finalizado']),
  ref: z.uuid(),
});

/**
 * La app avisa "acabo de cargar un gasto / finalizar el grupo". El servidor
 * verifica quién es (con su sesión) y la base decide a quién avisar: solo si esa
 * persona realmente lo hizo, y nunca dos veces el mismo aviso.
 */
export async function POST(req: Request) {
  const config = pushConfigFromEnv();
  if (!config || !process.env.SUPABASE_SERVICE_ROLE_KEY) return new NextResponse(null, { status: 204 });

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 });

  const { data } = await (await supabaseServer()).auth.getUser();
  if (!data.user) return NextResponse.json({ error: 'Necesitás una sesión.' }, { status: 401 });

  const admin = supabaseAdmin();
  const { data: rows, error } = await admin.rpc('claim_notifications', {
    p_actor: data.user.id, p_event: parsed.data.event, p_ref: parsed.data.ref,
  });
  if (error) return NextResponse.json({ error: 'No se pudieron mandar los avisos.' }, { status: 500 });

  const result = await sendAll((rows ?? []) as PushTarget[], config, async (endpoint) => {
    await admin.rpc('drop_push_subscription', { p_endpoint: endpoint });
  });
  return NextResponse.json(result);
}
