/**
 * "Borrar mis datos" (delete_my_data) contra las migraciones reales, en PGlite.
 * Cubre: grupos propios (se pasan o se borran), grupos ajenos (te saca y te
 * desvincula), permisos (anon y terceros) y el borrado final de la cuenta.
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

const u = {
  flor: randomUUID(), // la que borra sus datos
  juan: randomUUID(), // "puede cargar" en el grupo compartido
  barbi: randomUUID(), // "solo ver"
  otro: randomUUID(), // sin relación
};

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

async function admin<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  await db.exec('reset role');
  return (await db.query<T>(sql, params)).rows;
}

const count = async (sql: string, params: unknown[] = []) =>
  Number((await admin<{ n: string }>(`select count(*)::text as n from (${sql}) t`, params))[0]!.n);

async function createGroup(user: string, name: string, people: string[], me: string) {
  const [g] = await as<{ create_group: string }>(
    user, `select public.create_group($1, 'viaje', '🏔️', 'ARS', $2::text[], $3)`, [name, people, me],
  );
  const links = await admin<{ kind: string; token: string }>('select kind, token from share_links where group_id = $1', [g!.create_group]);
  const ps = await admin<{ id: string; name: string }>('select id, name from participants where group_id = $1', [g!.create_group]);
  const pid = (n: string) => ps.find((p) => p.name === n)!.id;
  return {
    id: g!.create_group,
    editor: links.find((l) => l.kind === 'editor')!.token,
    viewer: links.find((l) => l.kind === 'viewer')!.token,
    pid,
  };
}

async function addExpense(user: string, gid: string, payer: string, debtors: string[]) {
  const each = 300000;
  const e = {
    id: randomUUID(), group_id: gid, description: 'Asado', category: 'comida', spent_on: '2026-12-07',
    currency: 'ARS', amount_cents: each * debtors.length, split_type: 'iguales',
    payers: [{ participant_id: payer, amount_cents: each * debtors.length }],
    splits: debtors.map((d) => ({ participant_id: d, input_value: 1, owed_cents: each })),
  };
  await as(user, 'select public.save_expense($1::jsonb)', [JSON.stringify(e)]);
  return e.id;
}

async function addSettlement(user: string, gid: string, from: string, to: string) {
  await as(user, `insert into settlements (id, group_id, from_participant, to_participant, currency, amount_cents, paid_on, created_by_user)
                  values ($1, $2, $3, $4, 'ARS', 1000, '2026-12-08', $5)`, [randomUUID(), gid, from, to, user]);
}

let compartido: Awaited<ReturnType<typeof createGroup>>; // de Flor, con Juan (editor) y Barbi (viewer)
let solo: Awaited<ReturnType<typeof createGroup>>; // de Flor, nadie más
let soloVer: Awaited<ReturnType<typeof createGroup>>; // de Flor, solo con Barbi (viewer)
let ajeno: Awaited<ReturnType<typeof createGroup>>; // de Juan, Flor es editora
let ajenoExpense: string;
let auditAjenoAntes: number;
let borrado: Awaited<ReturnType<typeof createGroup>>; // de Flor, con editor, pero borrado (deleted_at)

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_SHIM);
  const dir = join(__dirname, '..', 'migrations');
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(dir, f), 'utf8'));
  }
  for (const id of Object.values(u)) await admin('insert into auth.users (id) values ($1)', [id]);

  compartido = await createGroup(u.flor, 'Bariloche', ['Flor', 'Juan', 'Barbi'], 'Flor');
  await as(u.juan, 'select * from public.join_group($1)', [compartido.editor]);
  await as(u.barbi, 'select * from public.join_group($1)', [compartido.viewer]);
  await addExpense(u.flor, compartido.id, compartido.pid('Flor'), ['Flor', 'Juan', 'Barbi'].map(compartido.pid));
  await addSettlement(u.flor, compartido.id, compartido.pid('Juan'), compartido.pid('Flor'));

  solo = await createGroup(u.flor, 'Casa', ['Flor', 'Ro'], 'Flor');
  await addExpense(u.flor, solo.id, solo.pid('Flor'), [solo.pid('Flor'), solo.pid('Ro')]);
  await addSettlement(u.flor, solo.id, solo.pid('Ro'), solo.pid('Flor'));
  await as(u.flor, `insert into participant_contacts (participant_id, alias_cbu) values ($1, 'flor.mp')`, [solo.pid('Flor')]);
  // Un grupo finalizado (tiene final_transfers, que bloquean borrar participantes).
  await as(u.flor, `select public.finalize_group($1, $2::jsonb)`, [solo.id, JSON.stringify([
    { from: solo.pid('Ro'), to: solo.pid('Flor'), currency: 'ARS', amount_cents: 299000 },
  ])]);

  soloVer = await createGroup(u.flor, 'Cumple', ['Flor', 'Barbi'], 'Flor');
  await as(u.barbi, 'select * from public.join_group($1)', [soloVer.viewer]);

  ajeno = await createGroup(u.juan, 'Fútbol', ['Juan', 'Flor'], 'Juan');
  await as(u.flor, 'select * from public.join_group($1)', [ajeno.editor]);
  ajenoExpense = await addExpense(u.flor, ajeno.id, ajeno.pid('Flor'), [ajeno.pid('Juan'), ajeno.pid('Flor')]);

  // Flor eligió "Soy Flor" en el grupo ajeno y cargó su alias ahí.
  await as(u.flor, 'select public.claim_participant($1, $2)', [ajeno.id, ajeno.pid('Flor')]);
  await as(u.flor, `insert into participant_contacts (participant_id, alias_cbu, email) values ($1, 'flor.ajeno', 'f@x.com')`, [ajeno.pid('Flor')]);
  await addSettlement(u.flor, ajeno.id, ajeno.pid('Juan'), ajeno.pid('Flor'));

  borrado = await createGroup(u.flor, 'Viejo', ['Flor', 'Juan'], 'Flor');
  await as(u.juan, 'select * from public.join_group($1)', [borrado.editor]);
  await admin('update groups set deleted_at = now() where id = $1', [borrado.id]);

  await admin(`insert into push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://push.example/flor', 'k', 'a')`, [u.flor]);
  await admin(`insert into notification_prefs (user_id, channel, event, enabled) values ($1, 'push', 'gasto_nuevo', false)`, [u.flor]);
  await admin(`update profiles set display_name = 'Flor', acquired_via = 'directo' where id = $1`, [u.flor]);
}, 60_000);

describe('permisos', () => {
  it('sin sesión no se puede llamar', async () => {
    await expect(as(null, 'select public.delete_my_data()')).rejects.toThrow();
  });

  it('nadie puede borrar los datos de otra persona: solo actúa sobre quien llama', async () => {
    const [r] = await as<{ delete_my_data: Record<string, number> }>(u.otro, 'select public.delete_my_data()');
    expect(r!.delete_my_data).toEqual({ grupos_borrados: 0, grupos_pasados: 0 });
    expect(await count('select 1 from groups')).toBe(5);
    expect(await count('select 1 from group_members where user_id = $1', [u.flor])).toBe(5);
    auditAjenoAntes = await count('select 1 from audit_log where group_id = $1', [ajeno.id]);
  });
});

describe('Flor borra sus datos', () => {
  let result: Record<string, number>;

  beforeAll(async () => {
    const [r] = await as<{ delete_my_data: Record<string, number> }>(u.flor, 'select public.delete_my_data()');
    result = r!.delete_my_data;
  });

  it('informa cuántos grupos borró y cuántos pasó', () => {
    expect(result).toEqual({ grupos_borrados: 3, grupos_pasados: 1 });
  });

  it('el grupo compartido pasa a quien "puede cargar" y no se pierde nada', async () => {
    const [g] = await admin<{ owner_id: string }>('select owner_id from groups where id = $1', [compartido.id]);
    expect(g!.owner_id).toBe(u.juan);
    const [m] = await as<{ role: string }>(u.juan, 'select role from group_members where group_id = $1 and user_id = $2', [compartido.id, u.juan]);
    expect(m!.role).toBe('owner');
    expect(await as(u.juan, 'select 1 from expenses where group_id = $1', [compartido.id])).toHaveLength(1);
    expect(await as(u.barbi, 'select 1 from expenses where group_id = $1', [compartido.id])).toHaveLength(1);
  });

  it('los grupos sin nadie con permiso de carga se borran enteros', async () => {
    for (const gid of [solo.id, soloVer.id, borrado.id]) {
      expect(await count('select 1 from groups where id = $1', [gid])).toBe(0);
      expect(await count('select 1 from participants where group_id = $1', [gid])).toBe(0);
      expect(await count('select 1 from expenses where group_id = $1', [gid])).toBe(0);
      expect(await count('select 1 from settlements where group_id = $1', [gid])).toBe(0);
      expect(await count('select 1 from final_transfers where group_id = $1', [gid])).toBe(0);
      expect(await count('select 1 from share_links where group_id = $1', [gid])).toBe(0);
      expect(await count('select 1 from audit_log where group_id = $1', [gid])).toBe(0);
    }
    expect(await count(`select 1 from participant_contacts where alias_cbu = 'flor.mp'`)).toBe(0);
    expect(await as(u.barbi, 'select 1 from groups where id = $1', [soloVer.id])).toHaveLength(0);
  });

  it('en el grupo ajeno la saca, pero los gastos del grupo quedan (son de todos)', async () => {
    expect(await count('select 1 from group_members where user_id = $1', [u.flor])).toBe(0);
    const [e] = await as<{ created_by_user: string | null }>(u.juan, 'select created_by_user from expenses where id = $1', [ajenoExpense]);
    expect(e!.created_by_user).toBeNull();
    expect(await as(u.flor, 'select 1 from groups where id = $1', [ajeno.id])).toHaveLength(0);
  });

  it('borra el alias, CBU y mail que cargó para sí en grupos ajenos', async () => {
    expect(await count('select 1 from participant_contacts where participant_id = $1', [ajeno.pid('Flor')])).toBe(0);
  });

  it('el historial del grupo ajeno no muestra ediciones que no pasaron', async () => {
    expect(await count('select 1 from audit_log where group_id = $1', [ajeno.id])).toBe(auditAjenoAntes);
  });

  it('borra sus contadores de intentos (salvo el del borrado)', async () => {
    expect(await count(`select 1 from rate_limits where key like '%' || $1 and key not like 'borrar_datos:%'`, [u.flor])).toBe(0);
  });

  it('no queda su id en ninguna columna de los grupos que siguen', async () => {
    expect(await count('select 1 from audit_log where actor_user = $1', [u.flor])).toBe(0);
    expect(await count("select 1 from audit_log where before::text like '%' || $1 || '%' or after::text like '%' || $1 || '%'", [u.flor])).toBe(0);
    expect(await count('select 1 from expenses where created_by_user = $1', [u.flor])).toBe(0);
    expect(await count('select 1 from settlements where created_by_user = $1', [u.flor])).toBe(0);
    expect(await count('select 1 from share_links where created_by = $1', [u.flor])).toBe(0);
    expect(await count('select 1 from groups where owner_id = $1 or finalized_by = $1', [u.flor])).toBe(0);
    expect(await count('select 1 from final_transfers where marked_by = $1', [u.flor])).toBe(0);
  });

  it('borra avisos, preferencias y datos del perfil', async () => {
    expect(await count('select 1 from push_subscriptions where user_id = $1', [u.flor])).toBe(0);
    expect(await count('select 1 from notification_prefs where user_id = $1', [u.flor])).toBe(0);
    const [p] = await admin<{ display_name: string | null; acquired_via: string | null }>(
      'select display_name, acquired_via from profiles where id = $1', [u.flor]);
    expect(p).toEqual({ display_name: null, acquired_via: null });
  });

  it('a los demás no les toca nada', async () => {
    expect(await count('select 1 from group_members where user_id = $1', [u.juan])).toBe(2);
    expect(await count('select 1 from group_members where user_id = $1', [u.barbi])).toBe(1);
  });

  it('después se puede borrar la cuenta (paso 2 del servidor) sin errores', async () => {
    await admin('delete from auth.users where id = $1', [u.flor]);
    expect(await count('select 1 from profiles where id = $1', [u.flor])).toBe(0);
    expect(await count('select 1 from groups')).toBe(2);
  });
});

describe('límite de intentos', () => {
  it('más de 5 por hora se frena', async () => {
    for (let i = 0; i < 4; i++) await as(u.otro, 'select public.delete_my_data()');
    await expect(as(u.otro, 'select public.delete_my_data()')).rejects.toThrow(/Demasiados intentos/);
  });
});
