import { NextResponse } from 'next/server';
import { deleteBody, sameOrigin, type DeleteResult } from '@/lib/account/delete';
import { supabaseAdmin, supabaseServer } from '@/lib/supabase/server';

/**
 * "Borrar mis datos". Dos pasos:
 * 1. Con la sesión de la persona (respeta RLS): delete_my_data() borra o pasa sus
 *    grupos y borra todo lo suyo (ver supabase/migrations/20261217000005_borrar_mis_datos.sql).
 * 2. Con la clave del servidor: borra la cuenta anónima. Si esa clave no está
 *    configurada, los datos ya quedaron borrados y la cuenta queda vacía.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Pedido no permitido.' }, { status: 403 });

  const parsed = deleteBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Falta confirmar.' }, { status: 400 });

  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) return NextResponse.json({ error: 'Necesitás una sesión.' }, { status: 401 });

  const { data: summary, error } = await sb.rpc('delete_my_data');
  if (error) {
    const limited = error.code === 'P0429';
    return NextResponse.json(
      { error: limited ? error.message : 'No pudimos borrar tus datos. Probá de nuevo en un rato.' },
      { status: limited ? 429 : 500 },
    );
  }

  let cuenta_borrada = false;
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const { error: delError } = await supabaseAdmin().auth.admin.deleteUser(data.user.id);
    cuenta_borrada = !delError;
    // Sin datos personales en el log: solo el motivo técnico.
    if (delError) console.error('borrar cuenta: falló deleteUser', delError.status ?? '', delError.code ?? '');
  }
  await sb.auth.signOut({ scope: 'local' }).catch(() => {});

  const result: DeleteResult = { ...(summary as Omit<DeleteResult, 'cuenta_borrada'>), cuenta_borrada };
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
