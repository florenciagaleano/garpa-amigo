/**
 * Los datos de ejemplo (supabase/seed.sql) se cargan sin errores sobre las
 * migraciones reales y dan los saldos esperados, en pesos y en dólares por separado.
 */
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { summariesFromRows, type BalanceRow, type TotalRow } from '@/lib/calc/balances';
import { minimizeTransfers } from '@/lib/calc/settle';

const SUPABASE_SHIM = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text, is_anonymous boolean not null default true);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`;

let db: PGlite;

async function group(name: string) {
  const [g] = (await db.query<{ id: string; is_demo: boolean }>('select id, is_demo from groups where name = $1', [name])).rows;
  const people = (await db.query<{ id: string; name: string }>(
    'select id, name from participants where group_id = $1', [g!.id])).rows;
  const balances = (await db.query<BalanceRow>('select * from public.group_balances($1)', [g!.id])).rows;
  const totals = (await db.query<TotalRow>('select * from public.group_totals($1)', [g!.id])).rows;
  const summaries = summariesFromRows(people.map((p) => p.id), balances, totals);
  const nameOf = (id: string) => people.find((p) => p.id === id)!.name;
  const byName = (currency: string) => Object.fromEntries(
    summaries.find((s) => s.currency === currency)!.people.map((p) => [nameOf(p.participantId), p.balanceCents]),
  );
  return { g: g!, summaries, byName, nameOf };
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_SHIM);
  const dir = join(__dirname, '..', 'migrations');
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(dir, f), 'utf8'));
  }
  await db.exec(readFileSync(join(__dirname, '..', 'seed.sql'), 'utf8'));
}, 60_000);

describe('datos de ejemplo', () => {
  it('crea los dos grupos de demo', async () => {
    const { g } = await group('Bariloche 2027');
    expect(g.is_demo).toBe(true);
    expect((await group('Birras del viernes')).g.is_demo).toBe(true);
    const [n] = (await db.query<{ n: number }>('select count(*)::int n from expenses')).rows;
    expect(n!.n).toBe(8);
  });

  it('Bariloche: saldos en pesos (con el pago de Juan a Barbi) y en dólares, sin mezclarse', async () => {
    const { byName, summaries } = await group('Bariloche 2027');
    expect(byName('ARS')).toEqual({ Flor: -4800000, Barbi: 2900000, Juan: -700000, Caro: -5700000, Dani: 8300000 });
    expect(byName('USD')).toEqual({ Flor: 43000, Barbi: -17000, Juan: -17000, Caro: 8000, Dani: -17000 });
    const ars = summaries.find((s) => s.currency === 'ARS')!;
    expect(ars.totalSpentCents).toBe(28300000);
    expect(ars.byCategory.comida).toBe(12000000);
  });

  it('Bariloche: alcanzan 4 transferencias por moneda como máximo', async () => {
    const { summaries } = await group('Bariloche 2027');
    for (const s of summaries) {
      const t = minimizeTransfers(s.people.map((p) => ({ participantId: p.participantId, balanceCents: p.balanceCents })), s.currency);
      expect(t.length).toBeLessThanOrEqual(4);
    }
  });

  it('Birras: con la pizza por porcentajes, Mica queda a favor y Tomi al día', async () => {
    const { byName } = await group('Birras del viernes');
    expect(byName('ARS')).toEqual({ Flor: -2250000, Mica: 2250000, Tomi: 0 });
  });
});
