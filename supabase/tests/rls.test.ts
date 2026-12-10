/**
 * Tests de seguridad (RLS) contra las migraciones reales, en un Postgres embebido (PGlite).
 * Simula lo mínimo de Supabase: roles anon/authenticated, auth.users y auth.uid().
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

const users = {
  flor: randomUUID(), // crea el grupo
  barbi: randomUUID(), // entra con link "solo ver"
  juan: randomUUID(), // entra con link "puede cargar"
  extrano: randomUUID(), // no tiene ningún link
};

/** Ejecuta `sql` como el usuario dado (o sin sesión si es null). */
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

/** Ejecuta como el servidor (clave secreta): solo para funciones de avisos. */
async function asService<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  await db.exec('reset role');
  await db.exec('set role service_role');
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec('reset role');
  }
}

let groupId: string;
let editorToken: string;
let viewerToken: string;
let pFlor: string;
let pBarbi: string;
let pJuan: string;

function expense(over: Record<string, unknown> = {}) {
  return {
    id: randomUUID(),
    group_id: groupId,
    description: 'Asado',
    category: 'comida',
    spent_on: '2026-12-07',
    currency: 'ARS',
    amount_cents: 900000,
    split_type: 'iguales',
    payers: [{ participant_id: pFlor, amount_cents: 900000 }],
    splits: [
      { participant_id: pFlor, input_value: 1, owed_cents: 300000 },
      { participant_id: pBarbi, input_value: 1, owed_cents: 300000 },
      { participant_id: pJuan, input_value: 1, owed_cents: 300000 },
    ],
    ...over,
  };
}

const saveExpense = (user: string, e: object) =>
  as<{ save_expense: string }>(user, 'select public.save_expense($1::jsonb)', [JSON.stringify(e)]);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_SHIM);
  const dir = join(__dirname, '..', 'migrations');
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(dir, f), 'utf8'));
  }
  for (const id of Object.values(users)) await admin('insert into auth.users (id) values ($1)', [id]);

  const [g] = await as<{ create_group: string }>(
    users.flor,
    `select public.create_group('Bariloche', 'viaje', '🏔️', 'ARS', array['Flor','Barbi','Juan'], 'Flor')`,
  );
  groupId = g!.create_group;
  const links = await as<{ kind: string; token: string }>(users.flor, 'select kind, token from share_links');
  editorToken = links.find((l) => l.kind === 'editor')!.token;
  viewerToken = links.find((l) => l.kind === 'viewer')!.token;
  const ps = await as<{ id: string; name: string }>(users.flor, 'select id, name from participants');
  pFlor = ps.find((p) => p.name === 'Flor')!.id;
  pBarbi = ps.find((p) => p.name === 'Barbi')!.id;
  pJuan = ps.find((p) => p.name === 'Juan')!.id;
  await as(users.flor, `insert into participant_contacts (participant_id, alias_cbu) values ($1, 'flor.mp')`, [pFlor]);
  await saveExpense(users.flor, expense({ description: 'Cabaña' }));

  await as(users.juan, 'select * from public.join_group($1)', [editorToken]);
  await as(users.barbi, 'select * from public.join_group($1)', [viewerToken]);
}, 60_000);

describe('crear grupo', () => {
  it('crea dueño, participantes con colores distintos y dos links largos', async () => {
    const [m] = await as<{ role: string; participant_id: string }>(
      users.flor,
      'select role, participant_id from group_members where user_id = $1',
      [users.flor],
    );
    expect(m).toEqual({ role: 'owner', participant_id: pFlor });
    const colors = await as<{ color: string }>(users.flor, 'select color from participants');
    expect(new Set(colors.map((c) => c.color)).size).toBe(3);
    expect(editorToken).toMatch(/^[0-9a-f]{64}$/);
    expect(editorToken).not.toBe(viewerToken);
  });

  it('asigna 12 colores distintos antes de repetir', async () => {
    const names = Array.from({ length: 12 }, (_, i) => `'P${i}'`).join(',');
    const [g] = await as<{ create_group: string }>(
      users.extrano,
      `select public.create_group('Colores', 'otro', '', 'ARS', array[${names}])`,
    );
    const colors = await admin<{ color: string }>('select color from participants where group_id = $1', [g!.create_group]);
    expect(new Set(colors.map((c) => c.color)).size).toBe(12);
  });
});

describe('sin link no se ve nada', () => {
  it('un extraño no ve el grupo ni sus datos', async () => {
    // Control: los datos existen (si no, el test pasaría sin probar nada).
    expect((await admin('select * from expenses where group_id = $1', [groupId])).length).toBeGreaterThan(0);
    expect((await admin('select * from expense_payers')).length).toBeGreaterThan(0);
    expect(await as(users.extrano, 'select * from expense_payers')).toEqual([]);
    expect(await as(users.extrano, 'select * from expense_splits')).toEqual([]);
    for (const t of ['groups where id = $1', 'participants where group_id = $1', 'expenses where group_id = $1',
      'group_members where group_id = $1', 'share_links where group_id = $1', 'audit_log where group_id = $1']) {
      expect(await as(users.extrano, `select * from ${t}`, [groupId])).toEqual([]);
    }
    expect(await as(users.extrano, 'select * from participant_contacts')).toEqual([]);
  });

  it('un extraño no puede cargar gastos ni personas', async () => {
    await expect(saveExpense(users.extrano, expense())).rejects.toThrow('permiso');
    await expect(
      as(users.extrano, `insert into participants (group_id, name) values ($1, 'Intruso')`, [groupId]),
    ).rejects.toThrow();
  });

  it('sin sesión (rol anon) no hay acceso a ninguna tabla', async () => {
    await expect(as(null, 'select * from groups')).rejects.toThrow(/permission denied/);
    await expect(as(null, 'select * from public.join_group($1)', [editorToken])).rejects.toThrow(/permission denied/);
  });

  it('un link inválido da un mensaje claro', async () => {
    await expect(as(users.extrano, 'select * from public.join_group($1)', ['x'.repeat(64)])).rejects.toThrow(
      'no es válido',
    );
  });
});

describe('link "puede cargar"', () => {
  it('Juan entra como editor y puede cargar un gasto', async () => {
    const [m] = await as<{ role: string }>(users.juan, 'select role from group_members where user_id = $1', [users.juan]);
    expect(m!.role).toBe('editor');
    const e = expense();
    await saveExpense(users.juan, e);
    const rows = await as(users.juan, 'select * from expenses where id = $1', [e.id]);
    expect(rows).toHaveLength(1);
  });

  it('reenviar el mismo gasto (offline) no lo duplica y queda en el historial', async () => {
    const e = expense({ description: 'Nafta' });
    await saveExpense(users.juan, e);
    await saveExpense(users.juan, { ...e, description: 'Nafta ida' });
    const rows = await as<{ description: string; version: number }>(
      users.juan, 'select description, version from expenses where id = $1', [e.id]);
    expect(rows).toEqual([{ description: 'Nafta ida', version: 2 }]);
    const payers = await as(users.juan, 'select * from expense_payers where expense_id = $1', [e.id]);
    expect(payers).toHaveLength(1);
    const hist = await as<{ action: string }>(users.juan,
      'select action from audit_log where entity_id = $1 order by id', [e.id]);
    expect(hist.map((h) => h.action)).toEqual(['crear', 'editar']);
  });

  it('rechaza gastos cuyas partes no suman el total', async () => {
    await expect(
      saveExpense(users.juan, expense({ payers: [{ participant_id: pFlor, amount_cents: 1 }] })),
    ).rejects.toThrow('no suma el total');
    await expect(
      saveExpense(users.juan, expense({
        splits: [{ participant_id: pFlor, input_value: 1, owed_cents: 1 }],
      })),
    ).rejects.toThrow('no suma el total');
  });

  it('rechaza personas de otro grupo', async () => {
    const [other] = await admin<{ id: string }>(`select id from participants where name = 'P0'`);
    await expect(
      saveExpense(users.juan, expense({
        payers: [{ participant_id: other!.id, amount_cents: 900000 }],
      })),
    ).rejects.toThrow('no son de este grupo');
  });

  it('un editor no puede mover un gasto a otro grupo', async () => {
    const e = expense();
    await saveExpense(users.juan, e);
    const [g2] = await as<{ create_group: string }>(users.juan,
      `select public.create_group('Mío', 'otro', '', 'ARS', array['Juan'], 'Juan')`);
    const [pj] = await as<{ id: string }>(users.juan, 'select id from participants where group_id = $1', [g2!.create_group]);
    await expect(saveExpense(users.juan, {
      ...e, group_id: g2!.create_group,
      payers: [{ participant_id: pj!.id, amount_cents: 900000 }],
      splits: [{ participant_id: pj!.id, input_value: 1, owed_cents: 900000 }],
    })).rejects.toThrow('otro grupo');
  });

  it('un editor ve el alias pero no puede regenerar links', async () => {
    expect(await as(users.juan, 'select alias_cbu from participant_contacts')).toEqual([{ alias_cbu: 'flor.mp' }]);
    await expect(as(users.juan, `select public.regenerate_link($1, 'editor')`, [groupId])).rejects.toThrow(
      'Solo quien creó',
    );
  });
});

describe('link "solo ver"', () => {
  it('Barbi entra como viewer y ve los gastos', async () => {
    const [m] = await as<{ role: string }>(users.barbi, 'select role from group_members where user_id = $1', [users.barbi]);
    expect(m!.role).toBe('viewer');
    expect((await as(users.barbi, 'select * from expenses where group_id = $1', [groupId])).length).toBeGreaterThan(0);
  });

  it('no puede modificar nada', async () => {
    await expect(saveExpense(users.barbi, expense())).rejects.toThrow('permiso');
    await expect(
      as(users.barbi, `insert into participants (group_id, name) values ($1, 'Otra')`, [groupId]),
    ).rejects.toThrow();
    await expect(
      as(users.barbi,
        `insert into settlements (id, group_id, from_participant, to_participant, currency, amount_cents, paid_on, created_by_user)
         values ($1, $2, $3, $4, 'ARS', 100, '2026-12-07', $5)`,
        [randomUUID(), groupId, pBarbi, pFlor, users.barbi]),
    ).rejects.toThrow();
    const [e] = await as<{ id: string }>(users.barbi, 'select id from expenses limit 1');
    await expect(as(users.barbi, 'select public.set_expense_deleted($1, true)', [e!.id])).rejects.toThrow('permiso');
    // UPDATE sin permiso: no falla pero no cambia ninguna fila.
    await as(users.barbi, `update groups set name = 'Hackeado' where id = $1`, [groupId]);
    const [g] = await admin<{ name: string }>('select name from groups where id = $1', [groupId]);
    expect(g!.name).toBe('Bariloche');
  });

  it('no ve los links ni los alias, salvo que el creador lo permita', async () => {
    expect(await as(users.barbi, 'select * from share_links')).toEqual([]);
    expect(await as(users.barbi, 'select * from participant_contacts')).toEqual([]);
    await as(users.flor, 'update groups set share_contacts_with_viewers = true where id = $1', [groupId]);
    expect(await as(users.barbi, 'select alias_cbu from participant_contacts')).toEqual([{ alias_cbu: 'flor.mp' }]);
    await as(users.flor, 'update groups set share_contacts_with_viewers = false where id = $1', [groupId]);
  });

  it('puede elegir "Soy Barbi"', async () => {
    await as(users.barbi, 'select public.claim_participant($1, $2)', [groupId, pBarbi]);
    const [m] = await as<{ participant_id: string }>(users.barbi,
      'select participant_id from group_members where user_id = $1', [users.barbi]);
    expect(m!.participant_id).toBe(pBarbi);
  });

  it('un link nunca baja el permiso, pero sí lo sube', async () => {
    const [r1] = await as<{ role: string }>(users.juan, 'select * from public.join_group($1)', [viewerToken]);
    expect(r1!.role).toBe('editor');
    const tmp = randomUUID();
    await admin('insert into auth.users (id) values ($1)', [tmp]);
    await as(tmp, 'select * from public.join_group($1)', [viewerToken]);
    const [r2] = await as<{ role: string }>(tmp, 'select * from public.join_group($1)', [editorToken]);
    expect(r2!.role).toBe('editor');
  });
});

describe('regenerar link', () => {
  it('el link viejo deja de funcionar y se puede sacar a quienes entraron con él', async () => {
    const intruso = randomUUID();
    await admin('insert into auth.users (id) values ($1)', [intruso]);
    const [g] = await as<{ create_group: string }>(users.flor,
      `select public.create_group('Casa', 'casa', '', 'ARS', array['Flor'], 'Flor')`);
    const [l] = await as<{ token: string }>(users.flor,
      `select token from share_links where group_id = $1 and kind = 'editor' and revoked_at is null`, [g!.create_group]);
    await as(intruso, 'select * from public.join_group($1)', [l!.token]);
    expect(await as(intruso, 'select id from groups where id = $1', [g!.create_group])).toHaveLength(1);

    const [n] = await as<{ regenerate_link: string }>(users.flor,
      `select public.regenerate_link($1, 'editor', true)`, [g!.create_group]);
    expect(n!.regenerate_link).not.toBe(l!.token);
    await expect(as(intruso, 'select * from public.join_group($1)', [l!.token])).rejects.toThrow('no es válido');
    expect(await as(intruso, 'select id from groups where id = $1', [g!.create_group])).toEqual([]);
  });
});

describe('grupo finalizado = solo lectura', () => {
  it('nadie puede cargar ni editar', async () => {
    const [g] = await as<{ create_group: string }>(users.flor,
      `select public.create_group('Cerrado', 'salida', '', 'ARS', array['Flor'], 'Flor')`);
    const gid = g!.create_group;
    const [p] = await as<{ id: string }>(users.flor, 'select id from participants where group_id = $1', [gid]);
    await admin(`update groups set status = 'finalizado' where id = $1`, [gid]);
    await expect(saveExpense(users.flor, {
      ...expense(), group_id: gid,
      payers: [{ participant_id: p!.id, amount_cents: 900000 }],
      splits: [{ participant_id: p!.id, input_value: 1, owed_cents: 900000 }],
    })).rejects.toThrow('permiso');
    await as(users.flor, `update groups set name = 'Otro' where id = $1`, [gid]);
    const [row] = await admin<{ name: string }>('select name from groups where id = $1', [gid]);
    expect(row!.name).toBe('Cerrado');
  });
});

describe('columnas protegidas', () => {
  it('nadie se puede hacer superadmin, premium ni cambiar el dueño', async () => {
    await expect(as(users.flor, 'update profiles set is_superadmin = true where id = $1', [users.flor]))
      .rejects.toThrow(/permission denied/);
    await expect(as(users.flor, 'update groups set is_premium = true where id = $1', [groupId]))
      .rejects.toThrow(/permission denied/);
    await expect(as(users.flor, 'update groups set owner_id = $2 where id = $1', [groupId, users.juan]))
      .rejects.toThrow(/permission denied/);
    await expect(as(users.flor, 'update groups set status = $2 where id = $1', [groupId, 'finalizado']))
      .rejects.toThrow(/permission denied/);
  });

  it('cada uno ve solo su perfil; los límites de intentos son invisibles', async () => {
    const rows = await as<{ id: string }>(users.flor, 'select id from profiles');
    expect(rows.map((r) => r.id)).toEqual([users.flor]);
    await expect(as(users.flor, 'select * from rate_limits')).rejects.toThrow(/permission denied/);
    await expect(as(users.flor, 'select public.check_rate_limit($1, 1, $2)', ['x', '1 hour']))
      .rejects.toThrow(/permission denied/);
  });

  it('la métrica viral registra por qué link llegó cada uno', async () => {
    const [p] = await admin<{ acquired_via: string; acquired_via_group_id: string }>(
      'select acquired_via, acquired_via_group_id from profiles where id = $1', [users.barbi]);
    expect(p).toEqual({ acquired_via: 'link_compartido', acquired_via_group_id: groupId });
    const [f] = await admin<{ acquired_via: string }>('select acquired_via from profiles where id = $1', [users.flor]);
    expect(f!.acquired_via).toBe('directo');
  });
});

describe('saldos calculados en la base', () => {
  it('los saldos de cada moneda suman cero y un extraño no ve nada', async () => {
    await as(users.juan,
      `insert into settlements (id, group_id, from_participant, to_participant, currency, amount_cents, paid_on, created_by_user)
       values ($1, $2, $3, $4, 'ARS', 50000, '2026-12-07', $5)`,
      [randomUUID(), groupId, pJuan, pFlor, users.juan]);
    const rows = await as<{ participant_id: string; currency: string; paid: string; owed: string; sent: string; received: string }>(
      users.barbi, 'select * from public.group_balances($1)', [groupId]);
    expect(rows.length).toBeGreaterThan(0);
    const total = rows.reduce((a, r) => a + Number(r.paid) - Number(r.owed) + Number(r.sent) - Number(r.received), 0);
    expect(total).toBe(0);
    const juan = rows.find((r) => r.participant_id === pJuan)!;
    expect(Number(juan.sent)).toBe(50000);
    expect(await as(users.extrano, 'select * from public.group_balances($1)', [groupId])).toEqual([]);
    const totals = await as<{ category: string }>(users.barbi, 'select * from public.group_totals($1)', [groupId]);
    expect(totals.map((t) => t.category)).toContain('comida');
  });

  it('los gastos borrados no cuentan', async () => {
    const before = await as<{ total: string }>(users.juan, 'select sum(total) total from public.group_totals($1)', [groupId]);
    const e = expense({ amount_cents: 300, payers: [{ participant_id: pFlor, amount_cents: 300 }],
      splits: [{ participant_id: pFlor, input_value: 1, owed_cents: 300 }] });
    await saveExpense(users.juan, e);
    await as(users.juan, 'select public.set_expense_deleted($1, true)', [e.id]);
    const after = await as<{ total: string }>(users.juan, 'select sum(total) total from public.group_totals($1)', [groupId]);
    expect(after[0]!.total).toBe(before[0]!.total);
  });
});

describe('límite de intentos', () => {
  it('bloquea crear más de 20 grupos por hora', async () => {
    const spam = randomUUID();
    await admin('insert into auth.users (id) values ($1)', [spam]);
    for (let i = 0; i < 20; i++) {
      await as(spam, `select public.create_group('G${i}', 'otro', '', 'ARS', array['A'])`);
    }
    await expect(as(spam, `select public.create_group('G21', 'otro', '', 'ARS', array['A'])`)).rejects.toThrow(
      'Demasiados intentos',
    );
  });
});

describe('ajustes del grupo', () => {
  it('solo quien lo creó cambia la moneda por defecto; quien puede cargar, no', async () => {
    await as(users.juan, `update groups set default_currency = 'USD' where id = $1`, [groupId]);
    let [g] = await admin<{ default_currency: string }>('select default_currency from groups where id = $1', [groupId]);
    expect(g!.default_currency).toBe('ARS');
    await as(users.flor, `update groups set default_currency = 'USD', start_date = '2027-01-10' where id = $1`, [groupId]);
    [g] = await admin<{ default_currency: string }>('select default_currency from groups where id = $1', [groupId]);
    expect(g!.default_currency).toBe('USD');
    await as(users.flor, `update groups set default_currency = 'ARS', start_date = null where id = $1`, [groupId]);
  });
});

describe('finalizar el grupo', () => {
  let gid: string;
  let fFlor: string, fBarbi: string, fJuan: string;
  let resumenToken: string;
  const ok = () => [
    { from: fBarbi, to: fFlor, currency: 'ARS', amount_cents: 300000 },
    { from: fJuan, to: fFlor, currency: 'ARS', amount_cents: 300000 },
  ];

  beforeAll(async () => {
    const [g] = await as<{ create_group: string }>(users.flor,
      `select public.create_group('Fin de semana', 'salida', '', 'ARS', array['Flor','Barbi','Juan'], 'Flor')`);
    gid = g!.create_group;
    const ps = await as<{ id: string; name: string }>(users.flor, 'select id, name from participants where group_id = $1', [gid]);
    fFlor = ps.find((p) => p.name === 'Flor')!.id;
    fBarbi = ps.find((p) => p.name === 'Barbi')!.id;
    fJuan = ps.find((p) => p.name === 'Juan')!.id;
    await saveExpense(users.flor, expense({
      group_id: gid,
      payers: [{ participant_id: fFlor, amount_cents: 900000 }],
      splits: [fFlor, fBarbi, fJuan].map((p) => ({ participant_id: p, input_value: 1, owed_cents: 300000 })),
    }));
    const links = await as<{ kind: string; token: string }>(users.flor, 'select kind, token from share_links where group_id = $1', [gid]);
    await as(users.juan, 'select * from public.join_group($1)', [links.find((l) => l.kind === 'editor')!.token]);
    await as(users.barbi, 'select * from public.join_group($1)', [links.find((l) => l.kind === 'viewer')!.token]);
    await as(users.barbi, 'select public.claim_participant($1, $2)', [gid, fBarbi]);
    await as(users.flor, `insert into participant_contacts (participant_id, alias_cbu) values ($1, 'flor.fin')`, [fFlor]);
  });

  it('solo quien lo creó puede finalizar', async () => {
    await expect(as(users.juan, 'select public.finalize_group($1, $2::jsonb)', [gid, JSON.stringify(ok())]))
      .rejects.toThrow('Solo quien creó');
  });

  it('rechaza transferencias que no saldan las cuentas o son raras', async () => {
    const short = [{ from: fBarbi, to: fFlor, currency: 'ARS', amount_cents: 300000 }];
    await expect(as(users.flor, 'select public.finalize_group($1, $2::jsonb)', [gid, JSON.stringify(short)]))
      .rejects.toThrow('no saldan');
    const wrongCurrency = ok().map((t) => ({ ...t, currency: 'USD' }));
    await expect(as(users.flor, 'select public.finalize_group($1, $2::jsonb)', [gid, JSON.stringify(wrongCurrency)]))
      .rejects.toThrow('no saldan');
    const negative = [...ok(), { from: fFlor, to: fJuan, currency: 'ARS', amount_cents: -5 }];
    await expect(as(users.flor, 'select public.finalize_group($1, $2::jsonb)', [gid, JSON.stringify(negative)]))
      .rejects.toThrow('no son válidas');
    const outsider = [{ from: pBarbi, to: fFlor, currency: 'ARS', amount_cents: 300000 }, ok()[1]];
    await expect(as(users.flor, 'select public.finalize_group($1, $2::jsonb)', [gid, JSON.stringify(outsider)]))
      .rejects.toThrow('no son válidas');
    const [g] = await admin<{ status: string }>('select status from groups where id = $1', [gid]);
    expect(g!.status).toBe('activo');
  });

  it('con las transferencias correctas finaliza, crea el link de resumen y bloquea cargar', async () => {
    await as(users.flor, 'select public.finalize_group($1, $2::jsonb)', [gid, JSON.stringify(ok())]);
    const [g] = await admin<{ status: string }>('select status from groups where id = $1', [gid]);
    expect(g!.status).toBe('finalizado');
    expect(await as(users.barbi, 'select status from final_transfers where group_id = $1', [gid])).toHaveLength(2);
    const links = await as<{ token: string }>(users.flor, `select token from share_links where group_id = $1 and kind = 'resumen'`, [gid]);
    expect(links).toHaveLength(1);
    resumenToken = links[0]!.token;
    await expect(saveExpense(users.flor, expense({ group_id: gid,
      payers: [{ participant_id: fFlor, amount_cents: 900000 }],
      splits: [{ participant_id: fFlor, input_value: 1, owed_cents: 900000 }] }))).rejects.toThrow('permiso');
    const acts = await admin<{ action: string }>(`select action from audit_log where entity = 'groups' and entity_id = $1`, [gid]);
    expect(acts.map((a) => a.action)).toContain('finalizar');
    await expect(as(users.flor, 'select public.finalize_group($1, $2::jsonb)', [gid, '[]'])).rejects.toThrow('ya está finalizado');
  });

  it('marcar pagada: la persona que cobra o quien puede cargar, no quien solo mira y paga', async () => {
    const [t] = await as<{ id: string }>(users.flor,
      'select id from final_transfers where group_id = $1 and from_participant = $2', [gid, fBarbi]);
    // Barbi solo puede ver y es la que paga (no la que cobra): no puede marcarla.
    await expect(as(users.barbi, 'select public.mark_final_transfer($1, true)', [t!.id])).rejects.toThrow('Solo quien cobra');
    await expect(as(users.extrano, 'select public.mark_final_transfer($1, true)', [t!.id])).rejects.toThrow('Solo quien cobra');
    // Juan puede cargar gastos: sí puede.
    await as(users.juan, 'select public.mark_final_transfer($1, true)', [t!.id]);
    const [ft] = await admin<{ status: string }>('select status from final_transfers where id = $1', [t!.id]);
    expect(ft!.status).toBe('pagada');
    const [b] = await admin<{ v: string }>(
      `select paid - owed + sent - received v from public.group_balances($1) where participant_id = $2`, [gid, fBarbi]);
    expect(Number(b!.v)).toBe(0);
    // Marcarla dos veces no duplica el pago.
    await as(users.juan, 'select public.mark_final_transfer($1, true)', [t!.id]);
    const s = await admin('select id from settlements where final_transfer_id = $1 and deleted_at is null', [t!.id]);
    expect(s).toHaveLength(1);
    // Deshacer borra el pago.
    await as(users.flor, 'select public.mark_final_transfer($1, false)', [t!.id]);
    const s2 = await admin('select id from settlements where final_transfer_id = $1 and deleted_at is null', [t!.id]);
    expect(s2).toHaveLength(0);
    await as(users.flor, 'select public.mark_final_transfer($1, true)', [t!.id]);
  });

  it('el link de resumen se ve sin sesión, sin alias salvo permiso; un token inventado no devuelve nada', async () => {
    const [r] = await as<{ group_summary: { group: { name: string }; participants: { name: string; alias: string | null }[]; transfers: { status: string }[] } }>(
      null, 'select public.group_summary($1)', [resumenToken]);
    expect(r!.group_summary.group.name).toBe('Fin de semana');
    expect(r!.group_summary.participants.map((p) => p.alias)).toEqual([null, null, null]);
    expect(r!.group_summary.transfers.map((t) => t.status).sort()).toEqual(['pagada', 'pendiente']);
    const [bad] = await as<{ group_summary: unknown }>(null, 'select public.group_summary($1)', ['0'.repeat(64)]);
    expect(bad!.group_summary).toBeNull();
    const [inj] = await as<{ group_summary: unknown }>(null, 'select public.group_summary($1)', ["' or 1=1 --"]);
    expect(inj!.group_summary).toBeNull();
    // Los links de cargar/ver no sirven como resumen.
    const [ed] = await admin<{ token: string }>(`select token from share_links where group_id = $1 and kind = 'editor'`, [gid]);
    const [notSummary] = await as<{ group_summary: unknown }>(null, 'select public.group_summary($1)', [ed!.token]);
    expect(notSummary!.group_summary).toBeNull();
  });

  it('reabrir: solo quien lo creó; descarta las pendientes y conserva lo pagado', async () => {
    await expect(as(users.juan, 'select public.reopen_group($1)', [gid])).rejects.toThrow('Solo quien creó');
    await as(users.flor, 'select public.reopen_group($1)', [gid]);
    const [g] = await admin<{ status: string }>('select status from groups where id = $1', [gid]);
    expect(g!.status).toBe('activo');
    const fts = await admin<{ status: string }>('select status from final_transfers where group_id = $1', [gid]);
    expect(fts.map((f) => f.status)).toEqual(['pagada']);
    const acts = await admin<{ action: string }>(`select action from audit_log where entity = 'groups' and entity_id = $1`, [gid]);
    expect(acts.map((a) => a.action)).toContain('reabrir');
    // Se puede volver a finalizar con lo que falta (solo Juan → Flor).
    await as(users.flor, 'select public.finalize_group($1, $2::jsonb)', [gid, JSON.stringify([ok()[1]])]);
  });
});

describe('panel /admin', () => {
  it('nadie que no sea superadmin ve las métricas', async () => {
    await expect(as(users.flor, 'select public.admin_metrics()')).rejects.toThrow('No autorizado');
    await expect(as(null, 'select public.admin_metrics()')).rejects.toThrow(/permission denied/);
  });

  it('nadie se puede hacer superadmin solo', async () => {
    await expect(as(users.flor, 'update profiles set is_superadmin = true where id = $1', [users.flor]))
      .rejects.toThrow(/permission denied/);
  });

  it('la superadmin ve las métricas sacadas de la base', async () => {
    await admin('update profiles set is_superadmin = true where id = $1', [users.flor]);
    try {
      const [r] = await as<{ m: Record<string, unknown> }>(users.flor, 'select public.admin_metrics() as m');
      const m = r!.m as { groups_per_day: unknown[]; groups_total: number; by_link: number; by_link_created_group: number; avg_people: number };
      expect(m.groups_per_day).toHaveLength(30);
      expect(m.groups_total).toBeGreaterThanOrEqual(2);
      const [byLink] = await admin<{ n: number }>(`select count(*)::int n from profiles where acquired_via = 'link_compartido'`);
      expect(m.by_link).toBe(byLink!.n);
      expect(m.by_link).toBeGreaterThanOrEqual(2); // Barbi y Juan entraron por link
      expect(m.by_link_created_group).toBeGreaterThanOrEqual(1); // Juan después creó su propio grupo
      expect(m.by_link_created_group).toBeLessThan(m.by_link); // Barbi no
      expect(Number(m.avg_people)).toBeGreaterThan(0);
    } finally {
      await admin('update profiles set is_superadmin = false where id = $1', [users.flor]);
    }
  });
});

describe('avisos', () => {
  let gid: string;
  let aFlor: string, aBarbi: string;
  const sub = (n: string) => [`https://push.example.com/${n}`, 'p256dh-' + n, 'auth-' + n, 'test'];
  const claim = (actor: string, event: string, ref: string) =>
    asService<{ user_id: string; endpoint: string; payload: Record<string, unknown> }>(
      'select * from public.claim_notifications($1, $2, $3)', [actor, event, ref]);

  beforeAll(async () => {
    const [g] = await as<{ create_group: string }>(users.flor,
      `select public.create_group('Avisos', 'salida', '', 'ARS', array['Flor','Barbi','Juan'], 'Flor')`);
    gid = g!.create_group;
    const ps = await as<{ id: string; name: string }>(users.flor, 'select id, name from participants where group_id = $1', [gid]);
    aFlor = ps.find((p) => p.name === 'Flor')!.id;
    aBarbi = ps.find((p) => p.name === 'Barbi')!.id;
    const aJuan = ps.find((p) => p.name === 'Juan')!.id;
    const links = await as<{ kind: string; token: string }>(users.flor, 'select kind, token from share_links where group_id = $1', [gid]);
    await as(users.juan, 'select * from public.join_group($1)', [links.find((l) => l.kind === 'editor')!.token]);
    await as(users.barbi, 'select * from public.join_group($1)', [links.find((l) => l.kind === 'viewer')!.token]);
    await as(users.barbi, 'select public.claim_participant($1, $2)', [gid, aBarbi]);
    await saveExpense(users.flor, expense({
      group_id: gid,
      payers: [{ participant_id: aFlor, amount_cents: 900000 }],
      splits: [aFlor, aBarbi, aJuan].map((p) => ({ participant_id: p, input_value: 1, owed_cents: 300000 })),
    }));
  });

  it('cada uno guarda su suscripción y no ve las de los demás', async () => {
    await expect(as(users.juan, 'select public.save_push_subscription($1, $2, $3, $4)', ['http://inseguro', 'a', 'b', 'x']))
      .rejects.toThrow('inválida');
    await as(users.juan, 'select public.save_push_subscription($1, $2, $3, $4)', sub('juan'));
    await as(users.barbi, 'select public.save_push_subscription($1, $2, $3, $4)', sub('barbi'));
    expect(await as(users.flor, 'select * from push_subscriptions')).toHaveLength(0);
    expect(await as(users.juan, 'select * from push_subscriptions')).toHaveLength(1);
    await expect(as(users.flor, 'select * from notification_log')).rejects.toThrow(/permission denied/);
  });

  it('elegir destinatarios es solo del servidor', async () => {
    await expect(as(users.flor, 'select * from public.claim_notifications($1, $2, $3)', [users.flor, 'gasto_nuevo', gid]))
      .rejects.toThrow(/permission denied/);
    await expect(as(users.flor, 'select * from public.claim_debt_reminders()')).rejects.toThrow(/permission denied/);
  });

  it('gasto nuevo: avisa a los demás una sola vez', async () => {
    const e = expense({ group_id: gid, description: 'Pizza', payers: [{ participant_id: aFlor, amount_cents: 900000 }],
      splits: [{ participant_id: aFlor, input_value: 1, owed_cents: 900000 }] });
    await saveExpense(users.flor, e);
    expect(await claim(users.juan, 'gasto_nuevo', e.id)).toHaveLength(0); // Juan no lo cargó
    const rows = await claim(users.flor, 'gasto_nuevo', e.id);
    expect(rows.map((r) => r.user_id).sort()).toEqual([users.barbi, users.juan].sort());
    expect(rows[0]!.payload).toMatchObject({ kind: 'gasto_nuevo', actor_name: 'Flor', description: 'Pizza', amount_cents: 900000 });
    expect(await claim(users.flor, 'gasto_nuevo', e.id)).toHaveLength(0); // no se repite
  });

  it('quien apaga un aviso no lo recibe', async () => {
    await as(users.barbi, `select public.set_notification_pref('gasto_nuevo', false)`);
    const e = expense({ group_id: gid, description: 'Helado', payers: [{ participant_id: aFlor, amount_cents: 900000 }],
      splits: [{ participant_id: aFlor, input_value: 1, owed_cents: 900000 }] });
    await saveExpense(users.flor, e);
    const rows = await claim(users.flor, 'gasto_nuevo', e.id);
    expect(rows.map((r) => r.user_id)).toEqual([users.juan]);
    await as(users.barbi, `select public.set_notification_pref('gasto_nuevo', true)`);
  });

  it('grupo finalizado: cada uno sabe cuánto tiene que pagar', async () => {
    const transfers = [
      { from: aBarbi, to: aFlor, currency: 'ARS', amount_cents: 300000 },
      { from: (await admin<{ id: string }>(`select id from participants where group_id = $1 and name = 'Juan'`, [gid]))[0]!.id,
        to: aFlor, currency: 'ARS', amount_cents: 300000 },
    ];
    await as(users.flor, 'select public.finalize_group($1, $2::jsonb)', [gid, JSON.stringify(transfers)]);
    expect(await claim(users.juan, 'grupo_finalizado', gid)).toHaveLength(0);
    const rows = await claim(users.flor, 'grupo_finalizado', gid);
    const barbi = rows.find((r) => r.user_id === users.barbi)!;
    expect(barbi.payload.pays).toEqual([{ name: 'Flor', amount_cents: 300000, currency: 'ARS' }]);
    expect(await claim(users.flor, 'grupo_finalizado', gid)).toHaveLength(0);
  });

  it('recordatorio: a los 3 días, uno solo, a quien debe', async () => {
    const remind = () => asService<{ user_id: string; payload: Record<string, unknown> }>('select * from public.claim_debt_reminders()');
    expect((await remind()).filter((r) => r.payload.group_id === gid)).toHaveLength(0); // todavía no pasaron 3 días
    await admin(`update groups set finalized_at = now() - interval '4 days' where id = $1`, [gid]);
    const rows = (await remind()).filter((r) => r.payload.group_id === gid);
    expect(rows).toHaveLength(1); // Juan no eligió quién es, así que no se sabe qué debe
    expect(rows[0]!.user_id).toBe(users.barbi);
    expect(rows[0]!.payload).toMatchObject({ to_name: 'Flor', amount_cents: 300000 });
    expect((await remind()).filter((r) => r.payload.group_id === gid)).toHaveLength(0);
  });

  it('el servidor borra suscripciones vencidas', async () => {
    await asService('select public.drop_push_subscription($1)', ['https://push.example.com/juan']);
    expect(await as(users.juan, 'select * from push_subscriptions')).toHaveLength(0);
  });
});
