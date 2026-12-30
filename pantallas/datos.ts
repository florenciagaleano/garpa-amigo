import type { Page } from '@playwright/test';

// Un grupo inventado, con nombres largos y montos grandes a propósito: es donde se rompe el diseño.
export const GRUPO = '11111111-1111-4111-8111-111111111111';
const YO = '22222222-2222-4222-8222-222222222222';
const persona = (n: number) => `33333333-3333-4333-8333-33333333333${n}`;
const NOMBRES = ['Flor', 'Maximiliano Fernández', 'Bar', 'Juan Ignacio', 'Tati'];
const FECHA = '2026-01-15T15:00:00+00:00';

const participantes = NOMBRES.map((name, i) => ({ id: persona(i), name, color: null, default_shares: 1, sort_order: i, archived_at: null, created_at: FECHA }));
const grupo = {
  id: GRUPO, name: 'Vacaciones en Villa La Angostura', emoji: '🏔️', type: 'viaje', status: 'activo', default_currency: 'ARS',
  share_contacts_with_viewers: true, start_date: '2026-01-10', end_date: '2026-01-20', finalized_at: null, created_at: FECHA,
};
const gasto = (n: number, description: string, amount_cents: number, currency: string, quien: number, category: string) => ({
  id: `44444444-4444-4444-8444-44444444444${n}`, description, category, spent_on: '2026-01-1' + n, currency, amount_cents,
  split_type: 'equal', created_at: FECHA, version: 1, created_by_participant: persona(0), deleted_at: null,
  expense_payers: [{ participant_id: persona(quien), amount_cents }],
  expense_splits: NOMBRES.map((_, i) => ({ participant_id: persona(i), input_value: 1, owed_cents: amount_cents / 5 })),
});
const gastos = [
  gasto(4, 'Cabaña con vista al lago, seña y saldo de las cuatro noches', 128000000, 'ARS', 1, 'alojamiento'),
  gasto(3, 'Supermercado', 18550000, 'ARS', 0, 'comida'),
  gasto(2, 'Excursión en barco', 45000, 'USD', 3, 'otro'),
];
const saldos = [
  ...NOMBRES.map((_, i) => ({ participant_id: persona(i), currency: 'ARS', paid: [18550000, 128000000, 0, 0, 0][i], owed: 29310000, sent: 0, received: 0 })),
  ...NOMBRES.map((_, i) => ({ participant_id: persona(i), currency: 'USD', paid: i === 3 ? 45000 : 0, owed: 9000, sent: 0, received: 0 })),
];
const totales = [
  { currency: 'ARS', category: 'alojamiento', total: 128000000 },
  { currency: 'ARS', category: 'comida', total: 18550000 },
  { currency: 'USD', category: 'otro', total: 45000 },
];

const RESPUESTAS: Record<string, unknown> = {
  groups: [grupo],
  participants: participantes,
  group_members: [{ role: 'owner', participant_id: persona(0), groups: grupo }, { role: 'viewer', participant_id: null, groups: { ...grupo, id: YO, name: 'Asado', emoji: '🥩', status: 'finalizado' } }],
  participant_contacts: [{ participant_id: persona(1), alias_cbu: 'maximiliano.fernandez.mp', email: null }],
  share_links: [{ kind: 'editor', token: 'a'.repeat(64) }, { kind: 'viewer', token: 'b'.repeat(64) }],
  expenses: gastos,
  settlements: [],
  final_transfers: [],
  audit_log: [],
  'rpc/group_balances': saldos,
  'rpc/group_totals': totales,
  'rpc/preview_link': [{ group_name: grupo.name, emoji: grupo.emoji, kind: 'editor' }],
  'rpc/group_summary': {
    group: { ...grupo, status: 'finalizado', finalized_at: FECHA },
    participants: participantes.map((p) => ({ ...p, alias: 'maximiliano.fernandez.mp' })),
    balances: saldos, totals: totales,
    transfers: [
      { from: persona(2), to: persona(1), currency: 'ARS', amount_cents: 29310000, status: 'pendiente' },
      { from: persona(4), to: persona(1), currency: 'ARS', amount_cents: 29310000, status: 'pagada' },
      { from: persona(0), to: persona(3), currency: 'USD', amount_cents: 9000, status: 'pendiente' },
    ],
  },
};

/** Responde como Supabase con los datos de arriba. Lo que no esté previsto falla, para enterarse. */
export async function simularSupabase(page: Page) {
  const usuario = { id: YO, aud: 'authenticated', role: 'authenticated', is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: FECHA };
  const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url');
  const access_token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: YO, exp: 4102444800, role: 'authenticated' })}.firma`;
  await page.routeWebSocket(/pruebas\.supabase\.co/, () => {});
  await page.route('https://pruebas.supabase.co/**', async (ruta) => {
    const pedido = ruta.request();
    const url = new URL(pedido.url());
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (pedido.method() === 'OPTIONS') return ruta.fulfill({ status: 200, headers });
    if (url.pathname === '/auth/v1/signup') {
      return ruta.fulfill({ headers, json: { access_token, token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'x', user: usuario } });
    }
    if (url.pathname === '/auth/v1/user') return ruta.fulfill({ headers, json: usuario });
    const que = url.pathname.replace('/rest/v1/', '');
    if (!(que in RESPUESTAS)) return ruta.fulfill({ status: 500, headers, json: { message: `Falta simular ${que}` } });
    let datos = RESPUESTAS[que];
    const id = url.searchParams.get('id')?.replace('eq.', '');
    if (Array.isArray(datos) && id) datos = datos.filter((x: { id?: string }) => x.id === id);
    if (que === 'group_members' && url.searchParams.has('group_id')) datos = (datos as unknown[]).slice(0, 1);
    return ruta.fulfill({ headers, json: datos });
  });
}
