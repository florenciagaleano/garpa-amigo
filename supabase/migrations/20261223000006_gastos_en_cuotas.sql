-- =====================================================================
-- Gastos en cuotas (plan aprobado por Flor el 23/12).
-- Se aplica a mano en el SQL Editor de Supabase (Flor), UNA sola vez y todo junto
-- (si se corre dos veces, falla en "add column" sin cambiar nada).
--
-- Dos columnas nuevas en expenses: cantidad de cuotas y fecha de la primera.
-- Vacías = gasto común (todos los gastos que ya existen quedan igual).
-- Las cuotas sueltas NO se guardan: la app las calcula (src/lib/calc/installments.ts).
-- El saldo no cambia: el gasto cuenta entero, como cualquier otro, así que
-- group_balances, finalize_group, group_summary y los avisos siguen iguales.
-- =====================================================================

alter table public.expenses
  add column installments smallint,
  add column first_installment_on date,
  add constraint expenses_installments_chk check (
    (installments is null and first_installment_on is null)
    or (installments between 2 and 24 and first_installment_on is not null)
  );

-- Igual que en 20261207000001_init.sql, más las dos columnas nuevas.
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
  -- Cuotas: si el pedido no trae la clave (app vieja guardada en el celular), al editar
  -- se conservan las que tenía; al crear, queda sin cuotas.
  has_inst boolean := p ? 'installments';
  inst integer := (p ->> 'installments')::integer;
  first_inst date := (p ->> 'first_installment_on')::date;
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
  if inst is not null and (inst < 2 or inst > 24) then
    raise exception 'Las cuotas tienen que ser entre 2 y 24.';
  end if;
  if (inst is null) <> (first_inst is null) then
    raise exception 'Para un gasto en cuotas hace falta la cantidad y la fecha de la primera.';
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
      installments = case when has_inst then inst else prev.installments end,
      first_installment_on = case when has_inst then first_inst else prev.first_installment_on end,
      version = prev.version + 1,
      updated_at = now()
    where id = eid;
    delete from expense_payers where expense_id = eid;
    delete from expense_splits where expense_id = eid;
  else
    insert into expenses (id, group_id, description, category, spent_on, currency, amount_cents, split_type, notes,
                          created_by_user, created_by_participant, installments, first_installment_on)
    values (eid, gid, btrim(p ->> 'description'), (p ->> 'category')::expense_category, (p ->> 'spent_on')::date,
            (p ->> 'currency')::currency_code, amount, (p ->> 'split_type')::split_type, p ->> 'notes',
            auth.uid(), my_participant(gid), inst, first_inst);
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

-- Aviso de gasto nuevo: suma la cantidad de cuotas ("…: $120.000 en 3 cuotas").
-- Igual que en 20261211000004_admin_y_avisos.sql, más 'installments'.
create or replace function public.claim_notifications(p_actor uuid, p_event text, p_ref uuid)
returns table (user_id uuid, endpoint text, p256dh text, auth text, payload jsonb)
language plpgsql security definer set search_path = public as $$
declare
  e expenses%rowtype;
  gr groups%rowtype;
  base jsonb;
  key_prefix text;
begin
  if p_event = 'gasto_nuevo' then
    select * into e from expenses x
    where x.id = p_ref and x.deleted_at is null and x.created_by_user = p_actor
      and x.created_at > now() - interval '1 day';
    if not found then return; end if;
    select * into gr from groups where id = e.group_id and deleted_at is null;
    if not found then return; end if;
    base := jsonb_build_object(
      'kind', 'gasto_nuevo', 'group_id', gr.id, 'group_name', gr.name, 'emoji', gr.emoji,
      'actor_name', coalesce((select name from participants where id = e.created_by_participant), 'Alguien'),
      'description', e.description, 'amount_cents', e.amount_cents, 'currency', e.currency,
      'installments', e.installments);
    key_prefix := 'gasto_nuevo:' || e.id;

  elsif p_event = 'grupo_finalizado' then
    select * into gr from groups
    where id = p_ref and deleted_at is null and status = 'finalizado' and finalized_by = p_actor
      and finalized_at > now() - interval '1 day';
    if not found then return; end if;
    base := jsonb_build_object('kind', 'grupo_finalizado', 'group_id', gr.id, 'group_name', gr.name, 'emoji', gr.emoji);
    -- Si se reabre y se vuelve a finalizar, es un aviso nuevo.
    key_prefix := 'grupo_finalizado:' || gr.id || ':' || extract(epoch from gr.finalized_at)::bigint;

  else
    raise exception 'Aviso desconocido.';
  end if;

  return query
  with recipients as (
    select m.user_id, m.participant_id
    from group_members m
    where m.group_id = gr.id and m.user_id <> p_actor and wants_push(m.user_id, p_event)
      and exists (select 1 from push_subscriptions s where s.user_id = m.user_id)
  ),
  logged as (
    insert into notification_log (user_id, dedup_key, channel)
    select r.user_id, key_prefix || ':' || r.user_id, 'push' from recipients r
    on conflict (dedup_key) do nothing
    returning notification_log.user_id
  )
  select s.user_id, s.endpoint, s.p256dh, s.auth,
    base || case when p_event = 'grupo_finalizado' then jsonb_build_object(
      'pays', coalesce((select jsonb_agg(jsonb_build_object('name', pt.name, 'amount_cents', t.amount_cents, 'currency', t.currency))
                        from final_transfers t join participants pt on pt.id = t.to_participant
                        where t.group_id = gr.id and t.status = 'pendiente' and t.from_participant = r.participant_id), '[]'),
      'gets', coalesce((select jsonb_agg(jsonb_build_object('name', pf.name, 'amount_cents', t.amount_cents, 'currency', t.currency))
                        from final_transfers t join participants pf on pf.id = t.from_participant
                        where t.group_id = gr.id and t.status = 'pendiente' and t.to_participant = r.participant_id), '[]'))
    else '{}'::jsonb end
  from logged l
  join recipients r on r.user_id = l.user_id
  join push_subscriptions s on s.user_id = l.user_id;
end $$;
