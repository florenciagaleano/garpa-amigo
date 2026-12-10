-- Datos de ejemplo para probar en local (Supabase CLI: `supabase db reset` lo corre solo).
-- NO correr en producción. Crea un usuario de demo y dos grupos marcados como demo:
--   · "Bariloche 2027": 5 personas, gastos en pesos y en dólares, un pago ya hecho.
--   · "Birras del viernes": 3 personas, división por porcentajes.
-- Usa las mismas funciones que la app (create_group, save_expense), así que también las valida.

create function pg_temp.pid(gid uuid, n text) returns uuid language sql as
  $$ select id from public.participants where group_id = gid and name = n $$;

-- Un gasto con un solo pagador.
create function pg_temp.gasto(
  gid uuid, descr text, cat text, dia date, cur text, total bigint, pagador text,
  tipo text, division jsonb  -- [{"n": "Flor", "v": 1, "c": 1500000}, ...] v = valor cargado, c = centavos que le tocan
) returns void language sql as $$
  select public.save_expense(jsonb_build_object(
    'id', gen_random_uuid(), 'group_id', gid, 'description', descr, 'category', cat,
    'spent_on', dia, 'currency', cur, 'amount_cents', total, 'split_type', tipo,
    'payers', jsonb_build_array(jsonb_build_object('participant_id', pg_temp.pid(gid, pagador), 'amount_cents', total)),
    'splits', (select jsonb_agg(jsonb_build_object(
                 'participant_id', pg_temp.pid(gid, d ->> 'n'),
                 'input_value', (d ->> 'v')::bigint,
                 'owed_cents', (d ->> 'c')::bigint))
               from jsonb_array_elements(division) d)
  ));
$$;

-- Partes iguales entre los nombrados (montos elegidos para que dividan justo).
create function pg_temp.iguales(nombres text[], total bigint) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('n', n, 'v', 1, 'c', total / array_length(nombres, 1))) from unnest(nombres) n
$$;

do $$
declare
  demo uuid := '00000000-0000-4000-8000-00000000de30';
  bari uuid;
  birras uuid;
  todos text[] := array['Flor', 'Barbi', 'Juan', 'Caro', 'Dani'];
begin
  insert into auth.users (id, is_anonymous) values (demo, true) on conflict (id) do nothing;
  perform set_config('request.jwt.claim.sub', demo::text, true);

  -- ---------- Bariloche ----------
  bari := public.create_group('Bariloche 2027', 'viaje', '🏔️', 'ARS', todos, 'Flor', '2027-01-10', '2027-01-17');
  perform pg_temp.gasto(bari, 'Cabaña', 'alojamiento', '2027-01-10', 'USD', 60000, 'Flor', 'iguales', pg_temp.iguales(todos, 60000));
  perform pg_temp.gasto(bari, 'Súper', 'super', '2027-01-10', 'ARS', 8500000, 'Barbi', 'iguales', pg_temp.iguales(todos, 8500000));
  perform pg_temp.gasto(bari, 'Nafta', 'transporte', '2027-01-11', 'ARS', 6000000, 'Juan', 'iguales',
    pg_temp.iguales(array['Flor', 'Juan', 'Caro'], 6000000));
  perform pg_temp.gasto(bari, 'Excursión Cerro Catedral', 'entradas', '2027-01-12', 'USD', 25000, 'Caro', 'iguales',
    pg_temp.iguales(todos, 25000));
  -- Cena por partes: Juan va con su pareja y cuenta como 2 (6 partes de $ 20.000).
  perform pg_temp.gasto(bari, 'Cena en el centro', 'comida', '2027-01-13', 'ARS', 12000000, 'Dani', 'partes',
    '[{"n":"Flor","v":1000,"c":2000000},{"n":"Barbi","v":1000,"c":2000000},{"n":"Juan","v":2000,"c":4000000},
      {"n":"Caro","v":1000,"c":2000000},{"n":"Dani","v":1000,"c":2000000}]');
  perform pg_temp.gasto(bari, 'Chocolates', 'otro', '2027-01-14', 'ARS', 1800000, 'Flor', 'iguales',
    pg_temp.iguales(array['Flor', 'Barbi'], 1800000));
  update public.participants set default_shares = 2000 where id = pg_temp.pid(bari, 'Juan');
  insert into public.participant_contacts (participant_id, alias_cbu) values
    (pg_temp.pid(bari, 'Flor'), 'flor.demo.mp'), (pg_temp.pid(bari, 'Barbi'), 'barbi.demo');
  insert into public.settlements (id, group_id, from_participant, to_participant, currency, amount_cents, paid_on, created_by_user)
  values (gen_random_uuid(), bari, pg_temp.pid(bari, 'Juan'), pg_temp.pid(bari, 'Barbi'), 'ARS', 1000000, '2027-01-15', demo);

  -- ---------- Salida ----------
  birras := public.create_group('Birras del viernes', 'salida', '🍻', 'ARS', array['Flor', 'Mica', 'Tomi'], 'Flor');
  perform pg_temp.gasto(birras, 'Bar', 'bebida', '2027-01-22', 'ARS', 4500000, 'Mica', 'iguales',
    pg_temp.iguales(array['Flor', 'Mica', 'Tomi'], 4500000));
  -- Pizza por porcentajes: 50 % Tomi, 25 % cada una de las otras (valores en centésimos de %).
  perform pg_temp.gasto(birras, 'Pizza', 'comida', '2027-01-22', 'ARS', 3000000, 'Tomi', 'porcentajes',
    '[{"n":"Flor","v":2500,"c":750000},{"n":"Mica","v":2500,"c":750000},{"n":"Tomi","v":5000,"c":1500000}]');

  update public.groups set is_demo = true where id in (bari, birras);
end $$;
