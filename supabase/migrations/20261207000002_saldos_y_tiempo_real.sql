-- =====================================================================
-- Etapa 4: saldos calculados en la base (para no bajar todos los gastos
-- de un grupo grande) y tiempo real.
-- Son SECURITY INVOKER: corren con los permisos de quien pregunta, así que
-- las reglas RLS siguen aplicando (un extraño recibe una lista vacía).
-- =====================================================================

-- Por persona y moneda: cuánto pagó, cuánto le correspondía, pagos hechos y recibidos.
create or replace function public.group_balances(gid uuid)
returns table (participant_id uuid, currency public.currency_code, paid bigint, owed bigint, sent bigint, received bigint)
language sql stable security invoker set search_path = public as $$
  with
  p as (
    select ep.participant_id pid, e.currency cur, sum(ep.amount_cents) v
    from expenses e join expense_payers ep on ep.expense_id = e.id
    where e.group_id = gid and e.deleted_at is null group by 1, 2),
  o as (
    select es.participant_id pid, e.currency cur, sum(es.owed_cents) v
    from expenses e join expense_splits es on es.expense_id = e.id
    where e.group_id = gid and e.deleted_at is null group by 1, 2),
  s as (
    select from_participant pid, currency cur, sum(amount_cents) v
    from settlements where group_id = gid and deleted_at is null group by 1, 2),
  r as (
    select to_participant pid, currency cur, sum(amount_cents) v
    from settlements where group_id = gid and deleted_at is null group by 1, 2),
  k as (
    select pid, cur from p union select pid, cur from o union
    select pid, cur from s union select pid, cur from r)
  select k.pid, k.cur,
         coalesce(p.v, 0)::bigint, coalesce(o.v, 0)::bigint,
         coalesce(s.v, 0)::bigint, coalesce(r.v, 0)::bigint
  from k
  left join p on p.pid = k.pid and p.cur = k.cur
  left join o on o.pid = k.pid and o.cur = k.cur
  left join s on s.pid = k.pid and s.cur = k.cur
  left join r on r.pid = k.pid and r.cur = k.cur
$$;

-- Total gastado por moneda y categoría.
create or replace function public.group_totals(gid uuid)
returns table (currency public.currency_code, category text, total bigint)
language sql stable security invoker set search_path = public as $$
  select currency, coalesce(category::text, 'sin_categoria'), sum(amount_cents)::bigint
  from expenses
  where group_id = gid and deleted_at is null
  group by 1, 2
$$;

grant execute on function public.group_balances(uuid), public.group_totals(uuid) to authenticated;

-- Tiempo real: avisar a los que tienen el grupo abierto cuando cambia algo.
-- Supabase Realtime respeta las reglas RLS de cada tabla.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.expenses, public.settlements, public.participants, public.groups;
  end if;
end $$;
