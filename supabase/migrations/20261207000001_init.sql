-- =====================================================================
-- Garpa Amigo — esquema inicial
-- Montos: bigint en centavos. Pesos y dólares nunca se mezclan.
-- Seguridad: RLS en TODAS las tablas; las escrituras sensibles pasan por
-- funciones SECURITY DEFINER que validan permisos a mano.
-- Los usuarios sin registrarse son usuarios ANÓNIMOS de Supabase (rol
-- `authenticated`), así que el rol `anon` (sin sesión) no accede a nada.
-- =====================================================================

-- ---------- Tipos ----------
create type public.group_type as enum ('viaje', 'salida', 'casa', 'proyecto', 'otro');
create type public.group_status as enum ('activo', 'finalizado');
create type public.currency_code as enum ('ARS', 'USD');
create type public.member_role as enum ('owner', 'editor', 'viewer');
create type public.link_kind as enum ('editor', 'viewer', 'resumen');
create type public.split_type as enum ('iguales', 'montos', 'porcentajes', 'partes');
create type public.expense_category as enum ('comida', 'transporte', 'alojamiento', 'bebida', 'entradas', 'super', 'otro');

-- Colores de personas (claves de la paleta; el tono real vive en el front).
create or replace function public.person_palette() returns text[]
language sql immutable as $$
  select array['coral','naranja','mostaza','oliva','verde_agua','petroleo',
               'azul','indigo','violeta','fucsia','rosa','pizarra']
$$;

-- Token aleatorio de 64 caracteres hex (244 bits de azar): imposible de adivinar.
create or replace function public.new_token() returns text
language sql volatile as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
$$;

-- ---------- Tablas ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 60),
  is_superadmin boolean not null default false,
  is_premium boolean not null default false,
  premium_until timestamptz,
  acquired_via text check (acquired_via in ('directo', 'link_compartido', 'demo')),
  acquired_via_group_id uuid,
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  type public.group_type not null default 'otro',
  emoji text not null default '💸' check (char_length(emoji) <= 16),
  default_currency public.currency_code not null default 'ARS',
  start_date date,
  end_date date,
  status public.group_status not null default 'activo',
  finalized_at timestamptz,
  finalized_by uuid references auth.users (id) on delete set null,
  share_contacts_with_viewers boolean not null default false,
  is_premium boolean not null default false,
  premium_kind text,
  premium_until timestamptz,
  is_demo boolean not null default false,
  owner_id uuid not null references auth.users (id) on delete cascade,
  parent_group_id uuid references public.groups (id) on delete set null, -- grupos recurrentes (futuro)
  recurrence text,                                                         -- grupos recurrentes (futuro)
  template_id uuid,                                                        -- plantillas (futuro)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (end_date is null or start_date is null or end_date >= start_date)
);

create table public.participants (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  default_shares integer not null default 1000 check (default_shares > 0),
  sort_order integer not null default 0,
  color text check (color = any (public.person_palette())),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index participants_group_name_uq on public.participants (group_id, lower(btrim(name)));
create index participants_group_idx on public.participants (group_id);

-- Datos sensibles separados para protegerlos con su propia regla.
create table public.participant_contacts (
  participant_id uuid primary key references public.participants (id) on delete cascade,
  alias_cbu text check (char_length(alias_cbu) <= 60),
  email text check (char_length(email) <= 254),
  updated_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null,
  participant_id uuid references public.participants (id) on delete set null,
  joined_via_link_id uuid,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id);

create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  kind public.link_kind not null,
  token text not null unique default public.new_token(),
  created_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  expires_at timestamptz,
  uses_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index share_links_group_idx on public.share_links (group_id);

create table public.expenses (
  id uuid primary key,                 -- lo genera el celular (sirve offline)
  group_id uuid not null references public.groups (id) on delete cascade,
  description text not null check (char_length(btrim(description)) between 1 and 80),
  category public.expense_category,
  spent_on date not null,
  currency public.currency_code not null,
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 100000000000000),
  split_type public.split_type not null,
  receipt_path text,
  notes text check (char_length(notes) <= 500),
  created_by_user uuid references auth.users (id) on delete set null,
  created_by_participant uuid references public.participants (id) on delete set null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index expenses_group_date_idx on public.expenses (group_id, spent_on desc, created_at desc) where deleted_at is null;

create table public.expense_payers (
  expense_id uuid not null references public.expenses (id) on delete cascade,
  participant_id uuid not null references public.participants (id) on delete restrict,
  amount_cents bigint not null check (amount_cents > 0),
  primary key (expense_id, participant_id)
);
create index expense_payers_participant_idx on public.expense_payers (participant_id);

create table public.expense_splits (
  expense_id uuid not null references public.expenses (id) on delete cascade,
  participant_id uuid not null references public.participants (id) on delete restrict,
  input_value bigint not null default 1 check (input_value >= 0),
  owed_cents bigint not null check (owed_cents >= 0),
  primary key (expense_id, participant_id)
);
create index expense_splits_participant_idx on public.expense_splits (participant_id);

create table public.settlements (
  id uuid primary key,                 -- lo genera el celular (sirve offline)
  group_id uuid not null references public.groups (id) on delete cascade,
  from_participant uuid not null references public.participants (id) on delete restrict,
  to_participant uuid not null references public.participants (id) on delete restrict,
  currency public.currency_code not null,
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 100000000000000),
  paid_on date not null,
  method text not null default 'transferencia',   -- futuro: efectivo, online
  external_ref text,                              -- futuro: pagos online
  note text check (char_length(note) <= 200),
  final_transfer_id uuid,
  created_by_user uuid references auth.users (id) on delete set null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (from_participant <> to_participant)
);
create index settlements_group_idx on public.settlements (group_id, paid_on);

create table public.final_transfers (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  from_participant uuid not null references public.participants (id) on delete restrict,
  to_participant uuid not null references public.participants (id) on delete restrict,
  currency public.currency_code not null,
  amount_cents bigint not null check (amount_cents > 0),
  status text not null default 'pendiente' check (status in ('pendiente', 'pagada')),
  paid_at timestamptz,
  marked_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index final_transfers_group_idx on public.final_transfers (group_id, status);

create table public.audit_log (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.groups (id) on delete cascade,
  entity text not null,
  entity_id uuid not null,
  action text not null,
  actor_user uuid,
  actor_participant uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_group_idx on public.audit_log (group_id, created_at desc);
create index audit_log_entity_idx on public.audit_log (entity_id, created_at desc);

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (key, window_start)
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create table public.notification_prefs (
  user_id uuid not null references auth.users (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  channel text not null check (channel in ('push', 'email')),
  event text not null check (event in ('gasto_nuevo', 'grupo_finalizado', 'recordatorio_deuda')),
  enabled boolean not null default true
);
create unique index notification_prefs_uq
  on public.notification_prefs (user_id, coalesce(group_id, '00000000-0000-0000-0000-000000000000'::uuid), channel, event);

create table public.notification_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  dedup_key text not null unique,
  channel text not null,
  sent_at timestamptz not null default now()
);

create table public.entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  product text not null,
  source text not null default 'manual',
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  check (user_id is not null or group_id is not null)
);

create index groups_created_idx on public.groups (created_at);
create index groups_status_idx on public.groups (status) where deleted_at is null;
create index groups_owner_idx on public.groups (owner_id);

-- ---------- Funciones de ayuda para las reglas (RLS) ----------
-- SECURITY DEFINER para no caer en recursión de RLS sobre group_members.
create or replace function public.my_role(gid uuid) returns public.member_role
language sql stable security definer set search_path = public as $$
  select m.role
  from group_members m
  join groups g on g.id = m.group_id
  where m.group_id = gid and m.user_id = auth.uid() and g.deleted_at is null
$$;

create or replace function public.is_member(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_role(gid) is not null
$$;

-- Puede cargar/modificar: dueño o editor, y el grupo tiene que estar activo.
create or replace function public.can_edit(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role(gid) in ('owner', 'editor'), false)
     and exists (select 1 from groups where id = gid and status = 'activo')
$$;

create or replace function public.is_owner(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role(gid) = 'owner', false)
$$;

create or replace function public.can_see_contacts(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case public.my_role(gid)
    when 'owner' then true
    when 'editor' then true
    when 'viewer' then (select share_contacts_with_viewers from groups where id = gid)
    else false
  end
$$;

create or replace function public.is_superadmin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_superadmin from profiles where id = auth.uid()), false)
$$;

create or replace function public.participant_group(pid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select group_id from participants where id = pid
$$;

create or replace function public.my_participant(gid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select participant_id from group_members where group_id = gid and user_id = auth.uid()
$$;

-- Límite de intentos por ventana fija. Lanza error si se supera.
create or replace function public.check_rate_limit(p_key text, p_max integer, p_window interval)
returns void language plpgsql security definer set search_path = public as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / extract(epoch from p_window)) * extract(epoch from p_window));
  c integer;
begin
  insert into rate_limits (key, window_start, count) values (p_key, w, 1)
  on conflict (key, window_start) do update set count = rate_limits.count + 1
  returning count into c;
  if c > p_max then
    raise exception 'Demasiados intentos. Probá de nuevo en un rato.' using errcode = 'P0429';
  end if;
end $$;

-- ---------- Triggers ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger groups_touch before update on public.groups for each row execute function public.touch_updated_at();
create trigger settlements_touch before update on public.settlements for each row execute function public.touch_updated_at();

-- Color al azar entre los que nadie del grupo usa (si se acaban, el menos usado).
create or replace function public.assign_participant_color() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.color is null then
    select c into new.color
    from unnest(person_palette()) as c
    left join participants p on p.group_id = new.group_id and p.color = c
    group by c
    order by count(p.id), random()
    limit 1;
  end if;
  return new;
end $$;
create trigger participants_color before insert on public.participants
  for each row execute function public.assign_participant_color();

-- Historial genérico de cambios.
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  gid uuid;
  act text;
begin
  gid := coalesce((to_jsonb(new) ->> 'group_id')::uuid, new.id);
  act := case
    when tg_op = 'INSERT' then 'crear'
    when to_jsonb(new) ? 'deleted_at' and (to_jsonb(old) ->> 'deleted_at') is null and (to_jsonb(new) ->> 'deleted_at') is not null then 'borrar'
    when to_jsonb(new) ? 'deleted_at' and (to_jsonb(old) ->> 'deleted_at') is not null and (to_jsonb(new) ->> 'deleted_at') is null then 'restaurar'
    else 'editar' end;
  insert into audit_log (group_id, entity, entity_id, action, actor_user, actor_participant, before, after)
  values (gid, tg_table_name, new.id, act, auth.uid(), my_participant(gid),
          case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new));
  return new;
end $$;
create trigger audit_groups after update on public.groups for each row execute function public.audit_row();
create trigger audit_participants after insert or update on public.participants for each row execute function public.audit_row();
create trigger audit_settlements after insert or update on public.settlements for each row execute function public.audit_row();
-- Los gastos se registran desde save_expense (incluye quién pagó y la división).

-- ---------- Funciones públicas (RPC) ----------

-- Crear grupo con sus participantes y sus links, en un solo paso.
create or replace function public.create_group(
  p_name text,
  p_type public.group_type,
  p_emoji text,
  p_default_currency public.currency_code,
  p_participants text[],
  p_my_name text default null,
  p_start date default null,
  p_end date default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  gid uuid;
  n text;
  i integer := 0;
  me uuid;
begin
  if uid is null then raise exception 'Necesitás una sesión.' using errcode = '42501'; end if;
  perform check_rate_limit('crear_grupo:' || uid, 20, interval '1 hour');
  if coalesce(array_length(p_participants, 1), 0) > 100 then
    raise exception 'Máximo 100 personas por grupo.';
  end if;

  insert into groups (name, type, emoji, default_currency, start_date, end_date, owner_id)
  values (btrim(p_name), p_type, coalesce(nullif(p_emoji, ''), '💸'), p_default_currency, p_start, p_end, uid)
  returning id into gid;

  insert into group_members (group_id, user_id, role) values (gid, uid, 'owner');

  foreach n in array coalesce(p_participants, '{}') loop
    if btrim(n) <> '' then
      insert into participants (group_id, name, sort_order) values (gid, btrim(n), i)
      on conflict do nothing;
      i := i + 1;
    end if;
  end loop;

  if p_my_name is not null and btrim(p_my_name) <> '' then
    select id into me from participants where group_id = gid and lower(btrim(name)) = lower(btrim(p_my_name));
    if me is null then
      insert into participants (group_id, name, sort_order) values (gid, btrim(p_my_name), -1) returning id into me;
    end if;
    update group_members set participant_id = me where group_id = gid and user_id = uid;
  end if;

  insert into share_links (group_id, kind, created_by) values (gid, 'editor', uid), (gid, 'viewer', uid);
  update profiles set acquired_via = coalesce(acquired_via, 'directo') where id = uid;
  return gid;
end $$;

-- Entrar a un grupo con un link. Devuelve el grupo y el permiso obtenido.
create or replace function public.join_group(p_token text)
returns table (group_id uuid, role public.member_role)
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  l share_links%rowtype;
  new_role member_role;
  cur_role member_role;
begin
  if uid is null then raise exception 'Necesitás una sesión.' using errcode = '42501'; end if;
  perform check_rate_limit('unirse:' || uid, 30, interval '1 hour');

  select * into l from share_links s
  where s.token = p_token and s.revoked_at is null and (s.expires_at is null or s.expires_at > now())
    and exists (select 1 from groups g where g.id = s.group_id and g.deleted_at is null);
  if not found or l.kind = 'resumen' then
    raise exception 'El link no es válido o fue regenerado. Pedile uno nuevo a quien te lo pasó.' using errcode = 'P0404';
  end if;

  new_role := case l.kind when 'editor' then 'editor'::member_role else 'viewer'::member_role end;
  select m.role into cur_role from group_members m where m.group_id = l.group_id and m.user_id = uid;

  if cur_role is null then
    insert into group_members (group_id, user_id, role, joined_via_link_id) values (l.group_id, uid, new_role, l.id);
    update profiles set acquired_via = coalesce(acquired_via, 'link_compartido'),
                        acquired_via_group_id = coalesce(acquired_via_group_id, l.group_id)
    where id = uid;
  elsif cur_role = 'viewer' and new_role = 'editor' then
    update group_members m set role = 'editor' where m.group_id = l.group_id and m.user_id = uid;
  else
    new_role := cur_role; -- nunca se baja un permiso
  end if;

  update share_links set uses_count = uses_count + 1 where id = l.id;
  return query select l.group_id, new_role;
end $$;

-- Vista previa del link antes de entrar: solo nombre, emoji y tipo de permiso.
create or replace function public.preview_link(p_token text)
returns table (group_name text, emoji text, kind public.link_kind)
language sql stable security definer set search_path = public as $$
  select g.name, g.emoji, s.kind
  from share_links s join groups g on g.id = s.group_id
  where s.token = p_token and s.revoked_at is null and g.deleted_at is null
    and (s.expires_at is null or s.expires_at > now()) and s.kind <> 'resumen'
$$;

-- Regenerar un link (revoca el anterior). Opcional: sacar a quienes entraron con él.
create or replace function public.regenerate_link(p_group uuid, p_kind public.link_kind, p_remove_members boolean default false)
returns text
language plpgsql security definer set search_path = public as $$
declare
  old_ids uuid[];
  t text;
begin
  if not is_owner(p_group) then raise exception 'Solo quien creó el grupo puede regenerar el link.' using errcode = '42501'; end if;
  with r as (
    update share_links set revoked_at = now()
    where group_id = p_group and kind = p_kind and revoked_at is null
    returning id
  ) select array_agg(id) into old_ids from r;
  if p_remove_members and old_ids is not null then
    delete from group_members where group_id = p_group and role <> 'owner' and joined_via_link_id = any (old_ids);
  end if;
  insert into share_links (group_id, kind, created_by) values (p_group, p_kind, auth.uid()) returning token into t;
  return t;
end $$;

-- "Soy [nombre]".
create or replace function public.claim_participant(p_group uuid, p_participant uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_member(p_group) then raise exception 'No sos parte de este grupo.' using errcode = '42501'; end if;
  if p_participant is not null and participant_group(p_participant) is distinct from p_group then
    raise exception 'Esa persona no es de este grupo.';
  end if;
  update group_members set participant_id = p_participant, last_seen_at = now()
  where group_id = p_group and user_id = auth.uid();
end $$;

-- Guardar (crear o editar) un gasto con quién pagó y cómo se divide, todo junto.
-- Idempotente: el id lo genera el celular, así que reenviar no duplica.
create or replace function public.save_expense(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  eid uuid := (p ->> 'id')::uuid;
  gid uuid := (p ->> 'group_id')::uuid;
  amount bigint := (p ->> 'amount_cents')::bigint;
  prev expenses%rowtype;
  before_snap jsonb;
  after_snap jsonb;
  bad integer;
begin
  if not can_edit(gid) then
    raise exception 'No tenés permiso para cargar gastos en este grupo.' using errcode = '42501';
  end if;
  perform check_rate_limit('gasto:' || auth.uid(), 300, interval '1 hour');

  if jsonb_array_length(coalesce(p -> 'payers', '[]')) = 0 or jsonb_array_length(coalesce(p -> 'splits', '[]')) = 0 then
    raise exception 'Falta quién pagó o entre quiénes se divide.';
  end if;
  if (select sum((x ->> 'amount_cents')::bigint) from jsonb_array_elements(p -> 'payers') x) is distinct from amount then
    raise exception 'Lo que pagó cada uno no suma el total del gasto.';
  end if;
  if (select sum((x ->> 'owed_cents')::bigint) from jsonb_array_elements(p -> 'splits') x) is distinct from amount then
    raise exception 'La división no suma el total del gasto.';
  end if;
  select count(*) into bad from (
    select (x ->> 'participant_id')::uuid pid from jsonb_array_elements(p -> 'payers') x
    union all
    select (x ->> 'participant_id')::uuid from jsonb_array_elements(p -> 'splits') x
  ) s where participant_group(s.pid) is distinct from gid;
  if bad > 0 then raise exception 'Hay personas que no son de este grupo.'; end if;

  select * into prev from expenses where id = eid for update;
  if found then
    if prev.group_id <> gid then raise exception 'Ese gasto es de otro grupo.' using errcode = '42501'; end if;
    before_snap := to_jsonb(prev)
      || jsonb_build_object('payers', (select jsonb_agg(to_jsonb(x)) from expense_payers x where expense_id = eid),
                            'splits', (select jsonb_agg(to_jsonb(x)) from expense_splits x where expense_id = eid));
    update expenses set
      description = btrim(p ->> 'description'),
      category = (p ->> 'category')::expense_category,
      spent_on = (p ->> 'spent_on')::date,
      currency = (p ->> 'currency')::currency_code,
      amount_cents = amount,
      split_type = (p ->> 'split_type')::split_type,
      notes = p ->> 'notes',
      version = prev.version + 1,
      updated_at = now()
    where id = eid;
    delete from expense_payers where expense_id = eid;
    delete from expense_splits where expense_id = eid;
  else
    insert into expenses (id, group_id, description, category, spent_on, currency, amount_cents, split_type, notes,
                          created_by_user, created_by_participant)
    values (eid, gid, btrim(p ->> 'description'), (p ->> 'category')::expense_category, (p ->> 'spent_on')::date,
            (p ->> 'currency')::currency_code, amount, (p ->> 'split_type')::split_type, p ->> 'notes',
            auth.uid(), my_participant(gid));
  end if;

  insert into expense_payers (expense_id, participant_id, amount_cents)
  select eid, (x ->> 'participant_id')::uuid, (x ->> 'amount_cents')::bigint from jsonb_array_elements(p -> 'payers') x;
  insert into expense_splits (expense_id, participant_id, input_value, owed_cents)
  select eid, (x ->> 'participant_id')::uuid, coalesce((x ->> 'input_value')::bigint, 1), (x ->> 'owed_cents')::bigint
  from jsonb_array_elements(p -> 'splits') x;

  after_snap := (select to_jsonb(e) from expenses e where id = eid)
    || jsonb_build_object('payers', p -> 'payers', 'splits', p -> 'splits');
  insert into audit_log (group_id, entity, entity_id, action, actor_user, actor_participant, before, after)
  values (gid, 'expenses', eid, case when before_snap is null then 'crear' else 'editar' end,
          auth.uid(), my_participant(gid), before_snap, after_snap);
  return eid;
end $$;

-- Borrar (lógico) o restaurar un gasto.
create or replace function public.set_expense_deleted(p_expense uuid, p_deleted boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  e expenses%rowtype;
begin
  select * into e from expenses where id = p_expense;
  if not found or not can_edit(e.group_id) then
    raise exception 'No tenés permiso para modificar este gasto.' using errcode = '42501';
  end if;
  update expenses set deleted_at = case when p_deleted then now() end, version = version + 1, updated_at = now()
  where id = p_expense;
  insert into audit_log (group_id, entity, entity_id, action, actor_user, actor_participant, before, after)
  values (e.group_id, 'expenses', e.id, case when p_deleted then 'borrar' else 'restaurar' end,
          auth.uid(), my_participant(e.group_id), to_jsonb(e), null);
end $$;

-- ---------- Permisos ----------
-- Supabase da todo por defecto a anon/authenticated: se saca y se da solo lo necesario.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant usage on schema public to authenticated;
grant usage on type public.group_type, public.group_status, public.currency_code, public.member_role,
  public.link_kind, public.split_type, public.expense_category to authenticated;

grant select on public.profiles, public.groups, public.participants, public.participant_contacts,
  public.group_members, public.share_links, public.expenses, public.expense_payers, public.expense_splits,
  public.settlements, public.final_transfers, public.audit_log, public.push_subscriptions,
  public.notification_prefs, public.entitlements to authenticated;

grant update (display_name) on public.profiles to authenticated;
grant update (name, type, emoji, default_currency, start_date, end_date, share_contacts_with_viewers)
  on public.groups to authenticated;
grant insert (id, group_id, name, default_shares, sort_order, color) on public.participants to authenticated;
grant update (name, default_shares, sort_order, archived_at) on public.participants to authenticated;
grant insert (participant_id, alias_cbu, email), update (alias_cbu, email, updated_at)
  on public.participant_contacts to authenticated;
grant delete on public.group_members to authenticated;
grant insert (id, group_id, from_participant, to_participant, currency, amount_cents, paid_on, note, created_by_user)
  on public.settlements to authenticated;
grant update (amount_cents, currency, paid_on, note, deleted_at) on public.settlements to authenticated;
grant insert, delete on public.push_subscriptions to authenticated;
grant insert, update, delete on public.notification_prefs to authenticated;

grant execute on function public.create_group(text, public.group_type, text, public.currency_code, text[], text, date, date),
  public.join_group(text), public.preview_link(text), public.regenerate_link(uuid, public.link_kind, boolean),
  public.claim_participant(uuid, uuid), public.save_expense(jsonb), public.set_expense_deleted(uuid, boolean),
  public.is_member(uuid), public.can_edit(uuid), public.my_role(uuid), public.is_owner(uuid),
  public.can_see_contacts(uuid), public.is_superadmin(), public.participant_group(uuid), public.person_palette()
  to authenticated;

-- ---------- Reglas (RLS) ----------
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.participants enable row level security;
alter table public.participant_contacts enable row level security;
alter table public.group_members enable row level security;
alter table public.share_links enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_payers enable row level security;
alter table public.expense_splits enable row level security;
alter table public.settlements enable row level security;
alter table public.final_transfers enable row level security;
alter table public.audit_log enable row level security;
alter table public.rate_limits enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_prefs enable row level security;
alter table public.notification_log enable row level security;
alter table public.entitlements enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_superadmin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy groups_select on public.groups for select to authenticated
  using (public.is_member(id) or public.is_superadmin());
create policy groups_update on public.groups for update to authenticated
  using (public.is_owner(id) and status = 'activo') with check (public.is_owner(id));

create policy participants_select on public.participants for select to authenticated
  using (public.is_member(group_id));
create policy participants_insert on public.participants for insert to authenticated
  with check (public.can_edit(group_id));
create policy participants_update on public.participants for update to authenticated
  using (public.can_edit(group_id)) with check (public.can_edit(group_id));

create policy contacts_select on public.participant_contacts for select to authenticated
  using (public.can_see_contacts(public.participant_group(participant_id)));
create policy contacts_insert on public.participant_contacts for insert to authenticated
  with check (public.can_edit(public.participant_group(participant_id)));
create policy contacts_update on public.participant_contacts for update to authenticated
  using (public.can_edit(public.participant_group(participant_id)))
  with check (public.can_edit(public.participant_group(participant_id)));

create policy members_select on public.group_members for select to authenticated
  using (public.is_member(group_id));
-- El dueño puede sacar a alguien; cualquiera puede irse. El dueño no se puede sacar.
create policy members_delete on public.group_members for delete to authenticated
  using (role <> 'owner' and (user_id = auth.uid() or public.is_owner(group_id)));

create policy links_select on public.share_links for select to authenticated
  using (public.my_role(group_id) in ('owner', 'editor'));

create policy expenses_select on public.expenses for select to authenticated
  using (public.is_member(group_id));
create policy payers_select on public.expense_payers for select to authenticated
  using (public.is_member((select group_id from public.expenses e where e.id = expense_id)));
create policy splits_select on public.expense_splits for select to authenticated
  using (public.is_member((select group_id from public.expenses e where e.id = expense_id)));

create policy settlements_select on public.settlements for select to authenticated
  using (public.is_member(group_id));
create policy settlements_insert on public.settlements for insert to authenticated
  with check (public.can_edit(group_id) and created_by_user = auth.uid()
              and public.participant_group(from_participant) = group_id
              and public.participant_group(to_participant) = group_id);
create policy settlements_update on public.settlements for update to authenticated
  using (public.can_edit(group_id)) with check (public.can_edit(group_id));

create policy final_transfers_select on public.final_transfers for select to authenticated
  using (public.is_member(group_id));

create policy audit_select on public.audit_log for select to authenticated
  using (public.is_member(group_id));

create policy push_own on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy prefs_own on public.notification_prefs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy entitlements_select on public.entitlements for select to authenticated
  using (user_id = auth.uid() or (group_id is not null and public.is_member(group_id)));

-- rate_limits y notification_log: sin políticas → nadie accede desde el navegador.
