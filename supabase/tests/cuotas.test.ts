/**
 * Gastos en cuotas: columnas nuevas y save_expense, contra las migraciones reales (PGlite).
 */
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';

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
const flor = randomUUID();
const barbi = randomUUID(); // solo ver
let gid: string;
let pFlor: string;
let pJuan: string;

async function as<T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [user ?? '']);
  await db.exec(user ? 'set role authenticated' : 'set role anon');
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec('reset role');
  }
}

const admin = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => {
  await db.exec('reset role');
  return (await db.query<T>(sql, params)).rows;
};

function payload(over: Record<string, unknown> = {}): Record<string, unknown> & { id: string } {
  return {
    id: randomUUID(), group_id: gid, description: 'Pasajes', category: 'transporte', spent_on: '2026-12-23',
    currency: 'ARS', amount_cents: 12_000_000, split_type: 'iguales',
    payers: [{ participant_id: pFlor, amount_cents: 12_000_000 }],
    splits: [
      { participant_id: pFlor, input_value: 1, owed_cents: 6_000_000 },
      { participant_id: pJuan, input_value: 1, owed_cents: 6_000_000 },
    ],
    ...over,
  };
}

const save = (p: object, user = flor) => as(user, 'select public.save_expense($1::jsonb)', [JSON.stringify(p)]);
const row = async (id: string) =>
  (await admin<{ installments: number | null; first_installment_on: string | null }>(
    `select installments, to_char(first_installment_on, 'YYYY-MM-DD') as first_installment_on from expenses where id = $1`, [id]))[0]!;
const balances = () => as<{ participant_id: string; paid: string; owed: string }>(
  flor, 'select participant_id, paid::text, owed::text from public.group_balances($1) order by participant_id', [gid]);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_SHIM);
  const dir = join(__dirname, '..', 'migrations');
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(dir, f), 'utf8'));
  }
  for (const id of [flor, barbi]) await admin('insert into auth.users (id) values ($1)', [id]);
  const [g] = await as<{ create_group: string }>(flor, `select public.create_group('Viaje', 'viaje', '✈️', 'ARS', array['Flor','Juan'], 'Flor')`);
  gid = g!.create_group;
  const ps = await admin<{ id: string; name: string }>('select id, name from participants where group_id = $1', [gid]);
  pFlor = ps.find((p) => p.name === 'Flor')!.id;
  pJuan = ps.find((p) => p.name === 'Juan')!.id;
  const [viewer] = await admin<{ token: string }>(`select token from share_links where group_id = $1 and kind = 'viewer'`, [gid]);
  await as(barbi, 'select * from public.join_group($1)', [viewer!.token]);
}, 60_000);

describe('guardar gastos en cuotas', () => {
  it('un gasto común sigue igual (sin cuotas)', async () => {
    const p = payload();
    await save(p);
    expect(await row(p.id)).toEqual({ installments: null, first_installment_on: null });
  });

  it('guarda cantidad y fecha de la primera', async () => {
    const p = payload({ installments: 3, first_installment_on: '2027-01-31' });
    await save(p);
    expect(await row(p.id)).toEqual({ installments: 3, first_installment_on: '2027-01-31' });
  });

  it('el saldo es el mismo con o sin cuotas (el gasto cuenta entero)', async () => {
    await admin('update expenses set deleted_at = now() where group_id = $1', [gid]);
    await save(payload());
    const sin = await balances();
    await admin('update expenses set deleted_at = now() where group_id = $1', [gid]);
    await save(payload({ installments: 12, first_installment_on: '2027-01-10' }));
    expect(await balances()).toEqual(sin);
  });

  it('rechaza cantidades fuera de 2 a 24 y datos a medias', async () => {
    for (const installments of [1, 0, 25, 1000, -3]) {
      await expect(save(payload({ installments, first_installment_on: '2027-01-10' })), String(installments)).rejects.toThrow(/entre 2 y 24/);
    }
    await expect(save(payload({ installments: 3 }))).rejects.toThrow(/cantidad y la fecha/);
    await expect(save(payload({ installments: null, first_installment_on: '2027-01-10' }))).rejects.toThrow(/cantidad y la fecha/);
    await expect(save(payload({ installments: 3, first_installment_on: '2027-02-30' }))).rejects.toThrow();
  });

  it('la base no acepta cuotas inválidas ni cargadas a mano', async () => {
    const [e] = await admin<{ id: string }>('select id from expenses where group_id = $1 limit 1', [gid]);
    await expect(admin('update expenses set installments = 30, first_installment_on = now() where id = $1', [e!.id])).rejects.toThrow(/expenses_installments_chk/);
    await expect(admin('update expenses set installments = 3, first_installment_on = null where id = $1', [e!.id])).rejects.toThrow(/expenses_installments_chk/);
  });

  it('"solo ver" no puede cargar gastos en cuotas', async () => {
    await expect(save(payload({ installments: 3, first_installment_on: '2027-01-10' }), barbi)).rejects.toThrow(/permiso/);
  });
});

describe('editar', () => {
  it('cambiar la cantidad o sacar las cuotas', async () => {
    const p = payload({ installments: 3, first_installment_on: '2027-01-10' });
    await save(p);
    await save({ ...p, installments: 6, first_installment_on: '2027-02-10' });
    expect(await row(p.id)).toEqual({ installments: 6, first_installment_on: '2027-02-10' });
    await save({ ...p, installments: null, first_installment_on: null });
    expect(await row(p.id)).toEqual({ installments: null, first_installment_on: null });
  });

  it('una app vieja (sin la clave) que edita el gasto no le borra las cuotas', async () => {
    const p = payload({ installments: 3, first_installment_on: '2027-01-10' });
    await save(p);
    const viejo = { ...p };
    delete viejo.installments;
    delete viejo.first_installment_on;
    await save({ ...viejo, description: 'Pasajes (editado)' });
    expect(await row(p.id)).toEqual({ installments: 3, first_installment_on: '2027-01-10' });
  });

  it('el historial guarda las cuotas antes y después', async () => {
    const p = payload({ installments: 3, first_installment_on: '2027-01-10' });
    await save(p);
    await save({ ...p, installments: 9 });
    const [h] = await admin<{ b: number; a: number }>(
      `select (before ->> 'installments')::int as b, (after ->> 'installments')::int as a
       from audit_log where entity_id = $1 and action = 'editar' order by id desc limit 1`, [p.id]);
    expect(h).toEqual({ b: 3, a: 9 });
  });
});

describe('aviso de gasto nuevo', () => {
  const claim = async (ref: string) => {
    await db.exec('reset role');
    await db.exec('set role service_role');
    try {
      return (await db.query<{ payload: Record<string, unknown> }>(
        'select payload from public.claim_notifications($1, $2, $3)', [flor, 'gasto_nuevo', ref])).rows;
    } finally {
      await db.exec('reset role');
    }
  };

  it('lleva la cantidad de cuotas (null si es un gasto común)', async () => {
    const juan = randomUUID();
    await admin('insert into auth.users (id) values ($1)', [juan]);
    const [editor] = await admin<{ token: string }>(`select token from share_links where group_id = $1 and kind = 'editor'`, [gid]);
    await as(juan, 'select * from public.join_group($1)', [editor!.token]);
    await as(juan, 'select public.save_push_subscription($1, $2, $3, $4)', ['https://push.example.com/juan', 'p', 'a', 'test']);

    const conCuotas = payload({ installments: 6, first_installment_on: '2027-01-10' });
    await save(conCuotas);
    const [a] = await claim(conCuotas.id);
    expect(a!.payload).toMatchObject({ kind: 'gasto_nuevo', installments: 6, amount_cents: 12_000_000 });

    const comun = payload();
    await save(comun);
    const [b] = await claim(comun.id);
    expect(b!.payload.installments).toBeNull();
  });
});
