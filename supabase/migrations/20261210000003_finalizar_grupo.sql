-- =====================================================================
-- Etapa 6: finalizar el grupo, marcar transferencias como pagadas,
-- reabrir y resumen de solo lectura con link.
--
-- Las transferencias mínimas se calculan en el celular (src/lib/calc/settle.ts,
-- el mismo código que muestra la pestaña Saldos). La base NO confía en ellas:
-- verifica que, si se hicieran todas, cada persona quede exactamente en cero
-- en cada moneda. Si no cierra, no finaliza.
-- =====================================================================

-- El historial distingue finalizar y reabrir de una edición común.
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  gid uuid;
  act text;
begin
  gid := coalesce((to_jsonb(new) ->> 'group_id')::uuid, new.id);
  act := case
    when tg_op = 'INSERT' then 'crear'
    when tg_table_name = 'groups' and (to_jsonb(old) ->> 'status') = 'activo' and (to_jsonb(new) ->> 'status') = 'finalizado' then 'finalizar'
    when tg_table_name = 'groups' and (to_jsonb(old) ->> 'status') = 'finalizado' and (to_jsonb(new) ->> 'status') = 'activo' then 'reabrir'
    when to_jsonb(new) ? 'deleted_at' and (to_jsonb(old) ->> 'deleted_at') is null and (to_jsonb(new) ->> 'deleted_at') is not null then 'borrar'
    when to_jsonb(new) ? 'deleted_at' and (to_jsonb(old) ->> 'deleted_at') is not null and (to_jsonb(new) ->> 'deleted_at') is null then 'restaurar'
    else 'editar' end;
  insert into audit_log (group_id, entity, entity_id, action, actor_user, actor_participant, before, after)
  values (gid, tg_table_name, new.id, act, auth.uid(), my_participant(gid),
          case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new));
  return new;
end $$;

-- Finalizar: guarda la "foto" de quién le paga a quién y deja el grupo de solo lectura.
-- p_transfers: [{"from": uuid, "to": uuid, "currency": "ARS", "amount_cents": 123}, ...]
create or replace function public.finalize_group(p_group uuid, p_transfers jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare
  bad integer;
  uid uuid := auth.uid();
begin
  if not is_owner(p_group) then
    raise exception 'Solo quien creó el grupo puede finalizarlo.' using errcode = '42501';
  end if;
  perform 1 from groups where id = p_group and status = 'activo' for update;
  if not found then raise exception 'Este grupo ya está finalizado.'; end if;
  if jsonb_typeof(coalesce(p_transfers, '[]')) <> 'array' or jsonb_array_length(coalesce(p_transfers, '[]')) > 500 then
    raise exception 'Las transferencias no son válidas.';
  end if;

  -- Transferencias recibidas, ya tipadas.
  -- (CTE en cada consulta en vez de tabla temporal: así se puede llamar dos veces en la misma transacción.)
  select count(*) into bad from (
    select (x ->> 'from')::uuid f, (x ->> 'to')::uuid t, (x ->> 'amount_cents')::bigint v
    from jsonb_array_elements(coalesce(p_transfers, '[]')) x
  ) t_in
  where v is null or v <= 0 or f is null or t is null or f = t
     or participant_group(f) is distinct from p_group or participant_group(t) is distinct from p_group;
  if bad > 0 then raise exception 'Las transferencias no son válidas.'; end if;

  -- Saldo actual (positivo = le deben) + lo que mandaría − lo que recibiría = 0 para todos.
  with t_in as (
    select (x ->> 'from')::uuid f, (x ->> 'to')::uuid t,
           (x ->> 'currency')::currency_code cur, (x ->> 'amount_cents')::bigint v
    from jsonb_array_elements(coalesce(p_transfers, '[]')) x
  )
  select count(*) into bad from (
    select pid, cur, sum(v) total from (
      select participant_id pid, currency cur, paid - owed + sent - received v from group_balances(p_group)
      union all select f, cur, v from t_in
      union all select t, cur, -v from t_in
    ) s group by pid, cur
  ) z where total <> 0;
  if bad > 0 then
    raise exception 'Las transferencias no saldan todas las cuentas. Recargá la página y probá de nuevo.';
  end if;

  delete from final_transfers where group_id = p_group and status = 'pendiente';
  insert into final_transfers (group_id, from_participant, to_participant, currency, amount_cents)
  select p_group, (x ->> 'from')::uuid, (x ->> 'to')::uuid, (x ->> 'currency')::currency_code, (x ->> 'amount_cents')::bigint
  from jsonb_array_elements(coalesce(p_transfers, '[]')) x;

  update groups set status = 'finalizado', finalized_at = now(), finalized_by = uid where id = p_group;

  -- Link de resumen de solo lectura (uno por grupo; si ya existía, se reutiliza).
  if not exists (select 1 from share_links where group_id = p_group and kind = 'resumen' and revoked_at is null) then
    insert into share_links (group_id, kind, created_by) values (p_group, 'resumen', uid);
  end if;
end $$;

-- Reabrir: vuelve a dejar cargar gastos. Las transferencias pendientes se descartan
-- (se recalculan al volver a finalizar); las ya pagadas quedan como pagos registrados.
create or replace function public.reopen_group(p_group uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_owner(p_group) then
    raise exception 'Solo quien creó el grupo puede reabrirlo.' using errcode = '42501';
  end if;
  update groups set status = 'activo', finalized_at = null, finalized_by = null
  where id = p_group and status = 'finalizado';
  if not found then raise exception 'Este grupo no está finalizado.'; end if;
  delete from final_transfers where group_id = p_group and status = 'pendiente';
end $$;

-- Marcar una transferencia del resumen como pagada (o deshacerlo).
-- Pueden: quien creó el grupo, quienes pueden cargar, o la persona que cobra.
-- Pagarla registra el pago correspondiente, así los saldos quedan en cero.
create or replace function public.mark_final_transfer(p_id uuid, p_paid boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare
  ft final_transfers%rowtype;
  role member_role;
begin
  select * into ft from final_transfers where id = p_id for update;
  if not found then raise exception 'No encontramos esa transferencia.'; end if;
  role := my_role(ft.group_id);
  if role is null or not (role in ('owner', 'editor') or my_participant(ft.group_id) = ft.to_participant) then
    raise exception 'Solo quien cobra o quien puede cargar gastos puede marcarla.' using errcode = '42501';
  end if;
  perform check_rate_limit('marcar:' || auth.uid(), 200, interval '1 hour');

  if p_paid and ft.status = 'pendiente' then
    insert into settlements (id, group_id, from_participant, to_participant, currency, amount_cents, paid_on,
                             note, final_transfer_id, created_by_user)
    values (gen_random_uuid(), ft.group_id, ft.from_participant, ft.to_participant, ft.currency, ft.amount_cents,
            (now() at time zone 'America/Argentina/Buenos_Aires')::date, 'Del resumen final', ft.id, auth.uid());
    update final_transfers set status = 'pagada', paid_at = now(), marked_by = auth.uid() where id = p_id;
  elsif not p_paid and ft.status = 'pagada' then
    update settlements set deleted_at = now() where final_transfer_id = p_id and deleted_at is null;
    update final_transfers set status = 'pendiente', paid_at = null, marked_by = null where id = p_id;
  end if;
end $$;

-- Resumen de solo lectura para el link /r/[token]. No hace falta sesión.
-- Devuelve nombres y montos; los alias solo si el grupo lo permite.
create or replace function public.group_summary(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  gid uuid;
  g groups%rowtype;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return null; end if;
  select s.group_id into gid from share_links s
  where s.token = p_token and s.kind = 'resumen' and s.revoked_at is null
    and (s.expires_at is null or s.expires_at > now());
  if gid is null then return null; end if;
  select * into g from groups where id = gid and deleted_at is null;
  if not found then return null; end if;

  return jsonb_build_object(
    'group', jsonb_build_object('name', g.name, 'emoji', g.emoji, 'status', g.status,
      'start_date', g.start_date, 'end_date', g.end_date, 'finalized_at', g.finalized_at),
    'participants', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'color', p.color,
        'alias', case when g.share_contacts_with_viewers then c.alias_cbu end) order by p.sort_order, p.created_at)
      from participants p left join participant_contacts c on c.participant_id = p.id
      where p.group_id = gid), '[]'),
    'balances', coalesce((select jsonb_agg(to_jsonb(b)) from group_balances(gid) b), '[]'),
    'totals', coalesce((select jsonb_agg(to_jsonb(t)) from group_totals(gid) t), '[]'),
    'transfers', coalesce((select jsonb_agg(jsonb_build_object('from', f.from_participant, 'to', f.to_participant,
        'currency', f.currency, 'amount_cents', f.amount_cents, 'status', f.status) order by f.currency, f.amount_cents desc)
      from final_transfers f where f.group_id = gid), '[]')
  );
end $$;

revoke all on function public.finalize_group(uuid, jsonb), public.reopen_group(uuid),
  public.mark_final_transfer(uuid, boolean), public.group_summary(text) from public;
grant execute on function public.finalize_group(uuid, jsonb), public.reopen_group(uuid),
  public.mark_final_transfer(uuid, boolean), public.group_summary(text) to authenticated;
grant execute on function public.group_summary(text) to anon;

-- Tiempo real también para las transferencias finales (marcar pagada se ve al instante).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.final_transfers;
  end if;
end $$;
