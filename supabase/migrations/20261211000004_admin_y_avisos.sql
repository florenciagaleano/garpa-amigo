-- Etapa 7: panel /admin y avisos (notificaciones push).

-- ---------- Panel /admin ----------
-- Métricas sacadas de la base. Solo para superadmin (se chequea acá adentro,
-- no alcanza con conocer la URL). No incluye grupos de ejemplo ni borrados.
create or replace function public.admin_metrics() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  result jsonb;
begin
  if not is_superadmin() then
    raise exception 'No autorizado.' using errcode = '42501';
  end if;

  with g as (
    select * from groups where not is_demo and deleted_at is null
  ),
  per_group as (
    select g.id,
      (select count(*) from participants p where p.group_id = g.id and p.archived_at is null) as people,
      (select count(*) from expenses e where e.group_id = g.id and e.deleted_at is null) as expenses
    from g
  ),
  days as (
    select d::date as day
    from generate_series((now() at time zone 'America/Argentina/Buenos_Aires')::date - 29,
                         (now() at time zone 'America/Argentina/Buenos_Aires')::date, interval '1 day') d
  ),
  by_link as (
    select p.id from profiles p where p.acquired_via = 'link_compartido'
  )
  select jsonb_build_object(
    'groups_per_day', (
      select jsonb_agg(jsonb_build_object('day', d.day, 'count',
        (select count(*) from g where (g.created_at at time zone 'America/Argentina/Buenos_Aires')::date = d.day))
        order by d.day)
      from days d),
    'groups_total', (select count(*) from g),
    'groups_active', (select count(*) from g where status = 'activo'),
    'groups_active_7d', (select count(distinct e.group_id) from expenses e join g on g.id = e.group_id
                         where e.created_at > now() - interval '7 days'),
    'groups_finalized', (select count(*) from g where status = 'finalizado'),
    'avg_people', (select coalesce(round(avg(people), 1), 0) from per_group),
    'avg_expenses', (select coalesce(round(avg(expenses), 1), 0) from per_group),
    'expenses_total', (select coalesce(sum(expenses), 0) from per_group),
    'users_total', (select count(*) from profiles where acquired_via is distinct from 'demo'),
    'users_7d', (select count(*) from profiles where acquired_via is distinct from 'demo'
                 and created_at > now() - interval '7 days'),
    'users_premium', (select count(*) from profiles where is_premium and (premium_until is null or premium_until > now())),
    'groups_premium', (select count(*) from g where is_premium and (premium_until is null or premium_until > now())),
    'by_link', (select count(*) from by_link),
    'by_link_created_group', (select count(*) from by_link b where exists (select 1 from g where g.owner_id = b.id)),
    'push_subscribers', (select count(distinct user_id) from push_subscriptions)
  ) into result;
  return result;
end $$;

-- ---------- Avisos: suscripciones y preferencias ----------
-- Guardar la suscripción push de este celular. Si el mismo celular estaba
-- asociado a otra cuenta (se borró la sesión), pasa a la cuenta actual.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Necesitás una sesión.' using errcode = '42501'; end if;
  if p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000
     or char_length(p_p256dh) > 200 or char_length(p_auth) > 100 then
    raise exception 'Suscripción inválida.';
  end if;
  perform check_rate_limit('push:' || auth.uid(), 30, interval '1 hour');
  delete from push_subscriptions where endpoint = p_endpoint;
  insert into push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 200));
end $$;

-- Prender o apagar un tipo de aviso (para todos los grupos de la persona).
create or replace function public.set_notification_pref(p_event text, p_enabled boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Necesitás una sesión.' using errcode = '42501'; end if;
  if p_event not in ('gasto_nuevo', 'grupo_finalizado', 'recordatorio_deuda') then
    raise exception 'Aviso desconocido.';
  end if;
  delete from notification_prefs where user_id = auth.uid() and group_id is null and channel = 'push' and event = p_event;
  insert into notification_prefs (user_id, group_id, channel, event, enabled)
  values (auth.uid(), null, 'push', p_event, p_enabled);
end $$;

-- ¿Quiere este aviso? Si nunca tocó la preferencia, sí (igual tiene que haber activado los avisos en el celular).
create or replace function public.wants_push(p_user uuid, p_event text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select enabled from notification_prefs
                   where user_id = p_user and group_id is null and channel = 'push' and event = p_event), true)
$$;

-- ---------- Avisos: a quién mandarlos (solo el servidor) ----------
-- Devuelve las suscripciones a las que hay que mandar un aviso por algo que
-- acaba de hacer p_actor. Anota cada aviso en notification_log: si se vuelve a
-- pedir el mismo, no devuelve nada (nunca se repite).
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
      'description', e.description, 'amount_cents', e.amount_cents, 'currency', e.currency);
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

-- Recordatorios: transferencias del resumen final que siguen pendientes 3 días
-- después de finalizar. Uno solo por transferencia, a quien tiene que pagar.
create or replace function public.claim_debt_reminders()
returns table (user_id uuid, endpoint text, p256dh text, auth text, payload jsonb)
language plpgsql security definer set search_path = public as $$
begin
  return query
  with due as (
    select t.id, t.amount_cents, t.currency, g.id as group_id, g.name as group_name, g.emoji,
           pt.name as to_name, m.user_id
    from final_transfers t
    join groups g on g.id = t.group_id
    join participants pt on pt.id = t.to_participant
    join group_members m on m.group_id = g.id and m.participant_id = t.from_participant
    where t.status = 'pendiente' and g.status = 'finalizado' and g.deleted_at is null and not g.is_demo
      and g.finalized_at < now() - interval '3 days'
      and wants_push(m.user_id, 'recordatorio_deuda')
      and exists (select 1 from push_subscriptions s where s.user_id = m.user_id)
  ),
  logged as (
    insert into notification_log (user_id, dedup_key, channel)
    select d.user_id, 'recordatorio:' || d.id || ':' || d.user_id, 'push' from due d
    on conflict (dedup_key) do nothing
    returning notification_log.dedup_key
  )
  select d.user_id, s.endpoint, s.p256dh, s.auth,
    jsonb_build_object('kind', 'recordatorio_deuda', 'group_id', d.group_id, 'group_name', d.group_name, 'emoji', d.emoji,
                       'to_name', d.to_name, 'amount_cents', d.amount_cents, 'currency', d.currency)
  from due d
  join logged l on l.dedup_key = 'recordatorio:' || d.id || ':' || d.user_id
  join push_subscriptions s on s.user_id = d.user_id;
end $$;

-- El servicio de push avisa que una suscripción ya no existe (desinstalaron, etc.).
create or replace function public.drop_push_subscription(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from push_subscriptions where endpoint = p_endpoint
$$;

-- ---------- Permisos ----------
revoke all on function public.admin_metrics(), public.save_push_subscription(text, text, text, text),
  public.set_notification_pref(text, boolean), public.wants_push(uuid, text),
  public.claim_notifications(uuid, text, uuid), public.claim_debt_reminders(),
  public.drop_push_subscription(text) from public, anon, authenticated;

grant execute on function public.admin_metrics(), public.save_push_subscription(text, text, text, text),
  public.set_notification_pref(text, boolean) to authenticated;

-- Las que eligen destinatarios solo las usa el servidor (con la clave secreta).
grant execute on function public.claim_notifications(uuid, text, uuid), public.claim_debt_reminders(),
  public.drop_push_subscription(text), public.wants_push(uuid, text) to service_role;
