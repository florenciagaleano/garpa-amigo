-- =====================================================================
-- Borrar mis datos (requisito de Google Play y Ley 25.326).
-- Se aplica a mano en el SQL Editor de Supabase (Flor).
--
-- Paso 1 (esta función, con la sesión de la persona): borra o pasa sus grupos,
--   la saca de los grupos ajenos y borra todo lo suyo.
-- Paso 2 (servidor, /api/cuenta/borrar): borra la cuenta anónima con la API de
--   administración de Supabase (auth.admin.deleteUser). Lo que quedara colgado de
--   auth.users se borra en cascada.
--
-- Grupos que creó la persona (ver GA-06 en pendientes):
--   - si hay alguien más con permiso "puede cargar", el grupo pasa a esa persona
--     (la que entró primero) para no borrarles el viaje a los demás;
--   - si no, el grupo se borra entero (gastos, pagos, links, historial).
-- =====================================================================

create or replace function public.delete_my_data()
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  g record;
  heir uuid;
  n_deleted integer := 0;
  n_transferred integer := 0;
begin
  if uid is null then raise exception 'Necesitás una sesión.' using errcode = '42501'; end if;
  perform check_rate_limit('borrar_datos:' || uid, 5, interval '1 hour');

  for g in select id, deleted_at from groups where owner_id = uid for update loop
    heir := null;
    if g.deleted_at is null then
      select m.user_id into heir
      from group_members m
      where m.group_id = g.id and m.user_id <> uid and m.role = 'editor'
      order by m.created_at, m.user_id
      limit 1;
    end if;

    if heir is null then
      -- Primero lo que apunta a participantes con ON DELETE RESTRICT.
      delete from final_transfers where group_id = g.id;
      delete from settlements where group_id = g.id;
      delete from expenses where group_id = g.id;
      delete from groups where id = g.id;
      n_deleted := n_deleted + 1;
    else
      update groups set owner_id = heir where id = g.id;
      update group_members set role = 'owner' where group_id = g.id and user_id = heir;
      n_transferred := n_transferred + 1;
    end if;
  end loop;

  -- Alias/CBU y mail que cargó en los grupos que siguen (los de la persona que eligió con "Soy X").
  delete from participant_contacts c
  using group_members m
  where m.user_id = uid and m.participant_id = c.participant_id;

  -- Rastros en grupos que siguen existiendo: se desvinculan de la cuenta.
  update expenses set created_by_user = null where created_by_user = uid;
  update settlements set created_by_user = null where created_by_user = uid;
  update final_transfers set marked_by = null where marked_by = uid;
  update groups set finalized_by = null where finalized_by = uid;
  update share_links set created_by = null where created_by = uid;

  -- Los updates de arriba disparan el historial ("X editó el pago") sin que nadie haya
  -- cambiado nada: se borran esas filas (now() es la hora de esta transacción).
  delete from audit_log where actor_user = uid and created_at = now();
  update audit_log set actor_user = null where actor_user = uid;
  -- También dentro de las fotos "antes/después" del historial.
  update audit_log
    set before = replace(before::text, uid::text, '00000000-0000-0000-0000-000000000000')::jsonb,
        after = replace(after::text, uid::text, '00000000-0000-0000-0000-000000000000')::jsonb
    where before::text like '%' || uid::text || '%' or after::text like '%' || uid::text || '%';

  delete from group_members where user_id = uid;
  delete from push_subscriptions where user_id = uid;
  delete from notification_prefs where user_id = uid;
  delete from notification_log where user_id = uid;
  -- Contadores de intentos (llevan el id en la clave); menos el de este borrado.
  delete from rate_limits where key like '%:' || uid::text and key <> 'borrar_datos:' || uid::text;
  update profiles
    set display_name = null, acquired_via = null, acquired_via_group_id = null
    where id = uid;

  return jsonb_build_object('grupos_borrados', n_deleted, 'grupos_pasados', n_transferred);
end $$;

revoke all on function public.delete_my_data() from public, anon, authenticated;
grant execute on function public.delete_my_data() to authenticated;
