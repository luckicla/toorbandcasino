-- Pruebas de supabase/schema.sql. Se ejecutan con psql -v ON_ERROR_STOP=1: cualquier fallo aborta.
-- Los usuarios se simulan con el claim request.jwt.claim.sub y `set role authenticated`.
-- En SQL de prueba, {Nombre} se sustituye por el uuid (entre comillas) del usuario de prueba.

\set ON_ERROR_STOP 1
\set VERBOSITY terse
\o /dev/null

-- ---------------------------------------------------------------------------
-- Ayudas (esquema tt, solo en la BD de pruebas)
-- ---------------------------------------------------------------------------
create schema tt;
grant usage on schema tt to anon, authenticated;
create table tt.users (name text primary key, id uuid not null);
create table tt.results (n serial primary key, msg text not null);
grant select on tt.users to anon, authenticated;

create table tt.ctx (k text primary key, v text not null);

-- {Nombre} -> uuid del usuario de prueba; [clave] -> valor guardado con tt.set (ambos entre comillas).
create function tt.sub(p text) returns text language plpgsql security definer as $$
declare r record;
begin
  for r in select name, id from tt.users loop
    p := replace(p, '{' || r.name || '}', quote_literal(r.id::text));
  end loop;
  for r in select k, v from tt.ctx loop
    p := replace(p, '[' || r.k || ']', quote_literal(r.v));
  end loop;
  return p;
end $$;

create function tt.get(p_k text) returns text language sql security definer as $$ select v from tt.ctx where k = p_k $$;
create function tt.rid(p_k text) returns uuid language sql security definer as $$ select v::uuid from tt.ctx where k = p_k $$;

create function tt.set(p_k text, p_v text) returns void language sql security definer as $$
  insert into tt.ctx (k, v) values (p_k, p_v) on conflict (k) do update set v = excluded.v
$$;

create function tt.ok(p boolean, p_msg text) returns void language plpgsql security definer as $$
begin
  if p is not true then raise exception 'FAIL - %', p_msg; end if;
  insert into tt.results (msg) values (p_msg);
end $$;

create function tt.eq(a text, b text, p_msg text) returns void language plpgsql security definer as $$
begin
  if a is distinct from b then raise exception 'FAIL - % (obtenido: %, esperado: %)', p_msg, a, b; end if;
  insert into tt.results (msg) values (p_msg);
end $$;

-- Ejecuta con el rol actual y devuelve un escalar como texto.
create function tt.q(p_sql text) returns text language plpgsql as $$
declare v text;
begin execute tt.sub(p_sql) into v; return v; end $$;

-- Ejecuta como superusuario.
create function tt.su(p_sql text) returns void language plpgsql security definer as $$
begin execute tt.sub(p_sql); end $$;
create function tt.suq(p_sql text) returns text language plpgsql security definer as $$
declare v text;
begin execute tt.sub(p_sql) into v; return v; end $$;

-- Debe fallar con un mensaje que contenga p_pattern.
create function tt.throws(p_sql text, p_pattern text, p_msg text) returns void language plpgsql as $$
declare v_failed boolean := false; v_err text;
begin
  begin
    execute tt.sub(p_sql);
  exception when others then
    v_failed := true; v_err := sqlerrm;
  end;
  if not v_failed then raise exception 'FAIL - % (no falló)', p_msg; end if;
  if v_err not ilike '%' || p_pattern || '%' then
    raise exception 'FAIL - % (error inesperado: %)', p_msg, v_err;
  end if;
  perform tt.ok(true, p_msg);
end $$;

-- Filas afectadas por un update/delete con el rol actual.
create function tt.affected(p_sql text) returns int language plpgsql as $$
declare n int;
begin execute tt.sub(p_sql); get diagnostics n = row_count; return n; end $$;

create function tt.login(p_name text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', (select id::text from tt.users where name = p_name), false);
end $$;
create function tt.logout() returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '', false); end $$;

create function tt.signup(p_name text, p_meta jsonb default null) returns uuid language plpgsql security definer as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data)
  values (v_id, v_id::text || '@users.toorband.app',
          coalesce(p_meta, jsonb_build_object('username', p_name)));
  if p_name is not null then insert into tt.users (name, id) values (p_name, v_id) on conflict do nothing; end if;
  return v_id;
end $$;

create function tt.rar(p_id text) returns text language sql security definer as $$ select public._tbc_rarity(p_id) $$;

grant execute on all functions in schema tt to anon, authenticated;

-- Sin drops exóticos aleatorios salvo en la sección de barajas (3d).
select set_config('app.test_exotic', '0', false);
select set_config('app.test_deck_exotic', '0', false);

-- ---------------------------------------------------------------------------
-- 0. Estructura: RLS, permisos, funciones
-- ---------------------------------------------------------------------------
select tt.eq(tt.q($$select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity$$),
  '0', 'RLS activado en todas las tablas de public');
select tt.eq(tt.q($$select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
  and relname in ('profiles','user_cards','user_items','loadouts','friendships','rooms','room_seats','daily_claims','user_decks','user_cosmetics')$$),
  '10', 'existen las 10 tablas base (8 del contrato + user_decks + user_cosmetics)');
select tt.eq(tt.q($$select count(*) from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon','authenticated')
    and privilege_type in ('INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER')$$),
  '0', 'anon/authenticated sin insert/update/delete/truncate en ninguna tabla');
select tt.eq(tt.q($$select count(*) from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'anon'$$), '0', 'anon sin ningún permiso sobre tablas');
select tt.eq(tt.q($$select count(*) from information_schema.role_column_grants
  where table_schema = 'public' and grantee in ('anon','authenticated')
    and privilege_type in ('INSERT','UPDATE')$$), '0', 'sin permisos de columna de escritura');
select tt.eq(tt.q($$select count(*) from information_schema.column_privileges
  where table_schema = 'public' and table_name = 'profiles' and grantee = 'authenticated'
    and column_name in ('balance','xp') and privilege_type = 'SELECT'$$), '0', 'balance/xp no legibles directamente');
select tt.eq(tt.q($$select count(*) from information_schema.column_privileges
  where table_schema = 'public' and table_name = 'rooms' and grantee = 'authenticated'
    and column_name = 'code' and privilege_type = 'SELECT'$$), '0', 'rooms.code no legible directamente');

select tt.eq(tt.q($$select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
  and p.proname in ('me','update_profile','set_avatar','claim_daily','get_profile','search_users','get_friends',
  'friend_request','friend_accept','friend_decline','friend_remove','get_shop','open_pack','get_collection',
  'buy_deck','set_deck','buy_cosmetic','set_profile_cosmetics','upgrade_card','craft_card','set_loadout','list_rooms','create_room','room_by_code','room_join','room_sync',
  'room_heartbeat','room_close','room_leave','room_settle')$$), '30', 'las 30 RPC (25 del contrato + buy_deck/set_deck + buy_cosmetic/set_profile_cosmetics + room_settle) existen');
select tt.eq(tt.q($$select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
  and p.proname in ('me','update_profile','set_avatar','claim_daily','get_profile','search_users','get_friends',
  'friend_request','friend_accept','friend_decline','friend_remove','get_shop','open_pack','get_collection',
  'buy_deck','set_deck','buy_cosmetic','set_profile_cosmetics','upgrade_card','craft_card','set_loadout','list_rooms','create_room','room_by_code','room_join','room_sync',
  'room_heartbeat','room_close','room_leave','room_settle')
  and p.prosecdef and p.prorettype = 'jsonb'::regtype
  and exists (select 1 from unnest(p.proconfig) c where c like 'search_path=public%')
  and has_function_privilege('authenticated', p.oid, 'execute')
  and not has_function_privilege('anon', p.oid, 'execute')
  and not has_function_privilege('public', p.oid, 'execute')$$),
  '30', 'RPC: security definer, search_path fijo, jsonb, solo authenticated');
select tt.eq(tt.q($$select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
  and (p.proname like '\_tbc\_%' or p.proname = 'handle_new_user')
  and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))$$),
  '0', 'funciones internas no ejecutables por clientes');
select tt.eq(tt.q($$select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
  and p.proname in ('me','claim_daily','open_pack','room_join','room_sync','room_leave','handle_new_user')
  and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')$$), '0', 'search_path fijado en funciones sensibles');

-- ---------------------------------------------------------------------------
-- 1. Registro -> perfil con 1000 Óbolos y 3 arcanos comunes
-- ---------------------------------------------------------------------------
select tt.signup('Alice');
select tt.signup('Bob');
select tt.signup('Carol');
select tt.signup('Dave');

select tt.eq(tt.suq($$select count(*) from public.profiles$$), '4', 'trigger crea un perfil por usuario');
select tt.eq(tt.suq($$select username || '/' || balance || '/' || level || '/' || xp from public.profiles where id = {Alice}$$),
  'Alice/1000/1/0', 'perfil: username tal cual, 1000 Óbolos, nivel 1, xp 0');
select tt.eq(tt.suq($$select count(*) from public.user_cards where user_id = {Alice}$$), '3', '3 arcanos de regalo');
select tt.eq(tt.suq($$select count(distinct card_id) from public.user_cards where user_id = {Alice}$$), '3', 'los 3 distintos');
select tt.eq(tt.suq($$select count(*) from public.user_cards where user_id = {Alice}
  and public._tbc_rarity(card_id) = 'comun' and level = 1 and copies = 0 and not foil$$), '3', 'los 3 comunes, nivel 1, sin copias, sin foil');
select tt.eq(tt.suq($$select (select cards from public.loadouts where user_id = {Alice}) @> (select array_agg(card_id) from public.user_cards where user_id = {Alice})
  and cardinality((select cards from public.loadouts where user_id = {Alice})) = 3$$), 'true', 'los 3 ya están en la Tirada');

-- Registros inválidos / duplicados
select tt.throws($$select tt.signup('ALICE')$$, 'ya está en uso', 'username único sin distinguir mayúsculas (trigger)');
select tt.throws($$select tt.signup('aLiCe')$$, 'ya está en uso', 'username único (otra variante)');
select tt.throws($$select tt.signup('ab')$$, '3-20', 'username demasiado corto');
select tt.throws($$select tt.signup('un_nombre_demasiado_largo')$$, '3-20', 'username demasiado largo');
select tt.throws($$select tt.signup('mal nombre')$$, '3-20', 'username con espacio');
select tt.throws($$select tt.signup('mal-nombre')$$, '3-20', 'username con guion');
select tt.throws($$select tt.signup('ñandú')$$, '3-20', 'username con caracteres no ASCII');
select tt.throws($$select tt.signup(null, '{}'::jsonb)$$, '3-20', 'sin username en metadata');
select tt.throws($$select tt.signup(null, '{"username": 123}'::jsonb)$$, '3-20', 'username no texto');
select tt.eq(tt.suq($$select count(*) from auth.users$$), '4', 'los registros fallidos no dejan usuarios huérfanos');
select tt.eq(tt.suq($$select count(*) from public.profiles$$), '4', 'ni perfiles');

-- ---------------------------------------------------------------------------
-- A partir de aquí, como cliente: rol authenticated
-- ---------------------------------------------------------------------------
set role authenticated;

-- me()
select tt.login('Alice');
select tt.eq(public.me() ->> 'username', 'Alice', 'me().username');
select tt.eq(public.me() ->> 'displayName', 'Alice', 'me().displayName cae al username');
select tt.eq(public.me() ->> 'balance', '1000', 'me().balance = 1000');
select tt.eq((public.me() -> 'avatarUrl')::text, 'null', 'me().avatarUrl null');
select tt.eq(public.me() ->> 'id', tt.q($$select {Alice}::text$$), 'me().id = auth.uid()');
select tt.eq((select string_agg(k, ',' order by k) from jsonb_object_keys(public.me()) k),
  'avatarUrl,balance,bio,cosmetics,createdAt,displayName,equippedDeck,id,level,username,xp', 'me() tiene exactamente la forma User');
select tt.ok(jsonb_typeof(public.me() -> 'createdAt') = 'number' and (public.me() ->> 'createdAt')::bigint > 1600000000000, 'createdAt en ms');

-- sin sesión
select tt.logout();
select tt.throws($$select public.me()$$, 'iniciar sesión', 'me() sin sesión falla');
select tt.throws($$select public.open_pack('moon')$$, 'iniciar sesión', 'open_pack sin sesión falla');
select tt.throws($$select public.room_join(gen_random_uuid())$$, 'iniciar sesión', 'room_join sin sesión falla');
select tt.throws($$select public.claim_daily()$$, 'iniciar sesión', 'claim_daily sin sesión falla');

-- colección inicial
select tt.login('Alice');
select tt.eq(jsonb_array_length(public.get_collection() -> 'cards')::text, '3', 'get_collection: 3 cartas');
select tt.eq((public.get_collection() -> 'items')::text, '{"polvo": 0, "glifo_mayor": 0, "glifo_menor": 0}', 'get_collection: items a 0');
select tt.eq(jsonb_array_length(public.get_collection() -> 'loadout')::text, '3', 'get_collection: loadout de 3');
select tt.eq((select string_agg(k, ',' order by k) from jsonb_object_keys(public.get_collection() -> 'cards' -> 0) k),
  'copies,foil,id,level', 'carta con forma {id,level,copies,foil}');

-- ---------------------------------------------------------------------------
-- 2. Diario (250 una vez por día en Europe/Madrid)
-- ---------------------------------------------------------------------------
select tt.login('Bob');
select tt.eq(public.claim_daily()::text, '{"amount": 250, "balance": 1250}', 'claim_daily: +250');
select tt.throws($$select public.claim_daily()$$, 'Ya has cobrado hoy', 'claim_daily repetido falla');
select tt.eq(public.me() ->> 'balance', '1250', 'el saldo no cambia tras el rechazo');
select tt.eq(tt.suq($$select day::text from public.daily_claims where user_id = {Bob}$$),
  (now() at time zone 'Europe/Madrid')::date::text, 'el día se calcula en Europe/Madrid');
select tt.su($$update public.daily_claims set day = day - 1 where user_id = {Bob}$$);
select tt.eq(public.claim_daily() ->> 'balance', '1500', 'al día siguiente se puede cobrar de nuevo');
select tt.eq(tt.suq($$select count(*) from public.daily_claims where user_id = {Bob}$$), '2', 'dos reclamaciones registradas');

-- ---------------------------------------------------------------------------
-- 3. Tienda
-- ---------------------------------------------------------------------------
select tt.login('Alice');
select tt.eq(jsonb_array_length(public.get_shop() -> 'packs')::text, '4', 'get_shop: 4 sobres');
select tt.eq(public.get_shop() ->> 'balance', '1000', 'get_shop: saldo');
select tt.eq((select string_agg(k, ',' order by k) from jsonb_object_keys(public.get_shop() -> 'packs' -> 0) k),
  'arcana,cards,desc,guarantee,id,name,odds,price', 'sobre con forma Pack (sin campos internos)');
select tt.eq((select string_agg(e ->> 'id' || ':' || (e ->> 'price') || ':' || (e ->> 'cards'), ',' order by (e ->> 'price')::int)
  from jsonb_array_elements(public.get_shop() -> 'packs') e), 'moon:150:3,star:400:4,sun:900:5,world:2000:5', 'ids, precios y nº de cartas');
select tt.eq((public.get_shop() -> 'packs' -> 0 -> 'odds')::text, '{"raro": 0.2, "comun": 0.76, "epico": 0.035, "mitico": 0.005}', 'odds de la Luna');
select tt.eq(((public.get_shop() -> 'packs') -> 2 -> 'guarantee')::text, '{"minRarity": "raro"}', 'garantía del Sol');
select tt.eq(((public.get_shop() -> 'packs') -> 3 -> 'guarantee')::text, '{"minRarity": "epico"}', 'garantía del Mundo');

-- open_pack básico
select tt.eq(public.open_pack('moon') ->> 'balance', '850', 'open_pack(moon) descuenta 150');
select tt.eq(public.me() ->> 'balance', '850', 'saldo persistido');
select tt.eq(jsonb_array_length(public.open_pack('moon') -> 'items')::text, '3', 'moon da 3 huecos');
select tt.eq(public.me() ->> 'balance', '700', 'segundo sobre: 700');
select tt.throws($$select public.open_pack('nope')$$, 'Sobre desconocido', 'sobre desconocido');
select tt.throws($$select public.open_pack(null)$$, 'Sobre desconocido', 'sobre null');

-- sin saldo: no cambia nada
select tt.su($$update public.profiles set balance = 100 where id = {Alice}$$);
select tt.eq(tt.q($$select count(*) || '/' || coalesce(sum(copies),0) from public.user_cards where user_id = {Alice}$$), tt.suq($$select count(*) || '/' || coalesce(sum(copies),0) from public.user_cards where user_id = {Alice}$$), 'lectura de colección propia coincide con superusuario');
create temp table before_cards as select * from public.get_collection() as c;
select tt.throws($$select public.open_pack('moon')$$, 'No tienes suficientes', 'open_pack sin saldo falla');
select tt.eq(public.me() ->> 'balance', '100', 'saldo intacto tras fallo');
select tt.ok((select c from before_cards) = public.get_collection(), 'colección intacta tras fallo');
drop table before_cards;

-- Invariantes durante muchos sobres (fase 1: niveles normales; fase 2: todo a nivel máximo -> polvo)
select tt.su($$update public.profiles set balance = 100000000 where id = {Alice}$$);
do $do$
declare
  v_phase int; v_pack text; i int; r jsonb; it jsonb; v_cards int; v_price bigint;
  b0 bigint; ncards0 bigint; copies0 bigint; polvo0 bigint; menor0 bigint; mayor0 bigint;
  b1 bigint; ncards1 bigint; copies1 bigint; polvo1 bigint; menor1 bigint; mayor1 bigint;
  e_new int; e_copies int; e_polvo bigint; e_menor bigint; e_mayor bigint; v_guar boolean; v_n int;
  v_packs int := 0; v_dusts int := 0; v_news int := 0; v_foils int := 0; v_arc int := 0; v_items int := 0;
  c jsonb;
begin
  perform tt.login('Alice');
  for v_phase in 1..2 loop
    if v_phase = 2 then
      perform tt.su($$update public.user_cards set level = 3 where user_id = {Alice}$$);
    end if;
    foreach v_pack in array array['moon','star','sun','world'] loop
      select (e ->> 'price')::bigint, (e ->> 'cards')::int into v_price, v_cards
        from jsonb_array_elements(public.get_shop() -> 'packs') e where e ->> 'id' = v_pack;
      for i in 1..(case when v_phase = 1 then 30 else 15 end) loop
        b0 := (public.me() ->> 'balance')::bigint;
        ncards0 := tt.q($$select count(*) from public.user_cards where user_id = {Alice}$$)::bigint;
        copies0 := tt.q($$select coalesce(sum(copies),0) from public.user_cards where user_id = {Alice}$$)::bigint;
        c := public.get_collection() -> 'items';
        polvo0 := (c ->> 'polvo')::bigint; menor0 := (c ->> 'glifo_menor')::bigint; mayor0 := (c ->> 'glifo_mayor')::bigint;

        r := public.open_pack(v_pack);
        v_packs := v_packs + 1;

        b1 := (public.me() ->> 'balance')::bigint;
        if b1 <> b0 - v_price or (r ->> 'balance')::bigint <> b1 then raise exception 'FAIL - saldo tras %: % -> % (precio %)', v_pack, b0, b1, v_price; end if;
        if jsonb_array_length(r -> 'items') <> v_cards then raise exception 'FAIL - nº de huecos de %', v_pack; end if;
        e_new := 0; e_copies := 0; e_polvo := 0; e_menor := 0; e_mayor := 0; v_guar := false;
        for it in select * from jsonb_array_elements(r -> 'items') loop
          if it ->> 'kind' = 'arcana' then
            v_arc := v_arc + 1;
            if (select string_agg(k, ',' order by k) from jsonb_object_keys(it) k) not in ('dupe,foil,id,isNew,kind', 'dupe,dust,foil,id,isNew,kind') then
              raise exception 'FAIL - forma del Item arcana: %', it;
            end if;
            if tt.rar(it ->> 'id') is null then raise exception 'FAIL - arcano desconocido %', it; end if;
            if (it ->> 'isNew')::boolean then e_new := e_new + 1; v_news := v_news + 1; end if;
            if (it ->> 'dupe')::boolean = (it ->> 'isNew')::boolean then raise exception 'FAIL - isNew/dupe incoherentes %', it; end if;
            if it ? 'dust' then
              v_dusts := v_dusts + 1;
              e_polvo := e_polvo + (it ->> 'dust')::int;
              if (it ->> 'dust')::int <> (case tt.rar(it ->> 'id') when 'comun' then 10 when 'raro' then 25 when 'epico' then 60 else 150 end) then
                raise exception 'FAIL - polvo por duplicado incorrecto %', it;
              end if;
            elsif (it ->> 'dupe')::boolean then e_copies := e_copies + 1; end if;
            if (it ->> 'foil')::boolean then
              v_foils := v_foils + 1;
              if not (select (x ->> 'foil')::boolean from jsonb_array_elements(public.get_collection() -> 'cards') x where x ->> 'id' = it ->> 'id') then
                raise exception 'FAIL - foil no aplicado a la colección %', it;
              end if;
            end if;
            if v_pack = 'sun'   and tt.rar(it ->> 'id') in ('raro','epico','mitico') then v_guar := true; end if;
            if v_pack = 'world' and tt.rar(it ->> 'id') in ('epico','mitico') then v_guar := true; end if;
          else
            v_items := v_items + 1;
            if (select string_agg(k, ',' order by k) from jsonb_object_keys(it) k) <> 'id,kind,qty' then raise exception 'FAIL - forma del Item objeto %', it; end if;
            if (it ->> 'qty')::int < 1 then raise exception 'FAIL - qty %', it; end if;
            case it ->> 'id'
              when 'polvo' then e_polvo := e_polvo + (it ->> 'qty')::int;
              when 'glifo_menor' then e_menor := e_menor + (it ->> 'qty')::int;
              when 'glifo_mayor' then e_mayor := e_mayor + (it ->> 'qty')::int;
              else raise exception 'FAIL - objeto desconocido %', it;
            end case;
          end if;
        end loop;
        if v_pack in ('sun','world') and not v_guar then raise exception 'FAIL - garantía incumplida en % : %', v_pack, r; end if;

        ncards1 := tt.q($$select count(*) from public.user_cards where user_id = {Alice}$$)::bigint;
        copies1 := tt.q($$select coalesce(sum(copies),0) from public.user_cards where user_id = {Alice}$$)::bigint;
        c := public.get_collection() -> 'items';
        polvo1 := (c ->> 'polvo')::bigint; menor1 := (c ->> 'glifo_menor')::bigint; mayor1 := (c ->> 'glifo_mayor')::bigint;
        if ncards1 - ncards0 <> e_new then raise exception 'FAIL - cartas nuevas: % vs %', ncards1 - ncards0, e_new; end if;
        if copies1 - copies0 <> e_copies then raise exception 'FAIL - copias: % vs % en %', copies1 - copies0, e_copies, r; end if;
        if polvo1 - polvo0 <> e_polvo then raise exception 'FAIL - polvo: % vs % en %', polvo1 - polvo0, e_polvo, r; end if;
        if menor1 - menor0 <> e_menor or mayor1 - mayor0 <> e_mayor then raise exception 'FAIL - glifos en %', r; end if;
      end loop;
    end loop;
  end loop;
  if v_dusts = 0 then raise exception 'FAIL - la fase 2 debería haber producido duplicados con polvo'; end if;
  if v_foils = 0 or v_news = 0 or v_items = 0 then raise exception 'FAIL - cobertura baja (foil %, nuevas %, objetos %)', v_foils, v_news, v_items; end if;
  perform tt.ok(true, format('open_pack x%s: saldo, huecos, nuevas/copias/polvo/glifos/foil coherentes (%s arcanos, %s objetos, %s foil, %s duplicados con polvo)', v_packs, v_arc, v_items, v_foils, v_dusts));
  perform tt.ok(true, 'garantías de Sol (raro+) y Mundo (épico+) cumplidas en todos los sobres');
end $do$;

-- ---------------------------------------------------------------------------
-- 3b. Distribución de la tirada (CSPRNG, odds de shared/packs.js)
-- ---------------------------------------------------------------------------
reset role;
do $do$
declare
  v_pack jsonb; v_id text; n int := 4000; i int; s jsonb; slots jsonb;
  arc int; com int; itm int; foil int; pol int; polvo_ok boolean := true; epi int;
  guar_ok int; v_cards int; v_lo int; v_hi int;
begin
  for v_pack in select * from jsonb_array_elements(public._tbc_packs()) loop
    v_id := v_pack ->> 'id';
    v_cards := (v_pack ->> 'cards')::int;
    arc := 0; com := 0; itm := 0; foil := 0; pol := 0; epi := 0; guar_ok := 0;
    v_lo := (v_pack -> 'dust' ->> 0)::int; v_hi := (v_pack -> 'dust' ->> 1)::int;
    for i in 1..n loop
      slots := public._tbc_roll_pack(v_pack);
      if jsonb_array_length(slots) <> v_cards then raise exception 'FAIL - % devuelve % huecos', v_id, jsonb_array_length(slots); end if;
      for s in select * from jsonb_array_elements(slots) loop
        if s ->> 'kind' = 'arcana' then
          arc := arc + 1;
          if public._tbc_rarity(s ->> 'id') = 'comun' then com := com + 1; end if;
          if public._tbc_rarity(s ->> 'id') in ('epico','mitico') then epi := epi + 1; end if;
          if (s ->> 'foil')::boolean then foil := foil + 1; end if;
        else
          itm := itm + 1;
          if s ->> 'id' = 'polvo' then
            pol := pol + 1;
            if (s ->> 'qty')::int not between v_lo and v_hi then polvo_ok := false; end if;
          elsif (s ->> 'qty')::int <> 1 then polvo_ok := false;
          end if;
        end if;
      end loop;
      if v_pack -> 'guarantee' <> 'null'::jsonb then
        if exists (select 1 from jsonb_array_elements(slots) e where e ->> 'kind' = 'arcana'
            and public._tbc_rarity(e ->> 'id') = any (case v_pack -> 'guarantee' ->> 'minRarity'
                  when 'raro' then array['raro','epico','mitico'] else array['epico','mitico'] end)) then
          guar_ok := guar_ok + 1;
        end if;
      end if;
    end loop;
    if not polvo_ok then raise exception 'FAIL - cantidades de objetos fuera de rango en %', v_id; end if;
    if abs(foil::float / arc - 0.04) > 0.012 then raise exception 'FAIL - foil % / % en %', foil, arc, v_id; end if;
    if abs(itm::float / (n * v_cards) - (v_pack ->> 'itemChance')::float * (case when v_pack -> 'guarantee' <> 'null'::jsonb then (v_cards - 1)::float / v_cards else 1 end)) > 0.02 then
      raise exception 'FAIL - proporción de objetos % / % en %', itm, n * v_cards, v_id;
    end if;
    if abs(pol::float / itm - 0.70) > 0.07 then raise exception 'FAIL - proporción de polvo % / % en %', pol, itm, v_id; end if;
    if v_pack -> 'guarantee' <> 'null'::jsonb and guar_ok <> n then raise exception 'FAIL - garantía % / % en %', guar_ok, n, v_id; end if;
    if v_id = 'moon' then
      if abs(com::float / arc - 0.76) > 0.03 then raise exception 'FAIL - comunes de moon % / %', com, arc; end if;
    elsif v_id = 'star' then
      if abs(com::float / arc - 0.58) > 0.03 or abs(epi::float / arc - 0.12) > 0.03 then raise exception 'FAIL - odds de star (% / % / %)', com, epi, arc; end if;
    end if;
    perform tt.ok(true, format('distribución de %s sobre %s tiradas: foil %s%%, objetos %s%%, comunes %s%%',
      v_id, n, round(100.0 * foil / arc, 1), round(100.0 * itm / (n * v_cards), 1), round(100.0 * com / arc, 1)));
  end loop;
end $do$;
set role authenticated;

-- ---------------------------------------------------------------------------
-- 3c. Regla de duplicados (función interna, probada como superusuario)
-- ---------------------------------------------------------------------------
reset role;
select tt.eq(tt.suq($$select (public._tbc_grant_card({Dave}, 'fool', false))::text$$),
  '{"id": "fool", "dupe": false, "foil": false, "kind": "arcana", "isNew": true}', 'grant: carta nueva -> isNew');
select tt.eq(tt.suq($$select (public._tbc_grant_card({Dave}, 'fool', false))::text$$),
  '{"id": "fool", "dupe": true, "foil": false, "kind": "arcana", "isNew": false}', 'grant: duplicado -> copia (sin dust)');
select tt.eq(tt.suq($$select level || '/' || copies from public.user_cards where user_id = {Dave} and card_id = 'fool'$$), '1/1', 'copies = 1');
select tt.su($$update public.user_cards set level = 3, copies = 0 where user_id = {Dave} and card_id = 'fool'$$);
select tt.eq(tt.suq($$select (public._tbc_grant_card({Dave}, 'fool', false))::text$$),
  '{"id": "fool", "dupe": true, "dust": 150, "foil": false, "kind": "arcana", "isNew": false}', 'grant: nivel máx. mítico -> dust 150');
select tt.eq(tt.suq($$select qty from public.user_items where user_id = {Dave} and item_id = 'polvo'$$), '150', 'polvo +150');
select tt.eq(tt.suq($$select copies from public.user_cards where user_id = {Dave} and card_id = 'fool'$$), '0', 'a nivel máx. no suma copias');
select tt.su($$select public._tbc_grant_card({Dave}, 'emperor', false)$$);
select tt.su($$select public._tbc_grant_card({Dave}, 'magician', false)$$);
select tt.su($$select public._tbc_grant_card({Dave}, 'hermit', false)$$);
select tt.su($$update public.user_cards set level = 3 where user_id = {Dave} and card_id in ('emperor','magician','hermit')$$);
select tt.eq(tt.suq($$select public._tbc_grant_card({Dave}, 'emperor', false) ->> 'dust'$$), '25', 'dust raro = 25');
select tt.eq(tt.suq($$select public._tbc_grant_card({Dave}, 'magician', false) ->> 'dust'$$), '60', 'dust épico = 60');
select tt.eq(tt.suq($$select public._tbc_grant_card({Dave}, 'hermit', false) ->> 'dust'$$), '10', 'dust común = 10');
select tt.eq(tt.suq($$select qty from public.user_items where user_id = {Dave} and item_id = 'polvo'$$), '245', 'polvo acumulado 150+25+60+10');
select tt.su($$select public._tbc_grant_card({Dave}, 'sun', false)$$);
select tt.su($$select public._tbc_grant_card({Dave}, 'sun', true)$$);
select tt.eq(tt.suq($$select foil::text from public.user_cards where user_id = {Dave} and card_id = 'sun'$$), 'true', 'un duplicado foil convierte la carta en foil');
select tt.su($$select public._tbc_grant_card({Dave}, 'sun', false)$$);
select tt.eq(tt.suq($$select foil::text from public.user_cards where user_id = {Dave} and card_id = 'sun'$$), 'true', 'el foil no se pierde');
select tt.throws($$select public._tbc_grant_card({Dave}, 'nope', false)$$, 'desconocido', 'grant con arcano inexistente falla');
select tt.throws($$insert into public.user_cards (user_id, card_id) values ({Dave}, 'nope')$$, 'check', 'CHECK: card_id inexistente');
select tt.throws($$insert into public.user_cards (user_id, card_id, level) values ({Dave}, 'death', 4)$$, 'check', 'CHECK: nivel > 3');
select tt.throws($$update public.profiles set balance = -1 where id = {Dave}$$, 'check', 'CHECK: saldo negativo');
set role authenticated;

-- ---------------------------------------------------------------------------
-- 3d. Barajas (skins): catálogo, compra, equipar, sobres exóticos
-- ---------------------------------------------------------------------------
reset role;
select tt.eq(tt.suq($$select count(*) from jsonb_array_elements(public._tbc_decks()) e$$), '21', 'catálogo: 21 barajas (20 + grabado)');
select tt.eq(tt.suq($$select count(*) from jsonb_array_elements(public._tbc_decks()) e where (e ->> 'price')::int > 0$$), '20', 'catálogo: 20 de pago');
select tt.eq(tt.suq($$select (e ->> 'price') from jsonb_array_elements(public._tbc_decks()) e where e ->> 'id' = 'grabado'$$), '0', 'grabado es gratuita');
select tt.eq(tt.suq($$select min((e ->> 'price')::int) || '-' || max((e ->> 'price')::int) from jsonb_array_elements(public._tbc_decks()) e where (e ->> 'price')::int > 0$$), '300-3000', 'precios 300-3000');
select tt.eq(tt.suq($$select public._tbc_exotic_odds()::text$$), '{"sun": 0.015, "moon": 0.003, "star": 0.008, "world": 0.03}', 'odds exóticas iguales a EXOTIC_ODDS');
select tt.eq(tt.suq($$select count(*) from pg_class where oid = 'public.user_decks'::regclass and relrowsecurity$$), '1', 'user_decks con RLS');
select tt.eq(tt.suq($$select count(*) from information_schema.role_table_grants where table_schema = 'public' and table_name = 'user_decks' and grantee in ('anon','authenticated') and privilege_type <> 'SELECT'$$), '0', 'user_decks: solo select para clientes');
select tt.throws($$insert into public.user_decks (user_id, deck_id, exotic) values ({Dave}, 'nope', false)$$, 'check', 'CHECK: deck_id inexistente');
select tt.throws($$update public.profiles set equipped_deck = 'nope' where id = {Dave}$$, 'check', 'CHECK: equipped_deck inexistente');
set role authenticated;

select tt.login('Carol');
select tt.eq(jsonb_array_length(public.get_shop() -> 'decks')::text, '21', 'get_shop: 21 barajas');
select tt.eq((select string_agg(k, ',' order by k) from jsonb_object_keys(public.get_shop() -> 'decks' -> 1) k),
  'desc,exoticName,exoticOwned,id,name,owned,price,theme', 'baraja de la tienda con forma Deck+owned+exoticOwned');
select tt.eq((public.get_shop() -> 'decks' -> 0 ->> 'id') || ':' || (public.get_shop() -> 'decks' -> 0 ->> 'owned') || ':' || (public.get_shop() -> 'decks' -> 0 ->> 'exoticOwned'), 'grabado:true:false', 'grabado poseída desde el inicio');
select tt.eq(tt.q($$select count(*) from jsonb_array_elements(public.get_shop() -> 'decks') e where (e ->> 'owned')::boolean$$), '1', 'solo grabado poseída al inicio');
select tt.eq((public.get_collection() -> 'decks')::text, '[{"id": "grabado", "exotic": false}]', 'get_collection: decks inicial');
select tt.eq((public.get_collection() -> 'equippedDeck')::text, '{"id": "grabado", "exotic": false}', 'get_collection: equippedDeck inicial');
select tt.eq((public.me() -> 'equippedDeck')::text, '{"id": "grabado", "exotic": false}', 'me(): equippedDeck inicial');

-- compra
select tt.throws($$select public.buy_deck('nope')$$, 'Baraja desconocida', 'buy_deck: desconocida');
select tt.throws($$select public.buy_deck(null)$$, 'Baraja desconocida', 'buy_deck: null');
select tt.throws($$select public.buy_deck('grabado')$$, 'gratuita', 'buy_deck: la gratuita no se compra');
select tt.su($$update public.profiles set balance = 1000 where id = {Carol}$$);
select tt.throws($$select public.buy_deck('deco')$$, 'No tienes suficientes', 'buy_deck: saldo insuficiente');
select tt.eq(public.me() ->> 'balance', '1000', 'buy_deck fallido no cobra');
select tt.eq(public.buy_deck('talavera') ->> 'balance', '700', 'buy_deck(talavera) descuenta 300');
select tt.eq(public.me() ->> 'balance', '700', 'saldo tras comprar');
select tt.eq((select (e ->> 'owned') from jsonb_array_elements(public.buy_deck('marselles') -> 'decks') e where e ->> 'id' = 'marselles'), 'true', 'buy_deck devuelve decks con owned');
select tt.eq(public.me() ->> 'balance', '250', 'saldo tras segunda compra (450)');
select tt.throws($$select public.buy_deck('talavera')$$, 'Ya tienes', 'buy_deck: no se compra dos veces');
select tt.eq(public.me() ->> 'balance', '250', 'compra repetida no cobra');
select tt.throws($$select public.buy_deck('minimal')$$, 'No tienes suficientes', 'buy_deck: saldo justo insuficiente (500 > 250)');
select tt.eq((public.get_collection() -> 'decks')::text, '[{"id": "grabado", "exotic": false}, {"id": "marselles", "exotic": false}, {"id": "talavera", "exotic": false}]', 'get_collection: decks tras comprar');

-- equipar
select tt.eq(public.set_deck('talavera', false)::text, '{"equippedDeck": {"id": "talavera", "exotic": false}}', 'set_deck: propia');
select tt.eq((public.me() -> 'equippedDeck')::text, '{"id": "talavera", "exotic": false}', 'me(): equippedDeck actualizado');
select tt.eq((public.get_collection() -> 'equippedDeck')::text, '{"id": "talavera", "exotic": false}', 'get_collection: equippedDeck actualizado');
select tt.eq(public.set_deck('grabado')::text, '{"equippedDeck": {"id": "grabado", "exotic": false}}', 'set_deck: grabado siempre (p_exotic por defecto)');
select tt.throws($$select public.set_deck('minimal', false)$$, 'No posees', 'set_deck: no la tienes');
select tt.throws($$select public.set_deck('talavera', true)$$, 'No posees', 'set_deck: exótica no poseída');
select tt.throws($$select public.set_deck('grabado', true)$$, 'No posees', 'set_deck: grabado exótica no poseída');
select tt.throws($$select public.set_deck('nope', false)$$, 'Baraja desconocida', 'set_deck: desconocida');
select tt.eq((public.me() -> 'equippedDeck')::text, '{"id": "grabado", "exotic": false}', 'set_deck fallido no cambia la baraja');
-- la baraja ajena no se equipa y la de Carol no se ve en otros usuarios
select tt.login('Bob');
select tt.throws($$select public.set_deck('talavera', false)$$, 'No posees', 'set_deck: la baraja de otro usuario no es mía');
select tt.eq((public.get_collection() -> 'decks')::text, '[{"id": "grabado", "exotic": false}]', 'la compra de Carol no afecta a Bob');
select tt.eq(tt.q($$select count(*) from public.user_decks$$), '0', 'RLS: user_decks no muestra las de otros');
select tt.login('Carol');
select tt.eq(tt.q($$select count(*) from public.user_decks$$), '2', 'RLS: veo mis user_decks');
select tt.throws($$insert into public.user_decks (user_id, deck_id, exotic) values ({Carol}, 'deco', false)$$, 'permission denied', 'insert directo en user_decks denegado');
-- caja de baraja: exótica forzada
select tt.su($$update public.profiles set balance = balance + 500 where id = {Carol}$$);
select set_config('app.test_deck_exotic', '1', false);
select tt.eq((public.buy_deck('minimal') -> 'deck')::text, '{"id": "minimal", "exotic": true}', 'buy_deck: caja con exótica (forzada)');
select set_config('app.test_deck_exotic', '0', false);
select tt.eq(tt.q($$select count(*) from public.user_decks where deck_id = 'minimal'$$), '2', 'caja exótica: normal + exótica');
select tt.eq(public.set_deck('minimal', true)::text, '{"equippedDeck": {"id": "minimal", "exotic": true}}', 'set_deck: exótica de caja equipable');
select public.set_deck('grabado');
select tt.su($$delete from public.user_decks where user_id = {Carol} and deck_id = 'minimal'$$);
select tt.su($$update public.profiles set balance = 250 where id = {Carol}$$);
select tt.throws($$update public.profiles set equipped_deck = 'deco' where id = {Carol}$$, 'permission denied', 'update directo de equipped_deck denegado');
select tt.throws($$select equipped_deck from public.profiles$$, 'permission denied', 'equipped_deck no legible directamente');
select tt.throws($$select public._tbc_grant_exotic({Carol}, 'deco')$$, 'permission denied', '_tbc_grant_exotic no ejecutable');
select tt.logout();
select tt.throws($$select public.buy_deck('talavera')$$, 'iniciar sesión', 'buy_deck sin sesión falla');
select tt.throws($$select public.set_deck('grabado', false)$$, 'iniciar sesión', 'set_deck sin sesión falla');
select tt.login('Carol');

-- sobres exóticos (forzados con app.test_exotic)
select tt.su($$update public.profiles set balance = 100000 where id = {Carol}$$);
select set_config('app.test_exotic', '0', false);
select tt.eq(jsonb_array_length(public.open_pack('moon') -> 'items')::text, '3', 'app.test_exotic=0: sin baraja exótica (3 huecos)');
select set_config('app.test_exotic', 'cosmica', false);
do $do$
declare r jsonb; it jsonb; p0 bigint; p1 bigint; b0 bigint;
begin
  perform tt.login('Carol');
  b0 := (public.me() ->> 'balance')::bigint;
  p0 := (public.get_collection() -> 'items' ->> 'polvo')::bigint;
  r := public.open_pack('moon');
  if jsonb_array_length(r -> 'items') <> 4 then raise exception 'FAIL - exótica forzada: se esperaban 4 items %', r; end if;
  it := r -> 'items' -> 3;
  if it <> '{"id": "cosmica", "kind": "deck", "exotic": true, "isNew": true}'::jsonb then raise exception 'FAIL - item exótico nuevo: %', it; end if;
  if (r ->> 'balance')::bigint <> b0 - 150 then raise exception 'FAIL - el drop exótico no debe cobrar extra'; end if;
  perform tt.ok(true, 'open_pack con exótica forzada: item {kind:deck,id,exotic:true,isNew:true} al final');

  if (public.get_collection() -> 'decks') <> '[{"id": "grabado", "exotic": false}, {"id": "marselles", "exotic": false}, {"id": "talavera", "exotic": false}, {"id": "cosmica", "exotic": true}]'::jsonb
     and (public.get_collection() -> 'decks') <> '[{"id": "grabado", "exotic": false}, {"id": "cosmica", "exotic": true}, {"id": "marselles", "exotic": false}, {"id": "talavera", "exotic": false}]'::jsonb then
    raise exception 'FAIL - decks tras exótica: %', public.get_collection() -> 'decks';
  end if;
  perform tt.ok(true, 'la exótica queda en la colección (sin regalar la normal)');
  if (select (e ->> 'owned') || ':' || (e ->> 'exoticOwned') from jsonb_array_elements(public.get_shop() -> 'decks') e where e ->> 'id' = 'cosmica') <> 'false:true' then
    raise exception 'FAIL - get_shop owned/exoticOwned de la exótica';
  end if;
  perform tt.ok(true, 'get_shop: owned=false, exoticOwned=true');

  -- repetida: 500 de polvo
  p1 := (public.get_collection() -> 'items' ->> 'polvo')::bigint;
  r := public.open_pack('moon');
  it := r -> 'items' -> (jsonb_array_length(r -> 'items') - 1);
  if it <> '{"id": "cosmica", "dust": 500, "kind": "deck", "exotic": true, "isNew": false}'::jsonb then raise exception 'FAIL - exótica repetida: %', it; end if;
  -- polvo ganado = 500 + polvo de los items normales del sobre
  if (public.get_collection() -> 'items' ->> 'polvo')::bigint - p1 <> 500 + coalesce((select sum(case when x ->> 'kind' = 'item' and x ->> 'id' = 'polvo' then (x ->> 'qty')::int
       when x ->> 'kind' = 'arcana' and x ? 'dust' then (x ->> 'dust')::int else 0 end) from jsonb_array_elements(r -> 'items') x), 0) then
    raise exception 'FAIL - la exótica repetida debe sumar 500 de polvo';
  end if;
  perform tt.ok(true, 'exótica repetida: dust 500 sumado al polvo');
end $do$;
select tt.eq(tt.suq($$select count(*) from public.user_decks where user_id = {Carol} and deck_id = 'cosmica'$$), '1', 'exótica repetida no duplica la fila');

-- equipar la exótica poseída
select tt.eq(public.set_deck('cosmica', true)::text, '{"equippedDeck": {"id": "cosmica", "exotic": true}}', 'set_deck: exótica poseída');
select tt.eq((public.get_collection() -> 'equippedDeck')::text, '{"id": "cosmica", "exotic": true}', 'equippedDeck exótica en get_collection');
select tt.eq((public.me() -> 'equippedDeck')::text, '{"id": "cosmica", "exotic": true}', 'equippedDeck exótica en me()');
select tt.throws($$select public.set_deck('cosmica', false)$$, 'No posees', 'set_deck: tengo la exótica pero no la normal');
select tt.su($$select tt.set('b0', (select balance::text from public.profiles where id = {Carol}))$$);
select tt.eq(public.buy_deck('cosmica') ->> 'balance', ((select tt.get('b0'))::bigint - 2800)::text, 'la exótica no impide comprar la normal (2800)');
select tt.eq(public.set_deck('cosmica', false)::text, '{"equippedDeck": {"id": "cosmica", "exotic": false}}', 'set_deck: normal tras comprarla');

-- con setting vacío (comportamiento real): frecuencia aproximada de EXOTIC_ODDS y solo decks de pago
reset role;
select set_config('app.test_exotic', '', false);
do $do$
declare p text; i int; n int := 20000; hits int; v text; lo numeric; hi numeric; odds jsonb := public._tbc_exotic_odds();
begin
  foreach p in array array['moon','world'] loop
    hits := 0;
    for i in 1..n loop
      v := public._tbc_roll_exotic(p);
      if v is not null then
        hits := hits + 1;
        if public._tbc_deck_price(v) is null or public._tbc_deck_price(v) = 0 then raise exception 'FAIL - baraja exótica inválida/gratuita: %', v; end if;
      end if;
    end loop;
    lo := n * (odds ->> p)::numeric * 0.5; hi := n * (odds ->> p)::numeric * 1.8;
    if hits < lo or hits > hi then raise exception 'FAIL - frecuencia exótica % fuera de rango: % de % (esperado ~%)', p, hits, n, n * (odds ->> p)::numeric; end if;
    perform tt.ok(true, format('frecuencia exótica %s: %s de %s (esperado ~%s)', p, hits, n, round(n * (odds ->> p)::numeric)));
  end loop;
  -- reparto entre las 20 de pago (con forzado '1')
  perform set_config('app.test_exotic', '1', false);
  if (select count(distinct public._tbc_roll_exotic('moon')) from generate_series(1, 2000)) <> 20 then
    raise exception 'FAIL - la exótica forzada no cubre las 20 barajas de pago';
  end if;
  perform tt.ok(true, 'la exótica elegida cubre las 20 barajas de pago (nunca grabado)');
end $do$;
select set_config('app.test_exotic', '0', false);
set role authenticated;

-- ---------------------------------------------------------------------------
-- 4. Mejorar, crear, Tirada
-- ---------------------------------------------------------------------------
reset role;
select tt.su($$delete from public.user_cards where user_id = {Dave}$$);
select tt.su($$delete from public.user_items where user_id = {Dave}$$);
select tt.su($$insert into public.user_cards (user_id, card_id, level, copies) values ({Dave}, 'fool', 1, 5), ({Dave}, 'emperor', 1, 1), ({Dave}, 'tower', 1, 0)$$);
select tt.su($$insert into public.user_items (user_id, item_id, qty) values ({Dave}, 'glifo_menor', 10), ({Dave}, 'glifo_mayor', 5), ({Dave}, 'polvo', 1000)$$);
set role authenticated;
select tt.login('Dave');

select tt.eq(public.upgrade_card('fool')::text,
  '{"card": {"id": "fool", "foil": false, "level": 2, "copies": 3}, "items": {"polvo": 1000, "glifo_mayor": 5, "glifo_menor": 7}}',
  'upgrade I->II: -2 copias, -3 glifo menor');
select tt.eq(public.upgrade_card('fool')::text,
  '{"card": {"id": "fool", "foil": false, "level": 3, "copies": 0}, "items": {"polvo": 1000, "glifo_mayor": 3, "glifo_menor": 7}}',
  'upgrade II->III: -3 copias, -2 glifo mayor');
select tt.throws($$select public.upgrade_card('fool')$$, 'nivel máximo', 'upgrade a nivel máx. falla');
select tt.throws($$select public.upgrade_card('emperor')$$, 'Necesitas 2 copias', 'upgrade sin copias suficientes');
select tt.su($$update public.user_cards set copies = 2 where user_id = {Dave} and card_id = 'emperor'$$);
select tt.su($$update public.user_items set qty = 2 where user_id = {Dave} and item_id = 'glifo_menor'$$);
select tt.throws($$select public.upgrade_card('emperor')$$, 'Necesitas 3 glifo menor', 'upgrade sin glifos suficientes');
select tt.eq(tt.q($$select copies || '/' || level from public.user_cards where user_id = {Dave} and card_id = 'emperor'$$), '2/1', 'nada cambia tras el fallo');
select tt.throws($$select public.upgrade_card('death')$$, 'No posees', 'upgrade de carta no poseída');
select tt.throws($$select public.upgrade_card('nope')$$, 'desconocido', 'upgrade de carta inexistente');
select tt.throws($$select public.upgrade_card(null)$$, 'desconocido', 'upgrade null');

select tt.eq(public.craft_card('sun')::text,
  '{"card": {"id": "sun", "foil": false, "level": 1, "copies": 0}, "items": {"polvo": 900, "glifo_mayor": 3, "glifo_menor": 2}}',
  'craft raro nuevo: 100 de polvo');
select tt.eq(public.craft_card('sun') -> 'card' ->> 'copies', '1', 'craft de carta poseída suma una copia');
select tt.eq(public.craft_card('world') -> 'items' ->> 'polvo', '200', 'craft mítico = 600 (900-100-600)');
select tt.throws($$select public.craft_card('world')$$, 'Necesitas 600 de polvo', 'craft sin polvo');
select tt.throws($$select public.craft_card('fool')$$, 'nivel máximo', 'craft de carta a nivel máx.');
select tt.throws($$select public.craft_card('nope')$$, 'desconocido', 'craft de carta inexistente');
select tt.eq(public.craft_card('star') -> 'items' ->> 'polvo', '160', 'craft común = 40');
select tt.su($$update public.user_items set qty = 250 where user_id = {Dave} and item_id = 'polvo'$$);
select tt.eq(public.craft_card('magician') -> 'items' ->> 'polvo', '0', 'craft épico = 250');

select tt.eq(public.set_loadout(array['fool','sun'])::text, '{"loadout": ["fool", "sun"]}', 'set_loadout');
select tt.eq((public.get_collection() -> 'loadout')::text, '["fool", "sun"]', 'get_collection devuelve la Tirada en orden');
select tt.eq(public.set_loadout(array['sun','world','fool'])::text, '{"loadout": ["sun", "world", "fool"]}', 'set_loadout de 3');
select tt.throws($$select public.set_loadout(array['sun','world','fool','star'])$$, 'hasta 3', 'Tirada de 4 falla');
select tt.throws($$select public.set_loadout(array['sun','sun'])$$, 'No repitas', 'Tirada con repetidos falla');
select tt.throws($$select public.set_loadout(array['sun','nope'])$$, 'desconocido', 'Tirada con arcano inexistente');
select tt.throws($$select public.set_loadout(array['death'])$$, 'No posees', 'Tirada con arcano no poseído');
select tt.throws($$select public.set_loadout(array['sun',null])$$, 'desconocido', 'Tirada con null');
select tt.eq((public.get_collection() -> 'loadout')::text, '["sun", "world", "fool"]', 'la Tirada no cambia tras los fallos');
select tt.eq(public.set_loadout(array[]::text[])::text, '{"loadout": []}', 'Tirada vacía permitida');
select tt.eq(public.set_loadout(null)::text, '{"loadout": []}', 'Tirada null = vacía');

-- ---------------------------------------------------------------------------
-- 5. RLS y permisos desde el cliente
-- ---------------------------------------------------------------------------
select tt.login('Alice');
select tt.eq(tt.q($$select count(*) from public.user_cards where user_id = {Bob}$$), '0', 'RLS: no se ve la colección ajena');
select tt.eq(tt.q($$select count(*) from public.user_cards where user_id = {Dave}$$), '0', 'RLS: ni la de otro');
select tt.eq(tt.q($$select count(*) from public.user_cards$$), tt.suq($$select count(*) from public.user_cards where user_id = {Alice}$$), 'RLS: solo mis cartas');
select tt.eq(tt.q($$select count(*) from public.user_items$$), tt.suq($$select count(*) from public.user_items where user_id = {Alice}$$), 'RLS: solo mis items');
select tt.eq(tt.q($$select count(*) from public.loadouts$$), '1', 'RLS: solo mi loadout');
select tt.eq(tt.q($$select count(*) from public.loadouts where user_id = {Dave}$$), '0', 'RLS: no veo el loadout ajeno');
select tt.eq(tt.q($$select count(*) from public.daily_claims$$), '0', 'RLS: solo mis reclamaciones diarias');
select tt.eq(tt.q($$select count(*) from public.room_seats$$), '0', 'RLS: sin asientos ajenos');
select tt.eq(tt.q($$select count(*) from public.profiles$$), '4', 'perfiles públicos legibles por authenticated');
select tt.eq(tt.q($$select count(*) from (select username, display_name, bio, avatar_url, level, hands, wins, biggest_pot from public.profiles) x$$), '4', 'columnas públicas legibles');
select tt.throws($$select balance from public.profiles$$, 'permission denied', 'balance no legible directamente');
select tt.throws($$select * from public.profiles$$, 'permission denied', 'select * de profiles denegado (columnas ocultas)');
select tt.throws($$select xp from public.profiles where id = {Alice}$$, 'permission denied', 'xp no legible directamente');
select tt.throws($$update public.profiles set balance = 999999999 where id = {Alice}$$, 'permission denied', 'update directo de balance denegado');
select tt.throws($$update public.profiles set display_name = 'x' where id = {Alice}$$, 'permission denied', 'update directo de perfil denegado');
select tt.throws($$update public.profiles set balance = 1 where id = {Bob}$$, 'permission denied', 'update del perfil ajeno denegado');
select tt.throws($$insert into public.profiles (id, username) values (gen_random_uuid(), 'hacker')$$, 'permission denied', 'insert en profiles denegado');
select tt.throws($$delete from public.profiles where id = {Bob}$$, 'permission denied', 'delete en profiles denegado');
select tt.throws($$insert into public.user_cards (user_id, card_id, level) values ({Alice}, 'fool', 3)$$, 'permission denied', 'insert directo en user_cards denegado');
select tt.throws($$update public.user_cards set level = 3 where user_id = {Alice}$$, 'permission denied', 'update directo en user_cards denegado');
select tt.throws($$delete from public.user_cards where user_id = {Alice}$$, 'permission denied', 'delete directo en user_cards denegado');
select tt.throws($$insert into public.user_items (user_id, item_id, qty) values ({Alice}, 'polvo', 99999)$$, 'permission denied', 'insert directo en user_items denegado');
select tt.throws($$update public.loadouts set cards = '{fool}' where user_id = {Alice}$$, 'permission denied', 'update directo en loadouts denegado');
select tt.throws($$insert into public.daily_claims (user_id, day, amount) values ({Alice}, '2000-01-01', 250)$$, 'permission denied', 'insert directo en daily_claims denegado');
select tt.throws($$insert into public.friendships (requester_id, addressee_id, status) values ({Alice}, {Bob}, 'accepted')$$, 'permission denied', 'insert directo en friendships denegado');
select tt.throws($$insert into public.rooms (code, name, mode, max_players, stakes, host_id) values ('ZZZZZZ', 'x', 'holdem', 2, 'low', {Alice})$$, 'permission denied', 'insert directo en rooms denegado');
select tt.throws($$insert into public.room_seats (room_id, user_id, buyin, chips) values (gen_random_uuid(), {Alice}, 1, 1)$$, 'permission denied', 'insert directo en room_seats denegado');
select tt.throws($$select code from public.rooms$$, 'permission denied', 'rooms.code no se puede leer');
select tt.throws($$select public._tbc_grant_card({Alice}, 'fool', true)$$, 'permission denied', 'función interna no ejecutable');
select tt.throws($$select public._tbc_add_item({Alice}, 'polvo', 99999)$$, 'permission denied', 'otra función interna no ejecutable');
select tt.throws($$select public._tbc_add_xp({Alice}, 99999)$$, 'permission denied', 'add_xp no ejecutable');
select tt.throws($$select public.handle_new_user()$$, 'permission denied', 'handle_new_user no ejecutable');
select tt.eq(public.me() ->> 'balance', tt.suq($$select balance::text from public.profiles where id = {Alice}$$), 'me() coincide con la BD');

-- ---------------------------------------------------------------------------
-- 6. Perfil
-- ---------------------------------------------------------------------------
select tt.login('Alice');
select tt.eq(public.update_profile('  Aly  ', E'Hola\nmundo') ->> 'displayName', 'Aly', 'update_profile: displayName recortado');
select tt.eq(public.me() ->> 'bio', E'Hola\nmundo', 'update_profile: bio con salto de línea');
select tt.eq(public.update_profile(E'Al\x01y') ->> 'displayName', 'Al y', 'update_profile: caracteres de control fuera');
select tt.eq(public.me() ->> 'bio', E'Hola\nmundo', 'update_profile: con bio null no se toca la bio');
select tt.eq(public.update_profile(p_bio => 'abc' || chr(8238) || 'def') ->> 'bio', 'abcdef', 'update_profile: marcas bidi fuera (args con nombre)');
select tt.eq(public.me() ->> 'displayName', 'Al y', 'update_profile: con displayName null no se toca');
select tt.eq(public.update_profile(repeat('ñ', 32)) ->> 'displayName', repeat('ñ', 32), 'displayName de 32 caracteres');
select tt.throws($$select public.update_profile(repeat('x', 33))$$, '32 caracteres', 'displayName de 33 falla');
select tt.eq(public.update_profile(null, repeat('b', 280)) ->> 'bio', repeat('b', 280), 'bio de 280');
select tt.throws($$select public.update_profile(null, repeat('b', 281))$$, '280 caracteres', 'bio de 281 falla');
select tt.eq(public.update_profile('') ->> 'displayName', 'Alice', 'displayName vacío vuelve al username');
select tt.eq(public.update_profile('Aly') ->> 'displayName', 'Aly', 'displayName final Aly');

select tt.eq(((public.set_avatar('https://abc.supabase.co/storage/v1/object/public/avatars/' || (public.me() ->> 'id') || '/a1b2.png?t=123') ->> 'avatarUrl') like 'https://abc.supabase.co/storage/%')::text, 'true', 'set_avatar: URL propia válida');
select tt.throws($$select public.set_avatar('https://abc.supabase.co/storage/v1/object/public/avatars/' || {Bob}::text || '/a.png')$$, 'Avatar no válido', 'set_avatar: carpeta de otro usuario');
select tt.throws($$select public.set_avatar('https://evil.com/a.png')$$, 'Avatar no válido', 'set_avatar: URL externa');
select tt.throws($$select public.set_avatar('https://abc.supabase.co/storage/v1/object/public/other/' || {Alice}::text || '/a.png')$$, 'Avatar no válido', 'set_avatar: otro bucket');
select tt.throws($$select public.set_avatar('https://abc.supabase.co/storage/v1/object/public/avatars/' || {Alice}::text || '/x/a.png')$$, 'Avatar no válido', 'set_avatar: subcarpetas');
select tt.throws($$select public.set_avatar('https://abc.supabase.co/storage/v1/object/public/avatars/' || {Alice}::text || '/..')$$, 'Avatar no válido', 'set_avatar: ..');
select tt.throws($$select public.set_avatar('http://abc.supabase.co/storage/v1/object/public/avatars/' || {Alice}::text || '/a.png')$$, 'Avatar no válido', 'set_avatar: http no local');
select tt.throws($$select public.set_avatar('javascript:alert(1)')$$, 'Avatar no válido', 'set_avatar: esquema javascript');
select tt.throws($$select public.set_avatar('https://abc.supabase.co/storage/v1/object/public/avatars/' || {Alice}::text || '/a.png?x=<script>')$$, 'Avatar no válido', 'set_avatar: caracteres raros en query');
select tt.eq(((public.set_avatar('http://localhost:54321/storage/v1/object/public/avatars/' || (public.me() ->> 'id') || '/a.webp') ->> 'avatarUrl') like 'http://localhost:%')::text, 'true', 'set_avatar: http permitido solo en local');
select tt.eq((public.set_avatar(null) -> 'avatarUrl')::text, 'null', 'set_avatar(null) quita el avatar');
select tt.eq((public.set_avatar('') -> 'avatarUrl')::text, 'null', 'set_avatar('''') quita el avatar');

select tt.eq((select string_agg(k, ',' order by k) from jsonb_object_keys(public.get_profile('bob') -> 'user') k),
  'avatarUrl,bio,cosmetics,displayName,friendship,level,stats,username', 'get_profile: forma PublicUser & {stats, friendship}');
select tt.eq(public.get_profile('bob') -> 'user' ->> 'username', 'Bob', 'get_profile sin distinguir mayúsculas');
select tt.eq((public.get_profile('Bob') -> 'user' -> 'stats')::text, '{"wins": 0, "hands": 0, "biggestPot": 0}', 'get_profile: stats iniciales');
select tt.eq(public.get_profile('Bob') -> 'user' ->> 'friendship', 'none', 'get_profile: friendship none');
select tt.eq(public.get_profile('Alice') -> 'user' ->> 'friendship', 'self', 'get_profile: friendship self');
select tt.throws($$select public.get_profile('nadie_existe')$$, 'Usuario no encontrado', 'get_profile de usuario inexistente');
select tt.throws($$select public.get_profile('x y; drop')$$, 'Usuario no encontrado', 'get_profile con nombre inválido');
select tt.throws($$select public.get_profile(null)$$, 'Usuario no encontrado', 'get_profile null');

select tt.eq((public.search_users('bo') -> 'users' -> 0 ->> 'username'), 'Bob', 'search_users por prefijo');
select tt.eq(jsonb_array_length(public.search_users('BOB') -> 'users')::text, '1', 'search_users sin distinguir mayúsculas');
select tt.eq(jsonb_array_length(public.search_users('%') -> 'users')::text, '0', 'search_users: % escapado');
select tt.eq(jsonb_array_length(public.search_users('_') -> 'users')::text, '0', 'search_users: _ escapado');
select tt.eq(jsonb_array_length(public.search_users('\') -> 'users')::text, '0', 'search_users: \ escapado');
select tt.eq(jsonb_array_length(public.search_users('') -> 'users')::text, '0', 'search_users vacío');
select tt.eq(jsonb_array_length(public.search_users(null) -> 'users')::text, '0', 'search_users null');
select tt.eq((select string_agg(k, ',' order by k) from jsonb_object_keys(public.search_users('bo') -> 'users' -> 0) k),
  'avatarUrl,bio,cosmetics,displayName,level,username', 'search_users: forma PublicUser (sin saldo)');
select tt.eq(jsonb_array_length(public.search_users('a') -> 'users')::text, '3', 'search_users: Alice, Carol y Dave contienen "a"');
select tt.eq(public.search_users('aly') -> 'users' -> 0 ->> 'username', 'Alice', 'search_users encuentra por displayName');

-- ---------------------------------------------------------------------------
-- 7. Amigos
-- ---------------------------------------------------------------------------
select tt.login('Alice');
select tt.eq(public.friend_request('bob')::text, '{"ok": true, "friendship": "outgoing"}', 'friend_request -> outgoing');
select tt.throws($$select public.friend_request('Bob')$$, 'Ya enviaste', 'petición duplicada falla');
select tt.throws($$select public.friend_request('alice')$$, 'ti mismo', 'no puedes añadirte a ti mismo');
select tt.throws($$select public.friend_request('nadie_existe')$$, 'Usuario no encontrado', 'petición a inexistente');
select tt.throws($$select public.friend_request('x y')$$, 'Usuario no encontrado', 'petición con nombre inválido');
select tt.eq((public.get_friends() -> 'outgoing' -> 0 ->> 'username'), 'Bob', 'get_friends: outgoing');
select tt.eq(public.get_profile('Bob') -> 'user' ->> 'friendship', 'outgoing', 'get_profile: outgoing');
select tt.login('Bob');
select tt.eq((public.get_friends() -> 'incoming' -> 0 ->> 'username'), 'Alice', 'get_friends: incoming');
select tt.eq(public.get_profile('Alice') -> 'user' ->> 'friendship', 'incoming', 'get_profile: incoming');
select tt.eq(tt.q($$select count(*) from public.friendships$$), '1', 'RLS friendships: el destinatario ve la petición');
select tt.login('Carol');
select tt.eq(tt.q($$select count(*) from public.friendships$$), '0', 'RLS friendships: un tercero no ve nada');
select tt.eq(public.get_friends()::text, '{"friends": [], "incoming": [], "outgoing": []}', 'get_friends vacío');
select tt.throws($$select public.friend_accept('Alice')$$, 'No hay ninguna petición', 'accept sin petición');
select tt.throws($$select public.friend_decline('Alice')$$, 'No hay ninguna petición', 'decline sin petición');
select tt.login('Alice');
select tt.throws($$select public.friend_accept('Bob')$$, 'No hay ninguna petición', 'el emisor no puede aceptar su propia petición');
select tt.login('Bob');
select tt.eq(public.friend_accept('alice')::text, '{"ok": true}', 'friend_accept');
select tt.eq((public.get_friends() -> 'friends' -> 0 ->> 'username'), 'Alice', 'get_friends: friends (Bob)');
select tt.eq(jsonb_array_length(public.get_friends() -> 'incoming')::text, '0', 'ya no hay incoming');
select tt.eq(public.get_profile('Alice') -> 'user' ->> 'friendship', 'friends', 'get_profile: friends');
select tt.throws($$select public.friend_request('Alice')$$, 'Ya sois amigos', 'petición entre amigos falla');
select tt.login('Alice');
select tt.eq((public.get_friends() -> 'friends' -> 0 ->> 'username'), 'Bob', 'get_friends: friends (Alice)');
select tt.eq(public.friend_remove('Bob')::text, '{"ok": true}', 'friend_remove');
select tt.eq(public.get_profile('Bob') -> 'user' ->> 'friendship', 'none', 'tras remove: none');
select tt.throws($$select public.friend_remove('Bob')$$, 'No hay relación', 'remove repetido falla');
-- decline
select tt.login('Dave');
select tt.eq(public.friend_request('Alice') ->> 'friendship', 'outgoing', 'Dave pide amistad a Alice');
select tt.login('Alice');
select tt.eq(public.friend_decline('dave')::text, '{"ok": true}', 'friend_decline');
select tt.eq(public.get_profile('Dave') -> 'user' ->> 'friendship', 'none', 'tras decline: none');
select tt.throws($$select public.friend_decline('Dave')$$, 'No hay ninguna petición', 'decline repetido falla');
-- petición cruzada = aceptación automática
select tt.login('Carol');
select tt.eq(public.friend_request('Dave') ->> 'friendship', 'outgoing', 'Carol pide amistad a Dave');
select tt.login('Dave');
select tt.eq(public.friend_request('Carol') ->> 'friendship', 'friends', 'petición cruzada acepta automáticamente');
select tt.eq(tt.suq($$select count(*) from public.friendships where status = 'accepted'$$), '1', 'una sola fila de amistad');
-- Alice y Bob vuelven a ser amigos
select tt.login('Alice');
select public.friend_request('Bob');
select tt.login('Bob');
select public.friend_accept('Alice');
reset role;
select tt.throws($$insert into public.friendships (requester_id, addressee_id, status) values ({Bob}, {Alice}, 'pending')$$, 'friendships_pair_key', 'índice único: una sola fila por pareja (sentido inverso)');
select tt.throws($$insert into public.friendships (requester_id, addressee_id, status) values ({Alice}, {Alice}, 'pending')$$, 'check', 'CHECK: no amistad consigo mismo');
set role authenticated;
select tt.login('Carol');
select tt.eq(tt.q($$select count(*) from public.friendships$$), '1', 'RLS friendships: Carol solo ve la suya');
select tt.login('Alice');
select tt.eq(tt.q($$select count(*) from public.friendships$$), '1', 'RLS friendships: Alice solo ve la suya');
select tt.throws($$delete from public.friendships where requester_id = {Carol}$$, 'permission denied', 'friendships: delete directo denegado');

-- ---------------------------------------------------------------------------
-- 8. Salas
-- ---------------------------------------------------------------------------
reset role;
select tt.su($$update public.profiles set balance = 3000 where id = {Bob}$$);
select tt.su($$update public.profiles set balance = 150 where id = {Carol}$$);
select tt.su($$update public.profiles set balance = 1000 where id = {Dave}$$);
set role authenticated;

select tt.login('Alice');
select tt.throws($$select public.create_room('x', 'poker', false, 4, 'low', false)$$, 'Modo de juego', 'create_room: modo inválido');
select tt.throws($$select public.create_room('x', 'holdem', false, 4, 'ultra', false)$$, 'Apuestas', 'create_room: apuestas inválidas');
select tt.throws($$select public.create_room('x', 'holdem', false, 1, 'low', false)$$, 'Jugadores', 'create_room: holdem con 1 jugador');
select tt.throws($$select public.create_room('x', 'holdem', false, 10, 'low', false)$$, 'Jugadores', 'create_room: holdem con 10 jugadores');
select tt.throws($$select public.create_room('x', 'blackjack', false, 7, 'low', false)$$, 'Jugadores', 'create_room: blackjack con 7');
select tt.throws($$select public.create_room('x', 'blackjack', false, 0, 'low', false)$$, 'Jugadores', 'create_room: blackjack con 0');
select tt.throws($$select public.create_room('x', null, false, 4, 'low', false)$$, 'Modo de juego', 'create_room: modo null');
select tt.eq(tt.suq($$select count(*) from public.rooms$$), '0', 'los intentos inválidos no crean salas');

create temp table tt_ra as select public.create_room('Mesa A', 'holdem', false, 4, 'low', true) -> 'room' as j;
select tt.eq((select string_agg(k, ',' order by k) from jsonb_object_keys((select j from tt_ra)) k),
  'code,deck,hostId,id,maxPlayers,mode,name,omen,players,private,reveal,stakes', 'create_room: forma RoomSummary con code (+hostId, reveal, deck, omen)');
select tt.ok((select j ->> 'code' ~ '^[A-HJ-NP-Z2-9]{6}$' from tt_ra), 'create_room: código de 6 caracteres sin I/O/0/1');
select tt.eq((select j ->> 'hostId' from tt_ra), tt.suq($$select {Alice}::text$$), 'create_room: host = creador');
select tt.eq((select j ->> 'players' from tt_ra), '0', 'create_room: 0 jugadores');
select tt.eq((select j ->> 'maxPlayers' || '/' || (j ->> 'stakes') || '/' || (j ->> 'mode') || '/' || (j ->> 'private') from tt_ra), '4/low/holdem/false', 'create_room: parámetros');
select tt.set('roomA', (select j ->> 'id' from tt_ra));
select tt.set('codeA', (select j ->> 'code' from tt_ra));
drop table tt_ra;
select tt.eq(tt.suq($$select (bots::text) from public.rooms where id = [roomA]::uuid$$), 'true', 'create_room: bots guardado');

-- sala B privada de blackjack con nombre vacío; sala C con nombre con control y largo
create temp table tt_rb as select public.create_room('', 'blackjack', true, null, 'low', false) -> 'room' as j;
select tt.ok((select (j ->> 'name') = 'Mesa ' || (j ->> 'code') and (j ->> 'maxPlayers') = '6' and (j ->> 'private') = 'true' from tt_rb), 'create_room: nombre por defecto, blackjack hasta 6, privada');
select tt.set('roomB', (select j ->> 'id' from tt_rb));
select tt.set('codeB', (select j ->> 'code' from tt_rb));
drop table tt_rb;
create temp table tt_rc as select public.create_room(E'Con\x01trol  ' || repeat('z', 50), 'holdem', false, null, 'mid', true) -> 'room' as j;
select tt.ok((select char_length(j ->> 'name') <= 32 and (j ->> 'name') like 'Con trol%' and (j ->> 'maxPlayers') = '9' from tt_rc), 'create_room: nombre limpio y ≤ 32, holdem hasta 9 por defecto');
select tt.set('roomC', (select j ->> 'id' from tt_rc));
drop table tt_rc;
select tt.throws($$select public.create_room('D', 'holdem', false, 4, 'low', false)$$, 'demasiadas salas', 'máximo 3 salas abiertas por host');
select tt.eq(public.room_close(tt.rid('roomC'))::text, '{"ok": true}', 'room_close por el host');
select tt.eq(public.room_close(tt.rid('roomC'))::text, '{"ok": true}', 'room_close idempotente');
select tt.eq(tt.suq($$select closed::text from public.rooms where id = [roomC]::uuid$$), 'true', 'sala cerrada');
select tt.ok((public.create_room('D', 'holdem', false, 4, 'low', false) -> 'room') ? 'code', 'tras cerrar una, se puede crear otra');
select tt.su($$delete from public.rooms where name = 'D'$$);
-- reveal (cartas de los rivales): por defecto según modo, explícito, inválido y compatible con llamadas antiguas
select tt.eq(tt.suq($$select reveal from public.rooms where id = [roomA]::uuid$$), 'none', 'create_room: reveal por defecto de hold''em = none');
select tt.eq(tt.suq($$select reveal from public.rooms where id = [roomB]::uuid$$), 'all', 'create_room: reveal por defecto de blackjack = all');
select tt.throws($$select public.create_room('E', 'holdem', false, 4, 'low', false, 'casi')$$, 'Cartas visibles', 'create_room: reveal inválido');
select tt.eq((public.create_room('E', 'blackjack', false, 4, 'low', false, 'one') -> 'room') ->> 'reveal', 'one', 'create_room: reveal explícito one');
select tt.eq(tt.suq($$select reveal from public.rooms where name = 'E'$$), 'one', 'create_room: reveal guardado en la tabla');
select tt.su($$delete from public.rooms where name = 'E'$$);
select tt.eq((public.create_room('E', 'holdem', false, 4, 'low', false, 'all') -> 'room') ->> 'reveal', 'all', 'create_room: reveal explícito all en hold''em');
select tt.su($$delete from public.rooms where name = 'E'$$);
select tt.su($$update public.rooms set reveal = null where id = [roomA]::uuid$$);
select tt.eq(public.room_by_code(tt.suq($$select [codeA]$$)) -> 'room' ->> 'reveal', 'none', 'RoomSummary: reveal NULL (sala antigua) se resuelve por modo');
-- Presagio opcional: apagado por defecto, p_omen lo enciende
select tt.eq((public.create_room('O', 'blackjack', false, 4, 'low', false) -> 'room') ->> 'omen', 'false', 'create_room: Presagio apagado por defecto');
select tt.su($$delete from public.rooms where name = 'O'$$);
select tt.eq((public.create_room('O', 'blackjack', false, 4, 'low', false, null, null, false, true) -> 'room') ->> 'omen', 'true', 'create_room: p_omen enciende el Presagio');
select tt.eq(tt.suq($$select omen::text from public.rooms where name = 'O'$$), 'true', 'create_room: omen guardado en la tabla');
select tt.su($$delete from public.rooms where name = 'O'$$);
-- baraja de la sala: por defecto la equipada del creador; si se indica, debe poseerla (normal o exótica)
select tt.su($$update public.profiles set equipped_deck = 'grabado', equipped_exotic = false where id = {Alice}$$);
select tt.eq(((public.create_room('F', 'holdem', false, 4, 'low', false) -> 'room') -> 'deck')::text, '{"id": "grabado", "exotic": false}', 'create_room: sin p_deck usa la equipada (grabado)');
select tt.su($$delete from public.rooms where name = 'F'$$);
select tt.throws($$select public.create_room('F', 'holdem', false, 4, 'low', false, null, 'nope')$$, 'Baraja desconocida', 'create_room: baraja desconocida');
select tt.throws($$select public.create_room('F', 'holdem', false, 4, 'low', false, null, 'talavera')$$, 'No posees', 'create_room: baraja que no posees');
select tt.throws($$select public.create_room('F', 'holdem', false, 4, 'low', false, null, 'grabado', true)$$, 'No posees', 'create_room: exótica que no posees');
select tt.eq(tt.suq($$select count(*) from public.rooms where name = 'F'$$), '0', 'create_room: los intentos de baraja inválidos no crean sala');
select tt.su($$insert into public.user_decks (user_id, deck_id, exotic) values ({Alice}, 'talavera', false), ({Alice}, 'hielo', true)$$);
select tt.throws($$select public.create_room('F', 'holdem', false, 4, 'low', false, null, 'talavera', true)$$, 'No posees', 'create_room: la normal no vale como exótica');
select tt.throws($$select public.create_room('F', 'holdem', false, 4, 'low', false, null, 'hielo', false)$$, 'No posees', 'create_room: la exótica no vale como normal');
select tt.eq(((public.create_room('F', 'holdem', false, 4, 'low', false, null, 'talavera') -> 'room') -> 'deck')::text, '{"id": "talavera", "exotic": false}', 'create_room: baraja normal poseída');
select tt.eq(tt.suq($$select deck || '/' || deck_exotic::text from public.rooms where name = 'F'$$), 'talavera/false', 'create_room: baraja guardada en la tabla');
select tt.su($$delete from public.rooms where name = 'F'$$);
select tt.eq(((public.create_room('F', 'blackjack', false, 4, 'low', false, null, 'hielo', true) -> 'room') -> 'deck')::text, '{"id": "hielo", "exotic": true}', 'create_room: baraja exótica poseída');
select tt.su($$delete from public.rooms where name = 'F'$$);
select tt.eq(((public.create_room('F', 'blackjack', false, 4, 'low', false, null, 'grabado') -> 'room') -> 'deck')::text, '{"id": "grabado", "exotic": false}', 'create_room: grabado siempre disponible');
select tt.su($$delete from public.rooms where name = 'F'$$);
select tt.su($$update public.profiles set equipped_deck = 'hielo', equipped_exotic = true where id = {Alice}$$);
select tt.eq(((public.create_room('F', 'holdem', false, 4, 'low', false) -> 'room') -> 'deck')::text, '{"id": "hielo", "exotic": true}', 'create_room: sin p_deck usa la equipada exótica');
select tt.su($$delete from public.rooms where name = 'F'$$);
select tt.su($$update public.profiles set equipped_deck = 'grabado', equipped_exotic = false where id = {Alice}$$);
select tt.su($$delete from public.user_decks where user_id = {Alice}$$);
select tt.su($$update public.rooms set deck = null, deck_exotic = false where id = [roomA]::uuid$$);
select tt.eq((public.room_by_code(tt.suq($$select [codeA]$$)) -> 'room' -> 'deck')::text, '{"id": "grabado", "exotic": false}', 'RoomSummary: deck NULL (sala antigua) = grabado normal');

-- visibilidad
select tt.login('Bob');
select tt.eq(jsonb_array_length(public.list_rooms() -> 'rooms')::text, '1', 'list_rooms: solo públicas y abiertas');
select tt.eq(public.list_rooms() -> 'rooms' -> 0 ->> 'id', tt.suq($$select [roomA]$$), 'list_rooms: es la sala A');
select tt.eq((select string_agg(k, ',' order by k) from jsonb_object_keys(public.list_rooms() -> 'rooms' -> 0) k),
  'deck,hostId,id,maxPlayers,mode,name,omen,players,private,reveal,stakes', 'list_rooms: sin code');
select tt.eq(tt.q($$select count(*) from public.rooms$$), '1', 'RLS rooms: Bob solo ve la pública abierta');
select tt.eq(tt.q($$select count(*) from public.rooms where id = [roomB]::uuid$$), '0', 'RLS rooms: la privada no se ve');
select tt.login('Alice');
select tt.eq(tt.q($$select count(*) from public.rooms where id = [roomB]::uuid$$), '1', 'RLS rooms: el host ve su privada');
select tt.eq(tt.q($$select count(*) from public.rooms where id = [roomC]::uuid$$), '1', 'RLS rooms: el host ve su sala cerrada');
select tt.login('Bob');

-- por código
select tt.eq(public.room_by_code(lower(tt.suq($$select [codeA]$$)) || '  ') -> 'room' ->> 'id', tt.suq($$select [roomA]$$), 'room_by_code: normaliza mayúsculas/espacios');
select tt.ok(not ((public.room_by_code(tt.suq($$select [codeA]$$)) -> 'room') ? 'code'), 'room_by_code: sin code en la respuesta');
select tt.eq(public.room_by_code(tt.suq($$select [codeB]$$)) -> 'room' ->> 'private', 'true', 'room_by_code encuentra privadas');
select tt.throws($$select public.room_by_code('ZZZZZZ')$$, 'No existe ninguna sala', 'room_by_code: código inexistente');
select tt.throws($$select public.room_by_code(null)$$, 'No existe ninguna sala', 'room_by_code null');
select tt.throws($$select public.room_by_code([codeA] || 'XXXXXXXXXX')$$, 'No existe ninguna sala', 'room_by_code: código largo');

-- unirse
select tt.eq(public.room_join(tt.rid('roomA')) ->> 'chips', '1000', 'room_join: buy-in = 100 × 10 = 1000');
select tt.eq(public.me() ->> 'balance', '2000', 'room_join descuenta del saldo');
select tt.eq(public.room_join(tt.rid('roomA')) -> 'room' ->> 'players', '1', 'room_join: players = 1');
select tt.eq(public.me() ->> 'balance', '2000', 'room_join idempotente: no vuelve a cobrar');
select tt.eq(tt.q($$select count(*) from public.room_seats where user_id = {Bob}$$), '1', 'un solo asiento');
select tt.eq(tt.q($$select chips || '/' || buyin from public.room_seats where user_id = {Bob}$$), '1000/1000', 'asiento: fichas = buy-in');
select tt.throws($$select public.room_join([roomB]::uuid)$$, 'Ya estás sentado', 'no se puede estar en dos salas');
select tt.throws($$select public.room_join(gen_random_uuid())$$, 'La sala no existe', 'room_join: sala inexistente');
select tt.throws($$select public.room_join(null)$$, 'Sala no válida', 'room_join null');
select tt.eq(tt.q($$select count(*) from public.room_seats$$), '1', 'RLS room_seats: solo mi asiento');
select tt.login('Carol');
select tt.eq(tt.q($$select count(*) from public.room_seats$$), '0', 'RLS room_seats: Carol no ve el asiento de Bob');
select tt.throws($$select public.room_join([roomA]::uuid)$$, 'Necesitas al menos 200', 'room_join: saldo insuficiente (mín. 20×base)');
select tt.eq(public.me() ->> 'balance', '150', 'sin cobro tras el fallo');
select tt.eq(tt.suq($$select count(*) from public.room_seats where user_id = {Carol}$$), '0', 'sin asiento tras el fallo');

-- buy-in flexible y sala llena (blackjack mid, 2 plazas, host Dave)
select tt.su($$update public.profiles set balance = 1500 where id = {Carol}$$);
select tt.login('Dave');
create temp table tt_re as select public.create_room('Mesa E', 'blackjack', false, 2, 'mid', false) -> 'room' as j;
select tt.set('roomE', (select j ->> 'id' from tt_re));
select tt.set('codeE', (select j ->> 'code' from tt_re));
drop table tt_re;
select tt.login('Carol');
select tt.eq(public.room_join(tt.rid('roomE')) ->> 'chips', '1500', 'buy-in flexible: min(5000, saldo) = 1500');
select tt.eq(public.me() ->> 'balance', '0', 'saldo a 0 tras sentarse con todo');
select tt.login('Dave');
select tt.eq(public.room_join(tt.rid('roomE')) ->> 'chips', '1000', 'buy-in = saldo exacto en el mínimo (20×50)');
select tt.login('Alice');
select tt.throws($$select public.room_join([roomE]::uuid)$$, 'llena', 'room_join: sala llena');

-- sync (solo host, tope, estadísticas)
select tt.login('Bob');
select tt.throws($$select public.room_sync([roomA]::uuid, '[]', '[]')$$, 'Solo el anfitrión', 'room_sync: solo el host');
select tt.throws($$select public.room_heartbeat([roomA]::uuid)$$, 'Solo el anfitrión', 'room_heartbeat: solo el host');
select tt.throws($$select public.room_close([roomA]::uuid)$$, 'Solo el anfitrión', 'room_close: solo el host');
select tt.login('Alice');
select tt.throws($$select public.room_sync(gen_random_uuid(), '[]', '[]')$$, 'no existe', 'room_sync: sala inexistente');
select tt.eq(public.room_sync(tt.rid('roomA'),
    jsonb_build_array(jsonb_build_object('user_id', tt.suq($$select {Bob}::text$$), 'chips', 1800)),
    jsonb_build_array(jsonb_build_object('user_id', tt.suq($$select {Bob}::text$$), 'won', true, 'pot', 300)))::text,
  '{"ok": true}', 'room_sync: ok');
select tt.eq(tt.suq($$select chips::text from public.room_seats where user_id = {Bob}$$), '1800', 'room_sync: fichas actualizadas');
select tt.eq(tt.suq($$select hands || '/' || wins || '/' || biggest_pot || '/' || xp || '/' || level from public.profiles where id = {Bob}$$), '1/1/300/20/1', 'room_sync: stats, xp (8+12) y nivel');
select tt.eq(public.get_profile('Bob') -> 'user' -> 'stats' ->> 'biggestPot', '300', 'get_profile refleja stats');
-- anti-spam: segundo resultado inmediato no cuenta, las fichas sí
select tt.eq(public.room_sync(tt.rid('roomA'),
    jsonb_build_array(jsonb_build_object('user_id', tt.suq($$select {Bob}::text$$), 'chips', 1700)),
    jsonb_build_array(jsonb_build_object('user_id', tt.suq($$select {Bob}::text$$), 'won', true, 'pot', 999)))::text, '{"ok": true}', 'room_sync inmediato: ok');
select tt.eq(tt.suq($$select hands || '/' || biggest_pot || '/' || xp from public.profiles where id = {Bob}$$), '1/300/20', 'resultado repetido en < 2 s no cuenta');
select tt.eq(tt.suq($$select chips::text from public.room_seats where user_id = {Bob}$$), '1700', 'pero las fichas sí se actualizan');
select tt.su($$update public.room_seats set last_result_at = now() - interval '10 seconds' where user_id = {Bob}$$);
select public.room_sync(tt.rid('roomA'), '[]', jsonb_build_array(jsonb_build_object('user_id', tt.suq($$select {Bob}::text$$), 'won', false, 'pot', 0)));
select tt.eq(tt.suq($$select hands || '/' || wins || '/' || biggest_pot || '/' || xp from public.profiles where id = {Bob}$$), '2/1/300/28', 'derrota: +1 mano, +8 xp');
select tt.su($$update public.profiles set xp = 95 where id = {Bob}$$);
select tt.su($$update public.room_seats set last_result_at = now() - interval '10 seconds' where user_id = {Bob}$$);
select public.room_sync(tt.rid('roomA'), '[]', jsonb_build_array(jsonb_build_object('user_id', tt.suq($$select {Bob}::text$$), 'won', true, 'pot', 50)));
select tt.eq(tt.suq($$select xp || '/' || level from public.profiles where id = {Bob}$$), '115/2', 'xp 115 -> nivel 2 (1+floor(sqrt(xp/100)))');
select tt.login('Bob');
select tt.eq(public.me() ->> 'level', '2', 'me().level = 2');
select tt.eq(public.me() ->> 'xp', '115', 'me().xp = 115');
select tt.login('Alice');
-- tope 20× buy-in
select public.room_sync(tt.rid('roomA'), jsonb_build_array(jsonb_build_object('user_id', tt.suq($$select {Bob}::text$$), 'chips', 1000000000000)), '[]');
select tt.eq(tt.suq($$select chips::text from public.room_seats where user_id = {Bob}$$), '20000', 'tope: fichas ≤ 20× buy-in');
select tt.su($$update public.room_seats set last_result_at = now() - interval '10 seconds' where user_id = {Bob}$$);
select public.room_sync(tt.rid('roomA'), '[]', jsonb_build_array(jsonb_build_object('user_id', tt.suq($$select {Bob}::text$$), 'won', true, 'pot', 1000000000000)));
select tt.eq(tt.suq($$select biggest_pot::text from public.profiles where id = {Bob}$$), '20000', 'tope: biggest_pot ≤ 20× buy-in');
-- validaciones (nada se escribe si algo es inválido)
select tt.throws($$select public.room_sync([roomA]::uuid, jsonb_build_array(jsonb_build_object('user_id', {Bob}::text, 'chips', 500), jsonb_build_object('user_id', 'no-uuid', 'chips', 1)), '[]')$$, 'Fichas no válidas', 'room_sync: uuid inválido');
select tt.eq(tt.suq($$select chips::text from public.room_seats where user_id = {Bob}$$), '20000', 'room_sync inválido: no se aplica nada');
select tt.throws($$select public.room_sync([roomA]::uuid, jsonb_build_array(jsonb_build_object('user_id', {Bob}::text, 'chips', -5)), '[]')$$, 'Fichas no válidas', 'room_sync: chips negativos');
select tt.throws($$select public.room_sync([roomA]::uuid, jsonb_build_array(jsonb_build_object('user_id', {Bob}::text, 'chips', '100')), '[]')$$, 'Fichas no válidas', 'room_sync: chips como texto');
select tt.throws($$select public.room_sync([roomA]::uuid, jsonb_build_array(jsonb_build_object('user_id', {Bob}::text, 'chips', 1000000000000000000)), '[]')$$, 'Fichas no válidas', 'room_sync: chips absurdos');
select tt.throws($$select public.room_sync([roomA]::uuid, '{"a":1}', '[]')$$, 'Fichas no válidas', 'room_sync: seats no es array');
select tt.throws($$select public.room_sync([roomA]::uuid, '[]', jsonb_build_array(jsonb_build_object('user_id', {Bob}::text, 'pot', 5)))$$, 'Resultados no válidos', 'room_sync: resultado sin won');
select tt.throws($$select public.room_sync([roomA]::uuid, (select jsonb_agg(jsonb_build_object('user_id', {Bob}::text, 'chips', 1)) from generate_series(1, 21)), '[]')$$, 'Fichas no válidas', 'room_sync: demasiados elementos');
select tt.eq(public.room_sync(tt.rid('roomA'), jsonb_build_array(jsonb_build_object('user_id', tt.suq($$select {Carol}::text$$), 'chips', 999999)), '[]')::text, '{"ok": true}', 'room_sync: usuario sin asiento se ignora');
select tt.eq(tt.suq($$select count(*) from public.room_seats where user_id = {Carol} and room_id = [roomA]::uuid$$), '0', 'y no se crea ningún asiento');
select tt.eq(tt.suq($$select chips::text from public.room_seats where user_id = {Carol}$$), '1500', 'room_sync no toca asientos de otras salas');
select public.room_sync(tt.rid('roomA'), jsonb_build_array(jsonb_build_object('user_id', tt.suq($$select {Bob}::text$$), 'chips', 1800.9)), '[]');
select tt.eq(tt.suq($$select chips::text from public.room_seats where user_id = {Bob}$$), '1800', 'chips decimales se truncan');

-- heartbeat
select tt.su($$update public.rooms set updated_at = now() - interval '90 seconds' where id = [roomA]::uuid$$);
select tt.eq(public.room_heartbeat(tt.rid('roomA'))::text, '{"ok": true}', 'room_heartbeat: ok');
select tt.eq(tt.suq($$select (updated_at > now() - interval '5 seconds')::text from public.rooms where id = [roomA]::uuid$$), 'true', 'room_heartbeat refresca updated_at');

-- salir
select tt.login('Bob');
select tt.eq(public.room_leave(tt.rid('roomA'))::text, '{"balance": 3800, "refunded": 1800}', 'room_leave devuelve las fichas sincronizadas');
select tt.eq(public.me() ->> 'balance', '3800', 'saldo tras salir = 2000 + 1800');
select tt.eq(public.room_leave(tt.rid('roomA'))::text, '{"balance": 3800, "refunded": 0}', 'room_leave idempotente: no devuelve dos veces');
select tt.eq(tt.suq($$select count(*) from public.room_seats where user_id = {Bob}$$), '0', 'asiento eliminado');
select tt.eq(tt.suq($$select closed::text from public.rooms where id = [roomA]::uuid$$), 'false', 'si sale un jugador (no host) la sala sigue abierta');
select tt.throws($$select public.room_leave(gen_random_uuid())$$, 'no existe', 'room_leave: sala inexistente');
select tt.eq(public.room_join(tt.rid('roomA')) ->> 'chips', '1000', 'se puede volver a entrar');
select tt.eq(public.room_leave(tt.rid('roomA')) ->> 'refunded', '1000', 'y salir');

-- room_settle: el host liquida el asiento de quien cerró la pestaña (sin que el jugador haga nada); idempotente
select tt.eq(public.room_join(tt.rid('roomA')) ->> 'chips', '1000', 'Bob se sienta otra vez (luego «cierra la pestaña»)');
select tt.eq(public.me() ->> 'balance', '2800', 'saldo con el buy-in descontado');
select tt.throws($$select public.room_settle([roomA]::uuid, {Bob})$$, 'Solo el anfitrión', 'room_settle: un jugador no puede liquidar');
select tt.login('Alice');
select tt.throws($$select public.room_settle([roomA]::uuid, {Alice})$$, 'room_leave', 'room_settle: el host no se liquida a sí mismo');
select tt.throws($$select public.room_settle([roomA]::uuid, null)$$, 'no válida', 'room_settle: jugador null');
select tt.throws($$select public.room_settle(gen_random_uuid(), {Bob})$$, 'no existe', 'room_settle: sala inexistente');
select tt.eq(public.room_settle(tt.rid('roomA'), tt.suq($$select {Carol}::text$$)::uuid)::text, '{"refunded": 0}', 'room_settle: sin asiento en esta sala = 0');
select tt.eq(tt.suq($$select chips::text from public.room_seats where user_id = {Carol}$$), '1500', 'room_settle no toca asientos de otras salas');
select tt.eq(public.room_settle(tt.rid('roomA'), tt.suq($$select {Bob}::text$$)::uuid)::text, '{"refunded": 1000}', 'room_settle devuelve las fichas sincronizadas');
select tt.eq(tt.suq($$select count(*) from public.room_seats where user_id = {Bob}$$), '0', 'asiento liquidado');
select tt.eq(tt.suq($$select balance::text from public.profiles where id = {Bob}$$), '3800', 'Bob cobra sin llamar a nada');
select tt.eq(public.room_settle(tt.rid('roomA'), tt.suq($$select {Bob}::text$$)::uuid)::text, '{"refunded": 0}', 'room_settle idempotente: no devuelve dos veces');
select tt.eq(tt.suq($$select closed::text from public.rooms where id = [roomA]::uuid$$), 'false', 'la sala del host sigue abierta');

-- el host cierra: cada uno cobra con room_leave
select tt.login('Dave');
select tt.eq(public.room_close(tt.rid('roomE'))::text, '{"ok": true}', 'host cierra la sala E');
select tt.throws($$select public.room_sync([roomE]::uuid, '[]', '[]')$$, 'cerrada', 'room_sync en sala cerrada falla');
select tt.throws($$select public.room_heartbeat([roomE]::uuid)$$, 'cerrada', 'room_heartbeat en sala cerrada falla');
select tt.login('Carol');
select tt.eq(public.room_leave(tt.rid('roomE'))::text, '{"balance": 1500, "refunded": 1500}', 'jugador cobra tras cierre del host');
select tt.login('Dave');
select tt.eq(public.room_leave(tt.rid('roomE'))::text, '{"balance": 1000, "refunded": 1000}', 'el host también cobra su asiento');
select tt.login('Bob');
select tt.throws($$select public.room_join([roomE]::uuid)$$, 'no está disponible', 'no se puede entrar en sala cerrada');
select tt.throws($$select public.room_by_code([codeE])$$, 'No existe ninguna sala', 'room_by_code de sala cerrada falla');
select tt.eq(jsonb_array_length(public.list_rooms() -> 'rooms')::text, '1', 'list_rooms: la cerrada no aparece');

-- si el host sale, la sala se cierra
select tt.login('Alice');
select tt.eq(public.room_join(tt.rid('roomB')) ->> 'chips', '1000', 'el host se sienta en su sala B');
select tt.eq(public.room_leave(tt.rid('roomB')) ->> 'refunded', '1000', 'el host sale y cobra');
select tt.eq(tt.suq($$select closed::text from public.rooms where id = [roomB]::uuid$$), 'true', 'al salir el host la sala se cierra');
select tt.throws($$select public.room_by_code([codeB])$$, 'No existe ninguna sala', 'room_by_code de sala cerrada falla (B)');
-- host que nunca se sentó
create temp table tt_rf as select public.create_room('F', 'holdem', false, 2, 'high', false) -> 'room' as j;
select tt.set('roomF', (select j ->> 'id' from tt_rf));
drop table tt_rf;
select tt.eq(public.room_leave(tt.rid('roomF')) ->> 'refunded', '0', 'host sin asiento: refunded 0');
select tt.eq(tt.suq($$select closed::text from public.rooms where id = [roomF]::uuid$$), 'true', 'y la sala se cierra');

-- salas sin latido
create temp table tt_rh as select public.create_room('H', 'holdem', false, 4, 'low', false) -> 'room' as j;
select tt.set('roomH', (select j ->> 'id' from tt_rh));
select tt.set('codeH', (select j ->> 'code' from tt_rh));
drop table tt_rh;
select tt.su($$update public.rooms set updated_at = now() - interval '3 minutes' where id = [roomH]::uuid$$);
select tt.login('Bob');
select tt.eq(jsonb_array_length(public.list_rooms() -> 'rooms')::text, '1', 'list_rooms: la sala sin latido (> 2 min) no aparece');
select tt.throws($$select public.room_by_code([codeH])$$, 'No existe ninguna sala', 'room_by_code: sala sin latido');
select tt.throws($$select public.room_join([roomH]::uuid)$$, 'no está disponible', 'room_join: sala sin latido');
select tt.login('Alice');
select public.room_heartbeat(tt.rid('roomH'));
select tt.login('Bob');
select tt.eq(jsonb_array_length(public.list_rooms() -> 'rooms')::text, '2', 'tras el latido vuelve a aparecer');
-- recuperación: sala abandonada con jugadores > 5 min -> se cierra y se devuelven las fichas
select tt.su($$update public.profiles set balance = 1000 where id = {Carol}$$);
select tt.login('Carol');
select tt.eq(public.room_join(tt.rid('roomH')) ->> 'chips', '1000', 'Carol se sienta en H');
select tt.eq(public.me() ->> 'balance', '0', 'Carol sin saldo mientras está sentada');
select tt.su($$update public.rooms set updated_at = now() - interval '6 minutes' where id = [roomH]::uuid$$);
select tt.login('Bob');
select tt.eq(jsonb_array_length(public.list_rooms() -> 'rooms')::text, '1', 'list_rooms dispara la limpieza de salas abandonadas');
select tt.eq(tt.suq($$select balance::text from public.profiles where id = {Carol}$$), '1000', 'abandonada: fichas devueltas a Carol');
select tt.eq(tt.suq($$select count(*) from public.room_seats where room_id = [roomH]::uuid$$), '0', 'abandonada: sin asientos');
select tt.eq(tt.suq($$select closed::text from public.rooms where id = [roomH]::uuid$$), 'true', 'abandonada: cerrada');
select tt.login('Carol');
select tt.eq(public.room_leave(tt.rid('roomH'))::text, '{"balance": 1000, "refunded": 0}', 'room_leave tras la limpieza: no devuelve doble');
-- limpieza de salas cerradas antiguas (sin asientos)
select tt.su($$update public.rooms set updated_at = now() - interval '2 days' where id = [roomC]::uuid$$);
select tt.login('Bob');
select public.list_rooms();
select tt.eq(tt.suq($$select count(*) from public.rooms where id = [roomC]::uuid$$), '0', 'las salas cerradas de hace > 1 día se borran');
select tt.eq(tt.suq($$select count(*) from public.rooms where id = [roomA]::uuid$$), '1', 'la sala A abierta sigue existiendo');
-- asiento olvidado en una sala cerrada: al unirse a otra se cobra y libera
select tt.login('Dave');
create temp table tt_rj as select public.create_room('J', 'holdem', false, 4, 'low', false) -> 'room' as j;
select tt.set('roomJ', (select j ->> 'id' from tt_rj));
drop table tt_rj;
select tt.login('Carol');
select tt.eq(public.room_join(tt.rid('roomJ')) ->> 'chips', '1000', 'Carol se sienta en J');
select tt.login('Dave');
select tt.eq(public.room_close(tt.rid('roomJ'))::text, '{"ok": true}', 'Dave cierra J con Carol dentro');
select tt.login('Carol');
select tt.eq(public.room_join(tt.rid('roomA')) ->> 'chips', '1000', 'unirse a otra sala libera y cobra el asiento de la sala cerrada');
select tt.eq(tt.suq($$select count(*) from public.room_seats where room_id = [roomJ]::uuid$$), '0', 'asiento de la sala cerrada liberado');
select tt.eq(public.room_leave(tt.rid('roomA')) ->> 'balance', '1000', 'saldo final de Carol = 1000 (nada se pierde ni se duplica)');

-- una sala con asientos no se puede borrar (sin cascade: nunca se pierden fichas)
reset role;
select tt.su($$insert into public.room_seats (room_id, user_id, buyin, chips) values ([roomA]::uuid, {Dave}, 100, 100)$$);
select tt.throws($$delete from public.rooms where id = [roomA]::uuid$$, 'foreign key', 'FK sin cascade: no se borra una sala con asientos');
select tt.su($$delete from public.room_seats where user_id = {Dave}$$);
select tt.throws($$insert into public.room_seats (room_id, user_id, buyin, chips) values ([roomA]::uuid, {Dave}, 0, 0)$$, 'check', 'CHECK: buy-in > 0');
set role authenticated;

-- ---------------------------------------------------------------------------
-- 9. Storage (bucket avatars)
-- ---------------------------------------------------------------------------
reset role;
select tt.eq(tt.suq($$select public::text || '/' || file_size_limit || '/' || array_to_string(allowed_mime_types, ',') from storage.buckets where id = 'avatars'$$),
  'true/524288/image/png,image/jpeg,image/webp', 'bucket avatars: público, 512 KB, png/jpeg/webp');
select tt.eq(tt.suq($$select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'avatars\_%'$$), '4', '4 políticas de storage para avatars');
set role authenticated;
select tt.login('Alice');
select tt.eq(tt.affected($$insert into storage.objects (bucket_id, name, metadata) values ('avatars', {Alice}::text || '/a.png', '{"size": 1000, "mimetype": "image/png"}')$$)::text, '1', 'storage: subir a mi carpeta');
select tt.eq(tt.affected($$insert into storage.objects (bucket_id, name, metadata) values ('avatars', {Alice}::text || '/b.webp', null)$$)::text, '1', 'storage: subir sin metadatos aún (el bucket limita tamaño y mime)');
select tt.throws($$insert into storage.objects (bucket_id, name, metadata) values ('avatars', {Bob}::text || '/a.png', '{"size": 1000, "mimetype": "image/png"}')$$, 'row-level security', 'storage: no se puede subir a la carpeta de otro');
select tt.throws($$insert into storage.objects (bucket_id, name, metadata) values ('avatars', 'a.png', '{"size": 1000, "mimetype": "image/png"}')$$, 'row-level security', 'storage: no se puede subir a la raíz');
select tt.throws($$insert into storage.objects (bucket_id, name, metadata) values ('avatars', {Alice}::text || '/x/a.png', '{"size": 1000, "mimetype": "image/png"}')$$, 'row-level security', 'storage: sin subcarpetas');
select tt.throws($$insert into storage.objects (bucket_id, name, metadata) values ('avatars', {Alice}::text || '/big.png', '{"size": 600000, "mimetype": "image/png"}')$$, 'row-level security', 'storage: > 512 KB rechazado');
select tt.throws($$insert into storage.objects (bucket_id, name, metadata) values ('avatars', {Alice}::text || '/p.png', '{"size": 100, "mimetype": "text/html"}')$$, 'row-level security', 'storage: mime no permitido');
select tt.throws($$insert into storage.objects (bucket_id, name, metadata) values ('avatars', {Alice}::text || '/p.html', '{"size": 100, "mimetype": "image/png"}')$$, 'row-level security', 'storage: extensión no permitida');
select tt.throws($$insert into storage.objects (bucket_id, name, metadata) values ('otro', {Alice}::text || '/a.png', '{"size": 1, "mimetype": "image/png"}')$$, 'row-level security', 'storage: otros buckets no');
select tt.eq(tt.q($$select count(*) from storage.objects$$), '2', 'storage: solo veo mis archivos');
reset role;
select tt.su($$insert into storage.objects (bucket_id, name, metadata) values ('avatars', {Bob}::text || '/bob.png', '{"size": 10, "mimetype": "image/png"}')$$);
set role authenticated;
select tt.login('Alice');
select tt.eq(tt.q($$select count(*) from storage.objects$$), '2', 'storage: no veo los de Bob');
select tt.eq(tt.affected($$update storage.objects set name = {Alice}::text || '/hack.png' where name = {Bob}::text || '/bob.png'$$)::text, '0', 'storage: no puedo modificar archivos ajenos');
select tt.eq(tt.affected($$delete from storage.objects where name = {Bob}::text || '/bob.png'$$)::text, '0', 'storage: no puedo borrar archivos ajenos');
select tt.throws($$update storage.objects set name = {Bob}::text || '/a.png' where name = {Alice}::text || '/a.png'$$, 'row-level security', 'storage: no puedo mover mi archivo a la carpeta ajena');
select tt.eq(tt.affected($$update storage.objects set metadata = '{"size": 5, "mimetype": "image/jpeg"}' where name = {Alice}::text || '/a.png'$$)::text, '1', 'storage: actualizar el mío');
select tt.eq(tt.affected($$delete from storage.objects where name = {Alice}::text || '/a.png'$$)::text, '1', 'storage: borrar el mío');
select tt.eq(tt.suq($$select count(*) from storage.objects where name = {Bob}::text || '/bob.png'$$), '1', 'el de Bob sigue ahí');

-- ---------------------------------------------------------------------------
-- 9b. Cosméticos de perfil: catálogo, compra, equipar, Sobre del Espejo
-- ---------------------------------------------------------------------------
reset role;
select tt.su($$update public.profiles set balance = 5000 where id = {Alice}$$);
select tt.su($$update public.profiles set balance = 1000 where id = {Bob}$$);
select tt.su($$insert into public.friendships (requester_id, addressee_id, status) values ({Alice}, {Bob}, 'accepted') on conflict do nothing$$);
select tt.eq(tt.suq($$select count(*) from jsonb_array_elements(public._tbc_cosmetics())$$), '55', 'catálogo: 55 cosméticos');
select tt.eq(tt.suq($$select string_agg(k || ':' || n, ',' order by k) from (select e ->> 'kind' k, count(*) n from jsonb_array_elements(public._tbc_cosmetics()) e group by 1) x$$),
  'banner:12,frame:15,portrait:16,title:12', 'catálogo: marcos, retratos, fondos y títulos');
select tt.eq(tt.suq($$select count(*) from jsonb_array_elements(public._tbc_cosmetics()) e where (e ->> 'price')::int = 0$$), '11', 'catálogo: 11 con price 0 (solo sobre)');
select tt.eq(tt.suq($$select count(*) from jsonb_array_elements(public._tbc_cosmetics()) e where e ->> 'rarity' = 'mitico' and (e ->> 'price')::int <> 0$$), '0', 'catálogo: los míticos son price 0');
select tt.eq(tt.suq($$select count(*) from jsonb_array_elements(public._tbc_cosmetics()) e where (e ->> 'id') not like (e ->> 'kind') || '\_%'$$), '0', 'catálogo: id con prefijo de su tipo');
select tt.eq(tt.suq($$select (public._tbc_cosmetic_pack() ->> 'price') || '/' || (public._tbc_cosmetic_pack() ->> 'slots') || '/' || (public._tbc_cosmetic_pack() -> 'odds')::text$$),
  '600/3/{"raro": 0.29, "comun": 0.6, "epico": 0.09, "mitico": 0.02}', 'Sobre del Espejo: precio, huecos y odds');
select tt.eq(tt.suq($$select public._tbc_cosmetic_dust('comun') || ',' || public._tbc_cosmetic_dust('raro') || ',' || public._tbc_cosmetic_dust('epico') || ',' || public._tbc_cosmetic_dust('mitico')$$), '20,50,120,300', 'polvo por duplicado de cosmético');
select tt.eq(tt.suq($$select count(*) from pg_class where oid = 'public.user_cosmetics'::regclass and relrowsecurity$$), '1', 'user_cosmetics con RLS');
select tt.eq(tt.suq($$select count(*) from information_schema.role_table_grants where table_schema = 'public' and table_name = 'user_cosmetics' and grantee in ('anon','authenticated') and privilege_type <> 'SELECT'$$), '0', 'user_cosmetics: solo select para clientes');
select tt.throws($$insert into public.user_cosmetics (user_id, cosmetic_id) values ({Alice}, 'frame_nope')$$, 'check', 'CHECK: cosmetic_id inexistente');
select tt.throws($$update public.profiles set cosmetic_frame = 'title_vidente' where id = {Alice}$$, 'check', 'CHECK: marco con un id de otro tipo');
select tt.throws($$update public.profiles set cosmetic_title = 'nope' where id = {Alice}$$, 'check', 'CHECK: título inexistente');
set role authenticated;
select tt.throws($$select public._tbc_grant_cosmetic({Alice}, 'frame_filo')$$, 'permission denied', '_tbc_grant_cosmetic no ejecutable');
select tt.throws($$select public._tbc_roll_cosmetic()$$, 'permission denied', '_tbc_roll_cosmetic no ejecutable');
select tt.logout();
select tt.throws($$select public.buy_cosmetic('frame_filo')$$, 'iniciar sesión', 'buy_cosmetic sin sesión falla');
select tt.throws($$select public.set_profile_cosmetics(null, null, null, null)$$, 'iniciar sesión', 'set_profile_cosmetics sin sesión falla');

select tt.login('Alice');
select tt.eq(jsonb_array_length(public.get_shop() -> 'cosmetics')::text, '55', 'get_shop: 55 cosméticos');
select tt.eq((select string_agg(k, ',' order by k) from jsonb_object_keys(public.get_shop() -> 'cosmetics' -> 0) k),
  'animated,desc,id,kind,name,owned,price,rarity', 'cosmético de la tienda con forma Cosmetic+owned');
select tt.eq(tt.q($$select count(*) from jsonb_array_elements(public.get_shop() -> 'cosmetics') e where (e ->> 'owned')::boolean$$), '0', 'ningún cosmético poseído al inicio');
select tt.eq((public.get_shop() -> 'cosmeticPack' ->> 'id') || ':' || (public.get_shop() -> 'cosmeticPack' ->> 'price'), 'mirror:600', 'get_shop: cosmeticPack');
select tt.eq(tt.q($$select count(*) from jsonb_array_elements(public.get_shop() -> 'packs') e where e ->> 'id' = 'mirror'$$), '0', 'el Espejo no está entre los sobres de arcanos');
select tt.eq((public.me() -> 'cosmetics')::text, '{"frame": null, "title": null, "banner": null, "portrait": null}', 'me(): cosmetics vacíos');
select tt.eq((public.get_collection() -> 'cosmetics')::text, '[]', 'get_collection: cosmetics vacío');
select tt.eq((public.get_collection() -> 'profileCosmetics')::text, '{"frame": null, "title": null, "banner": null, "portrait": null}', 'get_collection: profileCosmetics vacío');

-- compra
select tt.throws($$select public.buy_cosmetic('nope')$$, 'Cosmético desconocido', 'buy_cosmetic: desconocido');
select tt.throws($$select public.buy_cosmetic(null)$$, 'Cosmético desconocido', 'buy_cosmetic: null');
select tt.throws($$select public.buy_cosmetic('frame_ojo')$$, 'solo sale del Sobre del Espejo', 'buy_cosmetic: price 0 no se compra');
select tt.throws($$select public.buy_cosmetic('portrait_polilla')$$, 'solo sale del Sobre del Espejo', 'buy_cosmetic: mítico no se compra');
select tt.login('Bob');
select tt.throws($$select public.buy_cosmetic('banner_aurora')$$, 'No tienes suficientes', 'buy_cosmetic: saldo insuficiente (2800 > 1000)');
select tt.eq(public.me() ->> 'balance', '1000', 'buy_cosmetic fallido no cobra');
select tt.login('Alice');
select tt.eq(public.buy_cosmetic('frame_filo') ->> 'balance', '4800', 'buy_cosmetic(frame_filo) descuenta 200');
select tt.ok(public.buy_cosmetic('title_aprendiz') -> 'item' = '{"kind": "cosmetic", "id": "title_aprendiz", "isNew": true}'::jsonb, 'buy_cosmetic devuelve item {kind,id,isNew}');
select tt.eq(public.me() ->> 'balance', '4600', 'saldo tras dos compras');
select tt.throws($$select public.buy_cosmetic('frame_filo')$$, 'Ya tienes', 'buy_cosmetic: no se compra dos veces');
select tt.eq(public.me() ->> 'balance', '4600', 'la compra repetida no cobra');
select tt.eq(jsonb_array_length(public.buy_cosmetic('portrait_gato') -> 'cosmetics')::text, '55', 'buy_cosmetic devuelve el catálogo');
select tt.eq((select (e ->> 'owned') from jsonb_array_elements(public.get_shop() -> 'cosmetics') e where e ->> 'id' = 'portrait_gato'), 'true', 'get_shop: owned tras comprar');
select tt.eq((public.get_collection() -> 'cosmetics')::text, '["frame_filo", "portrait_gato", "title_aprendiz"]', 'get_collection: cosmetics poseídos');
select tt.login('Bob');
select tt.eq((select (e ->> 'owned') from jsonb_array_elements(public.get_shop() -> 'cosmetics') e where e ->> 'id' = 'frame_filo'), 'false', 'la compra de Alice no afecta a Bob');
select tt.eq(tt.q($$select count(*) from public.user_cosmetics$$), '0', 'RLS: user_cosmetics no muestra las de otros');
select tt.login('Alice');
select tt.eq(tt.q($$select count(*) from public.user_cosmetics$$), '3', 'RLS: veo mis user_cosmetics');
select tt.throws($$insert into public.user_cosmetics (user_id, cosmetic_id) values ({Alice}, 'banner_tapiz')$$, 'permission denied', 'insert directo en user_cosmetics denegado');
select tt.throws($$update public.profiles set cosmetic_frame = 'frame_filo' where id = {Alice}$$, 'permission denied', 'update directo de cosmetic_frame denegado');

-- equipar
select tt.ok(public.set_profile_cosmetics(p_frame => 'frame_filo', p_title => 'title_aprendiz')
  = '{"profileCosmetics": {"frame": "frame_filo", "portrait": null, "banner": null, "title": "title_aprendiz"}}'::jsonb, 'set_profile_cosmetics: propios');
select tt.ok(public.me() -> 'cosmetics' = '{"frame": "frame_filo", "portrait": null, "banner": null, "title": "title_aprendiz"}'::jsonb, 'me(): cosmetics equipados');
select tt.ok(public.get_collection() -> 'profileCosmetics' = '{"frame": "frame_filo", "portrait": null, "banner": null, "title": "title_aprendiz"}'::jsonb, 'get_collection: profileCosmetics equipados');
select tt.throws($$select public.set_profile_cosmetics(p_portrait => 'portrait_buho')$$, 'No posees', 'set_profile_cosmetics: no lo tengo');
select tt.throws($$select public.set_profile_cosmetics(p_frame => 'frame_filo', p_banner => 'banner_tapiz')$$, 'No posees', 'set_profile_cosmetics: uno ajeno aborta todo');
select tt.throws($$select public.set_profile_cosmetics(p_portrait => 'frame_filo')$$, 'no es de tipo portrait', 'set_profile_cosmetics: tipo equivocado');
select tt.throws($$select public.set_profile_cosmetics(p_title => 'frame_filo')$$, 'no es de tipo title', 'set_profile_cosmetics: tipo equivocado (título)');
select tt.throws($$select public.set_profile_cosmetics(p_frame => 'nope')$$, 'Cosmético desconocido', 'set_profile_cosmetics: desconocido');
select tt.ok(public.me() -> 'cosmetics' = '{"frame": "frame_filo", "portrait": null, "banner": null, "title": "title_aprendiz"}'::jsonb, 'los intentos fallidos no cambian nada');
select tt.ok(public.set_profile_cosmetics(p_portrait => 'portrait_gato') -> 'profileCosmetics'
  = '{"frame": "frame_filo", "portrait": "portrait_gato", "banner": null, "title": "title_aprendiz"}'::jsonb, 'set_profile_cosmetics: lo no enviado no cambia');
select tt.ok(public.set_profile_cosmetics() -> 'profileCosmetics'
  = '{"frame": "frame_filo", "portrait": "portrait_gato", "banner": null, "title": "title_aprendiz"}'::jsonb, 'set_profile_cosmetics sin argumentos: sin cambios');
select tt.login('Bob');
select tt.throws($$select public.set_profile_cosmetics(p_frame => 'frame_filo')$$, 'No posees', 'set_profile_cosmetics: el cosmético de otro usuario no es mío');

-- visibles en el perfil público, búsqueda y amigos
select tt.ok(public.get_profile('Alice') -> 'user' -> 'cosmetics' = '{"frame": "frame_filo", "portrait": "portrait_gato", "banner": null, "title": "title_aprendiz"}'::jsonb, 'get_profile: cosmetics públicos');
select tt.ok((public.search_users('alice') -> 'users' -> 0 -> 'cosmetics') = '{"frame": "frame_filo", "portrait": "portrait_gato", "banner": null, "title": "title_aprendiz"}'::jsonb, 'search_users: cosmetics');
select tt.ok((public.get_friends() -> 'friends' -> 0 -> 'cosmetics') = '{"frame": "frame_filo", "portrait": "portrait_gato", "banner": null, "title": "title_aprendiz"}'::jsonb, 'get_friends: cosmetics');
select tt.eq(tt.q($$select cosmetic_frame from public.profiles where id = {Alice}$$), 'frame_filo', 'cosmetic_frame legible directamente (dato público)');
select tt.login('Alice');
select tt.ok(public.set_profile_cosmetics(null, null, null, null) -> 'profileCosmetics' = '{"frame": null, "portrait": null, "banner": null, "title": null}'::jsonb, 'set_profile_cosmetics: null quita todo');

-- Sobre del Espejo
select tt.su($$select tt.set('b0', (select balance::text from public.profiles where id = {Alice}))$$);
do $do$
declare r jsonb; it jsonb; n int := 0; v_new int := 0;
begin
  perform tt.login('Alice');
  r := public.open_pack('mirror');
  if jsonb_array_length(r -> 'items') <> 3 then raise exception 'FAIL - el Espejo da 3 objetos: %', r; end if;
  if (r ->> 'balance')::bigint <> tt.get('b0')::bigint - 600 then raise exception 'FAIL - el Espejo cuesta 600: %', r; end if;
  for it in select * from jsonb_array_elements(r -> 'items') loop
    if it ->> 'kind' <> 'cosmetic' or not exists (select 1 from jsonb_array_elements(public.get_shop() -> 'cosmetics') e where e ->> 'id' = it ->> 'id') then raise exception 'FAIL - item no válido: %', it; end if;
    if (it ->> 'isNew')::boolean = (it ? 'dust') then raise exception 'FAIL - isNew/dust incoherentes: %', it; end if;
    if (it ->> 'isNew')::boolean then v_new := v_new + 1; end if;
  end loop;
  perform tt.ok(true, 'open_pack(mirror): 3 cosméticos, cobra 600, isNew xor dust');
  if (select count(*) from jsonb_array_elements_text(public.get_collection() -> 'cosmetics') c) <> 3 + v_new then
    raise exception 'FAIL - la colección no suma los nuevos del sobre';
  end if;
  perform tt.ok(true, 'open_pack(mirror): los nuevos quedan en la colección');
end $do$;
select tt.eq(public.me() ->> 'balance', ((select tt.get('b0'))::bigint - 600)::text, 'saldo tras abrir el Espejo');
select tt.login('Bob');
select tt.su($$update public.profiles set balance = 599 where id = {Bob}$$);
select tt.throws($$select public.open_pack('mirror')$$, 'No tienes suficientes', 'open_pack(mirror): saldo insuficiente');
select tt.eq(public.me() ->> 'balance', '599', 'open_pack(mirror) fallido no cobra');
select tt.eq((public.get_collection() -> 'cosmetics')::text, '[]', 'open_pack(mirror) fallido no concede nada');
select tt.su($$update public.profiles set balance = 1000 where id = {Bob}$$);
-- duplicado forzado: el mismo mítico (price 0) en los 3 huecos = 1 nuevo + 2 repetidos con 300 de polvo
select set_config('app.test_cosmetic', 'frame_eclipse', false);
select tt.ok(public.open_pack('mirror') -> 'items' = '[{"kind": "cosmetic", "id": "frame_eclipse", "isNew": true},
  {"kind": "cosmetic", "id": "frame_eclipse", "isNew": false, "dust": 300},
  {"kind": "cosmetic", "id": "frame_eclipse", "isNew": false, "dust": 300}]'::jsonb, 'open_pack(mirror) forzado: nuevo + 2 duplicados con polvo');
select set_config('app.test_cosmetic', '', false);
select tt.eq((public.get_collection() -> 'items' ->> 'polvo'), '600', 'duplicados de cosmético: 2 x 300 de polvo');
select tt.eq((public.get_collection() -> 'cosmetics')::text, '["frame_eclipse"]', 'un cosmético price 0 llega por el sobre');
select tt.eq(tt.suq($$select count(*) from public.user_cosmetics where user_id = {Bob}$$), '1', 'el duplicado no repite la fila');
select tt.eq(public.set_profile_cosmetics(p_frame => 'frame_eclipse') -> 'profileCosmetics' ->> 'frame', 'frame_eclipse', 'se puede equipar un cosmético price 0 conseguido en sobre');
select tt.throws($$select public.buy_cosmetic('frame_eclipse')$$, 'solo sale del Sobre del Espejo', 'sigue sin poder comprarse');
select tt.eq(public.open_pack('moon') ->> 'balance', '250', 'los sobres de arcanos no se ven afectados (1000-600-150)');

-- distribución de la tirada (setting vacío = comportamiento real)
reset role;
select set_config('app.test_cosmetic', '', false);
do $do$
declare i int; n int := 20000; v text; mit int := 0; com int := 0; ids text[] := '{}';
begin
  for i in 1..n loop
    v := public._tbc_roll_cosmetic();
    if public._tbc_cosmetic_kind(v) is null then raise exception 'FAIL - cosmético inválido: %', v; end if;
    if not v = any (ids) then ids := ids || v; end if;
    if public._tbc_cosmetic(v) ->> 'rarity' = 'mitico' then mit := mit + 1; end if;
    if public._tbc_cosmetic(v) ->> 'rarity' = 'comun' then com := com + 1; end if;
  end loop;
  if mit < n * 0.02 * 0.5 or mit > n * 0.02 * 1.8 then raise exception 'FAIL - frecuencia de míticos fuera de rango: % de %', mit, n; end if;
  if com < n * 0.6 * 0.9 or com > n * 0.6 * 1.1 then raise exception 'FAIL - frecuencia de comunes fuera de rango: % de %', com, n; end if;
  if cardinality(ids) <> 55 then raise exception 'FAIL - el Espejo no alcanza todo el catálogo: % de 55', cardinality(ids); end if;
  perform tt.ok(true, format('tirada del Espejo: míticos %s/%s, comunes %s/%s, alcanza los 55 cosméticos', mit, n, com, n));
end $do$;
set role anon;
select tt.throws($$select public.buy_cosmetic('frame_filo')$$, 'permission denied', 'anon: buy_cosmetic denegado');
select tt.throws($$select public.set_profile_cosmetics('frame_filo')$$, 'permission denied', 'anon: set_profile_cosmetics denegado');
select tt.throws($$select count(*) from public.user_cosmetics$$, 'permission denied', 'anon: no lee user_cosmetics');
reset role;

-- ---------------------------------------------------------------------------
-- 10. Anónimo (sin sesión): nada
-- ---------------------------------------------------------------------------
reset role;
set role anon;
select tt.throws($$select public.me()$$, 'permission denied', 'anon: me() denegado');
select tt.throws($$select public.list_rooms()$$, 'permission denied', 'anon: list_rooms() denegado');
select tt.throws($$select public.open_pack('moon')$$, 'permission denied', 'anon: open_pack denegado');
select tt.throws($$select public.get_profile('Alice')$$, 'permission denied', 'anon: get_profile denegado');
select tt.throws($$select count(*) from public.profiles$$, 'permission denied', 'anon: no lee profiles');
select tt.throws($$select count(*) from public.rooms$$, 'permission denied', 'anon: no lee rooms');
select tt.throws($$select count(*) from public.user_cards$$, 'permission denied', 'anon: no lee user_cards');
select tt.throws($$insert into storage.objects (bucket_id, name, metadata) values ('avatars', {Alice}::text || '/z.png', '{"size": 1}')$$, 'row-level security', 'anon: no sube a storage');
reset role;

-- ---------------------------------------------------------------------------
-- 11. El trigger funciona cuando inserta GoTrue (rol supabase_auth_admin, sin acceso a public)
-- ---------------------------------------------------------------------------
reset role;
set role supabase_auth_admin;
insert into auth.users (id, email, raw_user_meta_data)
  values ('00000000-0000-4000-8000-0000000000e1', 'erin@users.toorband.app', '{"username":"Erin"}');
reset role;
select tt.eq(tt.suq($$select username || '/' || balance from public.profiles where id = '00000000-0000-4000-8000-0000000000e1'$$), 'Erin/1000', 'trigger: perfil creado al insertar como supabase_auth_admin');
select tt.eq(tt.suq($$select count(*) from public.user_cards where user_id = '00000000-0000-4000-8000-0000000000e1'$$), '3', 'trigger: 3 arcanos de regalo');

-- ---------------------------------------------------------------------------
-- 13. Ruleta «La Rueda del Destino» (la BD sortea y paga)
-- ---------------------------------------------------------------------------
reset role;
select tt.signup('Rita');
select tt.signup('Rolf');
select tt.signup('Rosa');
select tt.su($$update public.profiles set balance = 5000 where id in ({Rita}, {Rolf}, {Rosa})$$);

-- geometría de apuestas: cobertura y pagos (espejo de shared/roulette.js)
select tt.eq(public._tbc_roulette_cover('straight', '{17}')::text, '{17}', 'ruleta: pleno');
select tt.eq(public._tbc_roulette_cover('split', '{20,17}')::text, '{17,20}', 'ruleta: caballo horizontal (ordena)');
select tt.eq(public._tbc_roulette_cover('split', '{17,18}')::text, '{17,18}', 'ruleta: caballo vertical');
select tt.eq(public._tbc_roulette_cover('split', '{0,2}')::text, '{0,2}', 'ruleta: caballo con 0');
select tt.ok(public._tbc_roulette_cover('split', '{17,19}') is null, 'ruleta: caballo no contiguo');
select tt.ok(public._tbc_roulette_cover('split', '{3,4}') is null, 'ruleta: 3-4 no es caballo (cambio de fila)');
select tt.ok(public._tbc_roulette_cover('split', '{0,4}') is null, 'ruleta: 0-4 no es caballo');
select tt.eq(public._tbc_roulette_cover('street', '{7,8,9}')::text, '{7,8,9}', 'ruleta: transversal');
select tt.ok(public._tbc_roulette_cover('street', '{8,9,10}') is null, 'ruleta: transversal desalineado');
select tt.eq(public._tbc_roulette_cover('street', '{0,2,3}')::text, '{0,2,3}', 'ruleta: trío 0-2-3');
select tt.ok(public._tbc_roulette_cover('street', '{0,1,3}') is null, 'ruleta: 0-1-3 no es trío');
select tt.eq(public._tbc_roulette_cover('corner', '{8,9,11,12}')::text, '{8,9,11,12}', 'ruleta: cuadro');
select tt.ok(public._tbc_roulette_cover('corner', '{0,1,2,3}') is null, 'ruleta: sin cuatro primeros');
select tt.ok(public._tbc_roulette_cover('corner', '{9,10,12,13}') is null, 'ruleta: cuadro que cruza filas');
select tt.eq(public._tbc_roulette_cover('sixline', '{1,2,3,4,5,6}')::text, '{1,2,3,4,5,6}', 'ruleta: seisena');
select tt.ok(public._tbc_roulette_cover('sixline', '{2,3,4,5,6,7}') is null, 'ruleta: seisena imposible');
select tt.eq(array_length(public._tbc_roulette_cover('dozen', '{2}'), 1)::text, '12', 'ruleta: docena');
select tt.eq(public._tbc_roulette_cover('column', '{3}')::text, '{3,6,9,12,15,18,21,24,27,30,33,36}', 'ruleta: 3ª columna');
select tt.eq(array_length(public._tbc_roulette_cover('red', '{}'), 1)::text, '18', 'ruleta: rojo');
select tt.ok(public._tbc_roulette_cover('red', '{1}') is null, 'ruleta: rojo con números sobra');
select tt.ok(public._tbc_roulette_cover('straight', '{37}') is null, 'ruleta: 37 no existe');
select tt.ok(public._tbc_roulette_cover('dozen', '{4}') is null, 'ruleta: docena 4 no existe');
-- invariante: cobertura × (pago + 1) = 36 en TODAS las apuestas (RTP 36/37)
select tt.ok((select bool_and(array_length(public._tbc_roulette_cover(k, n), 1) * (public._tbc_roulette_pay(k) + 1) = 36) from (values
  ('straight', '{0}'::int[]), ('split', '{0,1}'), ('street', '{0,1,2}'), ('corner', '{1,2,4,5}'), ('sixline', '{31,32,33,34,35,36}'),
  ('dozen', '{1}'), ('column', '{2}'), ('red', '{}'), ('black', '{}'), ('odd', '{}'), ('even', '{}'), ('low', '{}'), ('high', '{}')) v(k, n)),
  'ruleta: cobertura × (pago+1) = 36 en las 13 familias');
select tt.eq(public._tbc_roulette_color(0) || public._tbc_roulette_color(32) || public._tbc_roulette_color(17), 'greenredblack', 'ruleta: colores');

-- sala de ruleta
set role authenticated;
select tt.login('Rita');
select tt.throws($$select public.create_room('x', 'roulette', false, 9, 'low', false)$$, 'Jugadores', 'ruleta: máx. 8 jugadores');
create temp table tt_rr as select public.create_room('Rueda', 'roulette', false, 4, 'low', true) -> 'room' as j;
select tt.set('roomR', (select j ->> 'id' from tt_rr));
select tt.eq((select j ->> 'mode' from tt_rr), 'roulette', 'ruleta: create_room acepta el modo');
drop table tt_rr;
select tt.eq(tt.suq($$select bots::text from public.rooms where id = [roomR]::uuid$$), 'false', 'ruleta: sin bots aunque se pidan');
select tt.eq(public.room_join(tt.rid('roomR')) ->> 'chips', '1000', 'ruleta: buy-in 100 × 10');
select tt.login('Rolf');
select tt.eq(public.room_join(tt.rid('roomR')) ->> 'chips', '1000', 'ruleta: segundo jugador');
select tt.login('Rosa');
select tt.throws($$select public.roulette_round([roomR]::uuid)$$, 'No estás sentado', 'ruleta: hay que estar sentado');
select tt.throws($$select public.roulette_round([roomA]::uuid)$$, 'no es de ruleta', 'ruleta: una sala de cartas no vale');
select tt.login('Rita');
select tt.eq(public.roulette_round(tt.rid('roomR')) -> 'round' ->> 'no', '1', 'ruleta: se crea la ronda 1');
select tt.eq(public.roulette_round(tt.rid('roomR')) -> 'round' ->> 'phase', 'betting', 'ruleta: fase de apuestas');
select tt.eq(public.roulette_round(tt.rid('roomR')) -> 'round' -> 'limits' ->> 'maxTotal', '1000', 'ruleta: límites de la mesa (100×base)');
select tt.eq(jsonb_array_length(public.roulette_round(tt.rid('roomR')) -> 'round' -> 'table')::text, '2', 'ruleta: dos jugadores en la mesa');
select tt.throws($$select public.roulette_spin([roomR]::uuid)$$, 'Aún se puede apostar', 'ruleta: no se puede girar antes del plazo');

-- apuestas inválidas
select tt.throws($$select public.roulette_place_bets([roomR]::uuid, '[{"kind":"split","nums":[17,19],"amount":10}]')$$, 'no válida', 'ruleta: caballo no contiguo rechazado');
select tt.throws($$select public.roulette_place_bets([roomR]::uuid, '[{"kind":"straight","nums":[17],"amount":15}]')$$, 'múltiplos', 'ruleta: múltiplos de la ficha mínima');
select tt.throws($$select public.roulette_place_bets([roomR]::uuid, '[{"kind":"straight","nums":[17],"amount":110}]')$$, 'Máximo', 'ruleta: máximo por casilla interior (10×base)');
select tt.throws($$select public.roulette_place_bets([roomR]::uuid, '[{"kind":"red","nums":[],"amount":510}]')$$, 'Máximo', 'ruleta: máximo por casilla exterior (50×base)');
select tt.throws($$select public.roulette_place_bets([roomR]::uuid, '[{"kind":"red","nums":[],"amount":500},{"kind":"black","nums":[],"amount":500},{"kind":"odd","nums":[],"amount":10}]')$$, 'por ronda', 'ruleta: máximo por ronda (100×base)');
select tt.throws($$select public.roulette_place_bets([roomR]::uuid, '[{"kind":"zero","nums":[],"amount":10}]')$$, 'no válida', 'ruleta: tipo desconocido');
select tt.throws($$select public.roulette_place_bets([roomR]::uuid, '[{"kind":"straight","nums":[1],"amount":-10}]')$$, 'no válid', 'ruleta: importe negativo');
select tt.throws($$select public.roulette_place_bets([roomR]::uuid, '{"kind":"red"}')$$, 'no válidas', 'ruleta: lista obligatoria');
select tt.eq(tt.suq($$select count(*) from public.roulette_bets$$), '0', 'ruleta: las apuestas inválidas no dejan filas');

-- apuestas válidas: Rita pleno al 17 (10), rojo (50), docena 2 (20) = 80 · Rolf negro (100)
select tt.eq(public.roulette_place_bets(tt.rid('roomR'), '[{"kind":"straight","nums":[17],"amount":10},{"kind":"red","nums":[],"amount":50},{"kind":"dozen","nums":[2],"amount":20},{"kind":"straight","nums":[17],"amount":10}]') -> 'you' ->> 'total', '90', 'ruleta: junta casillas repetidas (pleno 17 = 20) y suma 90');
select tt.eq(public.roulette_place_bets(tt.rid('roomR'), '[{"kind":"straight","nums":[17],"amount":10},{"kind":"red","nums":[],"amount":50},{"kind":"dozen","nums":[2],"amount":20}]') -> 'you' ->> 'total', '80', 'ruleta: reemplaza TODAS las apuestas anteriores');
select tt.eq(tt.suq($$select count(*) from public.roulette_bets where user_id = {Rita}$$), '3', 'ruleta: 3 casillas guardadas');
select tt.eq(tt.suq($$select chips::text from public.room_seats where user_id = {Rita}$$), '1000', 'ruleta: las fichas no se descuentan hasta girar');
select tt.login('Rolf');
select tt.eq(public.roulette_place_bets(tt.rid('roomR'), '[{"kind":"black","nums":[],"amount":100}]') -> 'you' ->> 'total', '100', 'ruleta: Rolf apuesta a negro');
select tt.eq(jsonb_array_length(public.roulette_round(tt.rid('roomR')) -> 'round' -> 'table' -> 0 -> 'bets')::text, '3', 'ruleta: se ven las apuestas de los demás');
select tt.ok(public.roulette_ready(tt.rid('roomR'), true) ->> 'ok' = 'true', 'ruleta: Rolf listo');
select tt.throws($$select public.roulette_place_bets([roomR]::uuid, '[]')$$, 'confirmado', 'ruleta: confirmadas, ya no se cambian');
select tt.login('Rita');
select tt.ok(public.roulette_ready(tt.rid('roomR'), true) ->> 'ok' = 'true', 'ruleta: Rita lista (todos listos)');
select tt.ok((select (public.roulette_round(tt.rid('roomR')) -> 'round' ->> 'phaseEndsAt')::numeric - (public.roulette_round(tt.rid('roomR')) -> 'round' ->> 'serverNow')::numeric <= 3500), 'ruleta: con todos listos el plazo se acorta a 3 s');

-- girar: plazo vencido (se fuerza) y número forzado = 17 (pleno 35:1 + rojo + docena 2)
reset role;
select tt.su($$update public.roulette_rounds set bets_close_at = now() - interval '1 second' where room_id = [roomR]::uuid$$);
select set_config('app.test_roulette_number', '17', false);
set role authenticated;
select tt.login('Rolf');
select tt.eq(public.roulette_spin(tt.rid('roomR')) -> 'result' ->> 'number', '17', 'ruleta: sale el número forzado');
reset role;
-- 17 es negro: Rita (pleno 17: 10×36 = 360; rojo pierde 50; docena 2 [13-24]: 20×3 = 60) = 1000 - 80 + 420 = 1340 · Rolf (negro 100×2 = 200) = 1000 - 100 + 200 = 1100
select tt.eq(tt.suq($$select chips::text from public.room_seats where user_id = {Rita}$$), '1340', 'ruleta: pagos de Rita (pleno 35:1 + docena 2:1; rojo pierde)');
select tt.eq(tt.suq($$select chips::text from public.room_seats where user_id = {Rolf}$$), '1100', 'ruleta: Rolf cobra negro 1:1');
select tt.eq(tt.suq($$select sum(payout)::text from public.roulette_bets where round_no = 1$$), '620', 'ruleta: pagos registrados por apuesta');
select tt.eq(tt.suq($$select hands || '/' || wins || '/' || biggest_pot from public.profiles where id = {Rita}$$), '1/1/420', 'ruleta: estadísticas de perfil');
select tt.eq(tt.suq($$select rounds || '/' || wagered || '/' || returned || '/' || best_net || '/' || straight_hits from public.user_roulette_stats where user_id = {Rita}$$), '1/80/420/340/1', 'ruleta: user_roulette_stats');
select tt.eq(tt.suq($$select (chips - 1000) from public.room_seats where user_id = {Rita}$$), '340', 'ruleta: balance neto de Rita');
set role authenticated;
select tt.login('Rita');
-- idempotente: pedir el giro otra vez da el mismo resultado y no vuelve a pagar
select tt.eq(public.roulette_spin(tt.rid('roomR')) -> 'result' ->> 'number', '17', 'ruleta: segundo giro devuelve el mismo resultado');
select tt.eq(tt.suq($$select chips::text from public.room_seats where user_id = {Rita}$$), '1340', 'ruleta: sin doble pago');
select tt.eq(public.roulette_round(tt.rid('roomR')) -> 'round' ->> 'no', '2', 'ruleta: ya está programada la ronda 2');
select tt.eq(public.roulette_round(tt.rid('roomR')) -> 'round' ->> 'phase', 'waiting', 'ruleta: la ronda 2 abre tras el giro y el pago');
select tt.eq(public.roulette_round(tt.rid('roomR')) -> 'round' -> 'last' ->> 'number', '17', 'ruleta: el último resultado viaja con el estado');
select tt.eq(public.roulette_round(tt.rid('roomR')) -> 'round' -> 'history' -> 0 ->> 'color', 'black', 'ruleta: historial con color');
select tt.eq(jsonb_array_length(public.roulette_history(tt.rid('roomR'), 20) -> 'history')::text, '1', 'ruleta: roulette_history');
select tt.eq(public.roulette_stats() -> 'stats' ->> 'straightHits', '1', 'ruleta: roulette_stats');
select tt.throws($$select public.roulette_place_bets([roomR]::uuid, '[{"kind":"red","nums":[],"amount":10}]')$$, 'cerradas', 'ruleta: la ronda 2 aún no ha abierto');

-- ronda 2: sin apuestas no gira, reabre el plazo; con apuestas y el 0 pierden las externas
reset role;
select tt.su($$update public.roulette_rounds set bets_open_at = now() - interval '20 seconds', bets_close_at = now() - interval '1 second' where room_id = [roomR]::uuid and round_no = 2$$);
set role authenticated;
select tt.login('Rita');
select tt.eq(public.roulette_spin(tt.rid('roomR')) ->> 'idle', 'true', 'ruleta: sin apuestas no gira');
select tt.eq(public.roulette_round(tt.rid('roomR')) -> 'round' ->> 'no', '2', 'ruleta: se reabre la misma ronda con plazo nuevo');
select tt.eq(public.roulette_round(tt.rid('roomR')) -> 'round' ->> 'phase', 'betting', 'ruleta: en apuestas otra vez');
select public.roulette_place_bets(tt.rid('roomR'), '[{"kind":"red","nums":[],"amount":100},{"kind":"even","nums":[],"amount":100},{"kind":"straight","nums":[0],"amount":10}]');
reset role;
select tt.su($$update public.roulette_rounds set bets_close_at = now() - interval '1 second' where room_id = [roomR]::uuid and round_no = 2$$);
select set_config('app.test_roulette_number', '0', false);
set role authenticated;
select tt.eq(public.roulette_spin(tt.rid('roomR')) -> 'result' ->> 'color', 'green', 'ruleta: sale el 0');
reset role;
-- 1340 - 210 + 10×36 = 1490 (con el 0 pierden las externas; el pleno al 0 paga)
select tt.eq(tt.suq($$select chips::text from public.room_seats where user_id = {Rita}$$), '1490', 'ruleta: con el 0 solo cobra el pleno');
select set_config('app.test_roulette_number', '', false);

-- suma conservada: el dinero que sale del asiento de uno es la casa; nada se crea de la nada
select tt.eq(tt.suq($$select sum(amount - payout)::text from public.roulette_bets where round_no = 2$$), '-150', 'ruleta: ronda 2, la casa pierde 150 (210 apostado, 360 pagado)');

-- sorteo real: uniforme en 0–36 (1 000 sorteos, todos dentro del rango y varios valores distintos)
select tt.ok((select count(distinct public._tbc_rint(0, 36)) > 15 and min(public._tbc_rint(0, 36)) >= 0 and max(public._tbc_rint(0, 36)) <= 36 from generate_series(1, 1000)), 'ruleta: sorteo uniforme dentro de 0–36');

-- un asiento que se levanta antes de girar recupera TODAS sus fichas (no se descuentan al apostar)
reset role;
select tt.su($$update public.roulette_rounds set bets_open_at = now() - interval '2 seconds', bets_close_at = now() + interval '20 seconds' where room_id = [roomR]::uuid and round_no = 3$$);
set role authenticated;
select tt.login('Rolf');
select public.roulette_place_bets(tt.rid('roomR'), '[{"kind":"red","nums":[],"amount":300}]');
select tt.eq(public.room_leave(tt.rid('roomR')) ->> 'refunded', '1100', 'ruleta: quien se levanta antes de girar cobra todas sus fichas');
select tt.login('Rita');
select tt.eq(public.room_leave(tt.rid('roomR')) ->> 'refunded', '1490', 'ruleta: el anfitrión se va y la mesa no se cierra');
select tt.eq(tt.suq($$select closed::text from public.rooms where id = [roomR]::uuid$$), 'false', 'ruleta: la sala sigue abierta sin anfitrión');
-- RLS y permisos
select tt.throws($$select count(*) from public.roulette_bets$$, 'permission denied', 'ruleta: roulette_bets no se lee por tabla');
select tt.throws($$select public._tbc_roulette_cover('red', '{}')$$, 'permission denied', 'ruleta: funciones internas no ejecutables');
reset role;
set role anon;
select tt.throws($$select public.roulette_round(gen_random_uuid())$$, 'permission denied', 'anon: roulette_round denegado');
reset role;

-- ---------------------------------------------------------------------------
-- 14. Tragaperras «El Oráculo» (la BD sortea, cobra y paga; el cliente solo anima)
-- ---------------------------------------------------------------------------
reset role;
select tt.signup('Selene');
select tt.signup('Sirio');
select set_config('app.test_fast', '1', false);

-- lógica pura: vectores dorados (espejo de shared/slots.js; la prueba de Node compara la configuración entera)
select tt.eq(public._tbc_slots_eval(array[0,4,7,17,4], 10) ->> 'lineMult', '0', 'tragaperras: tirada sin premio (golden)');
select tt.eq(public._tbc_slots_eval(array[0,18,7,31,18], 10) ->> 'lineMult', '60', 'tragaperras: premio de línea 60× (golden)');
select tt.eq(public._tbc_slots_eval(array[0,0,7,13,0], 10) ->> 'lineMult', '2', 'tragaperras: premio pequeño 2× (golden)');
select tt.eq(public._tbc_slots_eval(array[6,10,13,23,28], 10) ->> 'wheels', '3', 'tragaperras: tres dispersores (golden)');
select tt.eq(public._tbc_slots_celebration(60, 10, false), 'good', 'tragaperras: 6× es premio «good»');
select tt.eq(public._tbc_slots_celebration(5, 10, false), 'none', 'tragaperras: menos de 1× no se celebra');
select tt.eq(public._tbc_slots_celebration(1000, 10, false), 'epic', 'tragaperras: 100× es épico');
select tt.eq(public._tbc_slots_celebration(1, 10, true), 'jackpot', 'tragaperras: el bote siempre es «jackpot»');
select tt.eq(tt.suq($$select amount_milli::text from public.slot_jackpot where pool_id = 'global'$$), '1000000', 'tragaperras: el bote parte de la semilla (1 000)');

set role authenticated;
select tt.login('Selene');
select set_config('app.test_stops', '0,4,7,17,4', false);
select tt.set('n1', gen_random_uuid()::text);
select tt.eq(public.slots_spin('oraculo', 1, 10, tt.rid('n1')) ->> 'balance', '990', 'tragaperras: cobra la apuesta total (10) al tirar');
select tt.eq(tt.suq($$select amount_milli::text from public.slot_jackpot where pool_id = 'global'$$), '1000250', 'tragaperras: el 2,5 % de la apuesta va al bote');

-- con premio de línea
select set_config('app.test_stops', '0,18,7,31,18', false);
select tt.set('n2', gen_random_uuid()::text);
select tt.set('r2', public.slots_spin('oraculo', 1, 10, tt.rid('n2'))::text);
select tt.eq(tt.get('r2')::jsonb ->> 'balance', '1040', 'tragaperras: cobra 10 y paga 60');
select tt.eq(tt.get('r2')::jsonb ->> 'celebration', 'good', 'tragaperras: celebración «good» para 6×');
select tt.eq(tt.get('r2')::jsonb ->> 'lineWin', '60', 'tragaperras: lineWin 60');
select tt.eq(jsonb_array_length(tt.get('r2')::jsonb -> 'grid')::text, '5', 'tragaperras: la rejilla trae 5 rodillos');
-- reintento con el mismo nonce: mismo resultado, sin cobrar dos veces
select tt.eq(public.slots_spin('oraculo', 1, 10, tt.rid('n2')) ->> 'replay', 'true', 'tragaperras: el nonce repetido devuelve el resultado guardado');
select tt.eq(public.me() ->> 'balance', '1040', 'tragaperras: el reintento no cobra de nuevo');

-- apuestas inválidas: nada se cobra
select tt.set('n3', gen_random_uuid()::text);
select tt.throws($$select public.slots_spin('oraculo', 3, 10, [n3]::uuid)$$, 'Apuesta no válida', 'tragaperras: apuesta por línea fuera de la escala');
select tt.throws($$select public.slots_spin('oraculo', 1, 11, [n3]::uuid)$$, 'Apuesta no válida', 'tragaperras: más de 10 líneas');
select tt.throws($$select public.slots_spin('oraculo', 1, 0, [n3]::uuid)$$, 'Apuesta no válida', 'tragaperras: 0 líneas');
select tt.throws($$select public.slots_spin('otra', 1, 10, [n3]::uuid)$$, 'Máquina desconocida', 'tragaperras: máquina inexistente');
select tt.throws($$select public.slots_spin('oraculo', 1, 10, null)$$, 'nonce', 'tragaperras: sin nonce no se tira');
select tt.eq(public.me() ->> 'balance', '1040', 'tragaperras: las apuestas inválidas no cobran');

-- dispersores: abre la Tirada del Destino; hasta abrirla no se puede tirar
select set_config('app.test_stops', '6,10,13,23,28', false);
select tt.set('n4', gen_random_uuid()::text);
select tt.set('r4', public.slots_spin('oraculo', 1, 10, tt.rid('n4'))::text);
select tt.eq(tt.get('r4')::jsonb ->> 'balance', '1030', 'tragaperras: dispersores, cobra 10 y no paga línea');
select tt.eq(tt.get('r4')::jsonb #>> '{bonus,picks}', '3', 'tragaperras: 3 dispersores = 3 cartas');
select tt.set('bonus', tt.get('r4')::jsonb #>> '{bonus,bonusId}');
select tt.set('n5', gen_random_uuid()::text);
select tt.throws($$select public.slots_spin('oraculo', 1, 10, [n5]::uuid)$$, 'Tirada del Destino', 'tragaperras: no se tira con un bonus sin abrir');
select tt.eq(public.slots_state() #>> '{pendingBonus,picks}', '3', 'tragaperras: el estado recuerda el bonus pendiente');
select tt.throws($$select count(*) from public.slot_bonus$$, 'permission denied', 'tragaperras: el tablero del bonus no se lee por tabla');
reset role;
select tt.eq(tt.suq($$select count(*) from public.slot_bonus where id = [bonus]::uuid and cardinality(cards) = 9$$), '1', 'tragaperras: el bonus reparte 9 cartas en el servidor');
select tt.su($$update public.slot_bonus set cards = '{2,2,4,4,6,8,12,22,50}' where id = [bonus]::uuid$$);
set role authenticated;
select tt.login('Selene');
select tt.eq(public.slots_bonus_pick(tt.rid('bonus'), 7) ->> 'value', '22', 'tragaperras: la carta 7 vale lo que dice el servidor');
select tt.eq(public.slots_bonus_pick(tt.rid('bonus'), 7) ->> 'picksLeft', '2', 'tragaperras: repetir carta no gasta otra elección');
select tt.eq(public.slots_bonus_pick(tt.rid('bonus'), 0) ->> 'picksLeft', '1', 'tragaperras: quedan elecciones');
select tt.throws($$select public.slots_bonus_pick([bonus]::uuid, 9)$$, 'Carta no válida', 'tragaperras: carta fuera del tablero');
select tt.set('rb', public.slots_bonus_pick(tt.rid('bonus'), 8)::text);
select tt.eq(tt.get('rb')::jsonb ->> 'done', 'true', 'tragaperras: tras la última elección termina');
select tt.eq(tt.get('rb')::jsonb ->> 'total', '740', 'tragaperras: paga la suma de las cartas (22+2+50) × apuesta total (10)');
select tt.eq(tt.get('rb')::jsonb ->> 'balance', '1770', 'tragaperras: saldo 1030 + 740');
select tt.eq(public.slots_bonus_pick(tt.rid('bonus'), 3) ->> 'total', '740', 'tragaperras: un bonus cerrado no vuelve a pagar');
select tt.eq(public.me() ->> 'balance', '1770', 'tragaperras: el saldo no cambia tras repetir el bonus');
select tt.eq(jsonb_array_length(tt.get('rb')::jsonb -> 'remaining')::text, '6', 'tragaperras: al terminar se revelan las 6 cartas no elegidas');

-- el bonus de otra persona no se toca
select tt.login('Sirio');
select tt.throws($$select public.slots_bonus_pick([bonus]::uuid, 1)$$, 'No existe', 'tragaperras: otro jugador no puede abrir mi bonus');
select tt.login('Selene');

-- bote: premio al caer, vuelve a la semilla
select set_config('app.test_stops', '0,4,7,17,4', false);
select set_config('app.test_jackpot', '1', false);
select tt.set('n6', gen_random_uuid()::text);
select tt.set('r6', public.slots_spin('oraculo', 1, 10, tt.rid('n6'))::text);
select tt.eq(tt.get('r6')::jsonb #>> '{jackpot,amount}', '1001', 'tragaperras: el bote paga lo acumulado (1 000 + 4 aportes)');
select tt.eq(tt.get('r6')::jsonb ->> 'celebration', 'jackpot', 'tragaperras: celebración de bote');
select tt.eq(tt.get('r6')::jsonb ->> 'balance', '2761', 'tragaperras: saldo 1770 - 10 + 1001');
select tt.eq(tt.get('r6')::jsonb ->> 'pool', '1000', 'tragaperras: el bote vuelve a la semilla');
select set_config('app.test_jackpot', '', false);
select tt.eq(public.jackpot_state() #>> '{wins,0,username}', 'Selene', 'tragaperras: el último ganador sale en el muro');
select tt.eq(public.jackpot_state() ->> 'pool', '1000', 'tragaperras: jackpot_state devuelve el bote actual');

-- historial, estadísticas, bestiario
select tt.eq(jsonb_array_length(public.slots_history(50) -> 'spins')::text, '4', 'tragaperras: el historial tiene las 4 tiradas');
select tt.eq(public.slots_stats() #>> '{stats,spins}', '4', 'tragaperras: estadísticas: 4 tiradas');
select tt.eq(public.slots_stats() #>> '{stats,wagered}', '40', 'tragaperras: estadísticas: 40 apostados');
select tt.ok((public.get_bestiary() -> 'seen') @> '"bonus3"', 'tragaperras: el bestiario anota el bonus de 3');
select tt.ok((public.get_bestiary() -> 'seen') @> '"jackpot"', 'tragaperras: el bestiario anota el bote');

-- misiones: la de «abrir una Tirada del Destino» ya está cumplida y se cobra una sola vez
select tt.eq(public.slots_claim_mission('d_rueda') #>> '{mission,claimed}', 'true', 'tragaperras: misión cobrada');
select tt.eq(public.me() ->> 'balance', '2861', 'tragaperras: la misión paga 100 Óbolos');
select tt.throws($$select public.slots_claim_mission('d_rueda')$$, 'Ya has cobrado', 'tragaperras: no se cobra dos veces');
select tt.throws($$select public.slots_claim_mission('d_oraculo')$$, 'Aún no', 'tragaperras: misión incompleta');
select tt.throws($$select public.slots_claim_mission('inventada')$$, 'no válida', 'tragaperras: misión inexistente');

-- saldo insuficiente
reset role;
select tt.su($$update public.profiles set balance = 5 where id = {Sirio}$$);
set role authenticated;
select tt.login('Sirio');
select tt.set('n7', gen_random_uuid()::text);
select tt.throws($$select public.slots_spin('oraculo', 1, 10, [n7]::uuid)$$, 'suficientes', 'tragaperras: sin saldo no se tira');
select tt.eq(public.me() ->> 'balance', '5', 'tragaperras: sin saldo no cobra');

-- límite diario voluntario: bajar es inmediato, subir tarda 24 h
select tt.login('Selene');
select tt.eq(public.set_play_limits(60, null) #>> '{limits,dailyWager}', '60', 'tragaperras: poner un límite diario es inmediato');
select tt.set('n8', gen_random_uuid()::text);
select tt.throws($$select public.slots_spin('oraculo', 5, 10, [n8]::uuid)$$, 'límite', 'tragaperras: el límite diario frena (40 hoy + 50 > 60)');
select tt.eq(public.set_play_limits(1000, null) #>> '{limits,dailyWager}', '60', 'tragaperras: subir el límite no es inmediato');
select tt.ok((public.get_play_limits() #> '{limits,pending}') <> 'null'::jsonb, 'tragaperras: la subida queda pendiente 24 h');
select tt.eq(public.set_play_limits(40, 90) #>> '{limits,dailyWager}', '40', 'tragaperras: bajar el límite es inmediato');
select tt.eq(public.get_play_limits() #>> '{limits,breakMinutes}', '90', 'tragaperras: descanso configurable');
select tt.throws($$select public.set_play_limits(5, null)$$, 'entre 10', 'tragaperras: límite mínimo');
select tt.throws($$select public.set_play_limits(null, 30)$$, '45, 60 o 90', 'tragaperras: descanso fuera de la escala');

-- RLS y permisos
select tt.throws($$select public._tbc_slots_eval(array[0,0,0,0,0], 10)$$, 'permission denied', 'tragaperras: funciones internas no ejecutables');
select tt.eq(tt.q($$select count(*) from public.slot_spins$$), '4', 'tragaperras: solo ve sus propias tiradas');
select tt.login('Sirio');
select tt.eq(tt.q($$select count(*) from public.slot_spins$$), '0', 'tragaperras: otro jugador no ve las tiradas ajenas');
select tt.throws($$insert into public.slot_jackpot (pool_id, amount_milli, seed) values ('x', 1, 1)$$, 'permission denied', 'tragaperras: el bote no se escribe desde el cliente');
select tt.throws($$update public.profiles set balance = 99999 where id = {Sirio}$$, 'permission denied', 'tragaperras: el saldo no se toca desde el cliente');
reset role;
set role anon;
select tt.throws($$select public.slots_spin('oraculo', 1, 1, gen_random_uuid())$$, 'permission denied', 'anon: slots_spin denegado');
select tt.throws($$select public.slots_state()$$, 'permission denied', 'anon: slots_state denegado');
reset role;
select set_config('app.test_stops', '', false);
select set_config('app.test_fast', '', false);


-- ---------------------------------------------------------------------------
-- Resumen
-- ---------------------------------------------------------------------------
\o
\pset tuples_only on
select 'ok - ' || msg from tt.results order by n;
select 'TESTS OK: ' || count(*) || ' comprobaciones' from tt.results;
