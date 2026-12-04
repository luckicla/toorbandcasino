-- =============================================================================
-- Toorband Casino · esquema Supabase (Postgres)
-- Moneda ficticia (Óbolos). Sin dinero real, nunca.
--
-- Idempotente: se puede pegar y ejecutar varias veces en el SQL Editor.
-- Contrato: ../SUPABASE.md y ../CONTRACT.md. Economía de referencia:
-- server/shop.js, server/api/*.js, server/rooms.js, shared/packs.js, shared/arcana.js.
--
-- Seguridad:
--   * RLS activado en todas las tablas; los clientes solo LEEN lo permitido.
--   * Sin insert/update/delete directos para anon/authenticated (revoke).
--   * Toda escritura va por RPC `security definer` con auth.uid().
--   * Las RPC solo se pueden ejecutar con rol authenticated.
--   * Aleatoriedad con CSPRNG (gen_random_uuid), no con random().
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Datos estáticos (catálogo de arcanos, sobres) y utilidades puras
-- -----------------------------------------------------------------------------

-- Rareza de cada arcano (ids de shared/arcana.js).
create or replace function public._tbc_arcana() returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select '{
    "fool":"mitico","magician":"epico","high_priestess":"raro","empress":"comun",
    "emperor":"raro","hierophant":"raro","lovers":"raro","chariot":"epico",
    "strength":"comun","hermit":"comun","wheel":"raro","justice":"comun",
    "hanged_man":"comun","death":"epico","temperance":"comun","devil":"epico",
    "tower":"raro","star":"comun","moon":"comun","sun":"raro",
    "judgement":"epico","world":"mitico"
  }'::jsonb
$$;

create or replace function public._tbc_rarity(p_id text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select public._tbc_arcana() ->> p_id
$$;

create or replace function public._tbc_cards_of(p_rarity text) returns text[]
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(array_agg(key order by key), '{}'::text[])
  from jsonb_each_text(public._tbc_arcana()) where value = p_rarity
$$;

-- Sobres (shared/packs.js). Incluye itemChance y dust (internos).
create or replace function public._tbc_packs() returns jsonb
language sql immutable set search_path = public, pg_temp as $f$
  select '[
    {"id":"moon","name":"Sobre de La Luna","arcana":"moon","price":150,"cards":3,
     "odds":{"comun":0.76,"raro":0.2,"epico":0.035,"mitico":0.005},
     "guarantee":null,"itemChance":0.18,"dust":[8,20],
     "desc":"Tres presagios bajo la luna. Lo común abunda; lo raro acecha."},
    {"id":"star","name":"La Estrella","arcana":"star","price":400,"cards":4,
     "odds":{"comun":0.58,"raro":0.3,"epico":0.1,"mitico":0.02},
     "guarantee":null,"itemChance":0.2,"dust":[15,40],
     "desc":"Cuatro luces en la noche. Mejores augurios para el buscador paciente."},
    {"id":"sun","name":"El Sol","arcana":"sun","price":900,"cards":5,
     "odds":{"comun":0.42,"raro":0.38,"epico":0.16,"mitico":0.04},
     "guarantee":{"minRarity":"raro"},"itemChance":0.22,"dust":[30,80],
     "desc":"Cinco cartas a pleno día. Un arcano raro o superior garantizado."},
    {"id":"world","name":"El Mundo","arcana":"world","price":2000,"cards":5,
     "odds":{"comun":0.22,"raro":0.42,"epico":0.28,"mitico":0.08},
     "guarantee":{"minRarity":"epico"},"itemChance":0.25,"dust":[60,150],
     "desc":"Cinco cartas del orbe entero. Un arcano épico o superior garantizado."}
  ]'::jsonb
$f$;

-- Barajas (shared/decks.js): id, precio en Óbolos (0 = gratuita, la tienen todos). La exótica solo sale de sobres.
create or replace function public._tbc_decks() returns jsonb
language sql immutable set search_path = public, pg_temp as $f$
  select '[
    {"id":"grabado","name":"Grabado","desc":"Xilografía sobre pergamino: la baraja de la casa, con calaveras, rayos y ojos que todo lo ven.","price":0,"theme":"xilografía","exoticName":"Grabado"},
    {"id":"talavera","name":"Azulejo de Talavera","desc":"Cerámica esmaltada en azul cobalto y ocre, con cenefas de azulejo sevillano.","price":300,"theme":"cerámica","exoticName":"Lustre Real"},
    {"id":"marselles","name":"Xilografía de Marsella","desc":"Tintas planas, trazo grueso y reyes de otro siglo: el tarot de siempre, hecho baraja.","price":450,"theme":"tarot","exoticName":"Marsella de Oro Batido"},
    {"id":"minimal","name":"Monolito","desc":"Blanco, negro y geometría pura. Ni un trazo de más.","price":500,"theme":"minimalista","exoticName":"Monolito Prismático"},
    {"id":"pixel","name":"Bit de Medianoche","desc":"Píxeles gordos, paleta de 8 bits y héroes de cartucho.","price":800,"theme":"retro 8-bit","exoticName":"Arcade CRT"},
    {"id":"herbolario","name":"Herbario del Alba","desc":"Hojas prensadas, flores y notas del herbolario sobre papel de algodón.","price":900,"theme":"botánica","exoticName":"Jardín Lunar"},
    {"id":"nordica","name":"Runas del Norte","desc":"Piedra tallada, nudos nórdicos y runas que susurran destino.","price":1000,"theme":"nórdico","exoticName":"Aurora Rúnica"},
    {"id":"cartografia","name":"Atlas del Navegante","desc":"Cartas náuticas, rosas de los vientos y rutas hacia lo desconocido.","price":1100,"theme":"mapas antiguos","exoticName":"Mapa del Tesoro"},
    {"id":"ouija","name":"Tablero de las Ánimas","desc":"Madera quemada, alfabeto espiritista y una plancheta que no deja de moverse.","price":1200,"theme":"espiritismo","exoticName":"Médium Ectoplásmico"},
    {"id":"alquimia","name":"Opus Magnum","desc":"Tinta sepia, símbolos alquímicos y el eterno intento de convertir plomo en oro.","price":1300,"theme":"alquimia","exoticName":"Piedra Filosofal"},
    {"id":"sakura","name":"Sumi de Sakura","desc":"Tinta sumi-e, washi y pétalos de cerezo. Silencio entre pinceladas.","price":1400,"theme":"japonés","exoticName":"Sakura Nocturna"},
    {"id":"vitral","name":"Vitral del Réquiem","desc":"Cristales de colores entre plomos negros, como un rosetón de catedral.","price":1500,"theme":"gótico","exoticName":"Vitral Solar"},
    {"id":"muertos","name":"Catrina de Cempasúchil","desc":"Calaveras floridas, papel picado y la fiesta de los que ya se fueron.","price":1600,"theme":"día de muertos","exoticName":"Noche de Ánimas"},
    {"id":"nouveau","name":"Lirio Nouveau","desc":"Líneas de látigo, lirios y damas de cabellos infinitos, a lo modernista.","price":1700,"theme":"art nouveau","exoticName":"Pavo Real Iridiscente"},
    {"id":"steampunk","name":"Autómata de Latón","desc":"Engranajes, remaches y aviadores con gafas de cobre.","price":1900,"theme":"steampunk","exoticName":"Autómata de Vapor"},
    {"id":"hielo","name":"Cristal de Escarcha","desc":"Facetas de hielo, copos fractales y reyes de nieve eterna.","price":2000,"theme":"hielo","exoticName":"Cristal Eterno"},
    {"id":"egipcia","name":"Sarcófago de Lapislázuli","desc":"Oro, turquesa y jeroglíficos del reino de las dos tierras.","price":2200,"theme":"egipcio","exoticName":"Tumba de Oro Vivo"},
    {"id":"carmesi","name":"Espinas Carmesí","desc":"Rosas con espinas, sangre sobre negro y reyes que nunca duermen.","price":2400,"theme":"gótico carmesí","exoticName":"Obsidiana y Brasas"},
    {"id":"synthwave","name":"Medianoche Synthwave","desc":"Neón, rejilla y sol poniente en una autopista de 1986.","price":2600,"theme":"neón","exoticName":"Neón Cromado"},
    {"id":"cosmica","name":"Firmamento Errante","desc":"Constelaciones que dibujan los palos y reyes hechos de estrellas.","price":2800,"theme":"cósmico","exoticName":"Nebulosa Viva"},
    {"id":"deco","name":"Oro Déco","desc":"Abanicos dorados, simetría y lujo de salón de los años veinte.","price":3000,"theme":"art déco","exoticName":"Oro Líquido"}
  ]'::jsonb
$f$;

create or replace function public._tbc_deck_price(p_id text) returns int
language sql immutable set search_path = public, pg_temp as $$
  select (e ->> 'price')::int from jsonb_array_elements(public._tbc_decks()) e where e ->> 'id' = p_id
$$;

-- Cosméticos de perfil (shared/cosmetics.js, generado de COSMETICS): id, tipo, rareza, precio (0 = solo en el Sobre del Espejo).
create or replace function public._tbc_cosmetics() returns jsonb
language sql immutable set search_path = public, pg_temp as $f$
  select '[
    {"id":"frame_filo","kind":"frame","name":"Filo de Oro Viejo","desc":"Un aro de oro gastado con festón carmesí. Discreto, pero tiene clase.","rarity":"comun","price":200,"animated":false},
    {"id":"frame_cadenas","kind":"frame","name":"Cadenas de Oro","desc":"Eslabones de oro y un candado al pie: quien lo lleva no se deja soltar.","rarity":"comun","price":300,"animated":false},
    {"id":"frame_espinas","kind":"frame","name":"Corona de Espinas y Rosas","desc":"Zarzas trenzadas y rosas de sangre alrededor de tu rostro.","rarity":"comun","price":450,"animated":false},
    {"id":"frame_velas","kind":"frame","name":"Anillo de Velas","desc":"Cera derretida, una calavera y nueve llamas que titilan sin descanso.","rarity":"raro","price":700,"animated":true},
    {"id":"frame_fatuas","kind":"frame","name":"Llamas Fatuas","desc":"Fuegos azules de camposanto que bailan alrededor del avatar.","rarity":"raro","price":800,"animated":true},
    {"id":"frame_engranaje","kind":"frame","name":"Engranaje Alquímico","desc":"Latón, remaches y piñones que engranan de verdad.","rarity":"raro","price":950,"animated":true},
    {"id":"frame_vitral","kind":"frame","name":"Rosetón de Vitral","desc":"Cristales de catedral entre plomos negros; la luz los recorre.","rarity":"raro","price":1100,"animated":true},
    {"id":"frame_calaveras","kind":"frame","name":"Danza de Calaveras","desc":"Ocho calaveras con rosa que no paran de bailar.","rarity":"raro","price":1200,"animated":true},
    {"id":"frame_uroboros","kind":"frame","name":"Uróboros","desc":"La serpiente que se muerde la cola gira eternamente.","rarity":"epico","price":1800,"animated":true},
    {"id":"frame_runas","kind":"frame","name":"Círculo de Runas","desc":"Dos anillos de runas que orbitan en sentidos opuestos.","rarity":"epico","price":2000,"animated":true},
    {"id":"frame_polilla","kind":"frame","name":"Alas de Polilla","desc":"Alas de esfinge que aletean tras tu retrato, con antenas plumosas.","rarity":"epico","price":2300,"animated":true},
    {"id":"frame_constelacion","kind":"frame","name":"Constelaciones","desc":"Un cielo nocturno donde las estrellas se encienden una a una.","rarity":"epico","price":2600,"animated":true},
    {"id":"frame_ojo","kind":"frame","name":"El Ojo Vigilante","desc":"Un ojo dorado que parpadea y mira a todas partes. Solo en el Sobre del Espejo.","rarity":"epico","price":0,"animated":true},
    {"id":"frame_eclipse","kind":"frame","name":"Eclipse Total","desc":"Luna negra y corona solar viva. Solo en el Sobre del Espejo.","rarity":"mitico","price":0,"animated":true},
    {"id":"frame_aura","kind":"frame","name":"Aura Mítica","desc":"Rayos de oro y carmesí que giran en torno al elegido. Solo en el Sobre del Espejo.","rarity":"mitico","price":0,"animated":true},
    {"id":"portrait_gato","kind":"portrait","name":"Gato de Medianoche","desc":"Ojos de fósforo, luna en la frente y collar de seda roja.","rarity":"comun","price":300,"animated":false},
    {"id":"portrait_buho","kind":"portrait","name":"Búho Lunar","desc":"Vigía de las noches claras, con ojos como dos soles pequeños.","rarity":"comun","price":400,"animated":false},
    {"id":"portrait_azucar","kind":"portrait","name":"Calavera de Azúcar","desc":"Flores, caléndulas y una sonrisa cosida: la fiesta de los que ya se fueron.","rarity":"comun","price":500,"animated":false},
    {"id":"portrait_bufon","kind":"portrait","name":"El Bufón Encadenado","desc":"Mitad risa, mitad llanto, con grilletes de oro al cuello.","rarity":"raro","price":700,"animated":false},
    {"id":"portrait_dama","kind":"portrait","name":"La Dama Velada","desc":"Encaje negro, rosa marchita y una lágrima que no cae.","rarity":"raro","price":800,"animated":false},
    {"id":"portrait_cuervo","kind":"portrait","name":"El Cuervo Coronado","desc":"Rey de las ruinas, de ojo carmesí, bajo una luna enorme.","rarity":"raro","price":900,"animated":true},
    {"id":"portrait_alquimista","kind":"portrait","name":"El Alquimista","desc":"Gafas de latón, barba de nieve y un matraz que no deja de burbujear.","rarity":"raro","price":1000,"animated":true},
    {"id":"portrait_ciervo","kind":"portrait","name":"Ciervo Astado","desc":"Sus astas llevan luces de estrella en cada punta.","rarity":"raro","price":1200,"animated":true},
    {"id":"portrait_vidente","kind":"portrait","name":"La Vidente","desc":"Tercer ojo abierto y una bola de cristal que respira.","rarity":"epico","price":1600,"animated":true},
    {"id":"portrait_barquero","kind":"portrait","name":"El Barquero","desc":"Cruza la laguna negra con su linterna y una moneda por pasaje.","rarity":"epico","price":1900,"animated":true},
    {"id":"portrait_serpiente","kind":"portrait","name":"Serpiente Áurea","desc":"Cobra de oro batido que se alza ante un sol de desierto.","rarity":"epico","price":2200,"animated":true},
    {"id":"portrait_medusa","kind":"portrait","name":"Medusa de Mármol","desc":"Piedra fría remendada con oro: sus ojos aún brillan.","rarity":"epico","price":2500,"animated":true},
    {"id":"portrait_automata","kind":"portrait","name":"Autómata","desc":"Latón, engranajes y una llave que nunca deja de dar cuerda. Solo en el Sobre del Espejo.","rarity":"epico","price":0,"animated":true},
    {"id":"portrait_polilla","kind":"portrait","name":"Polilla Esfinge","desc":"Una calavera en el tórax y alas de ceniza. Solo en el Sobre del Espejo.","rarity":"mitico","price":0,"animated":true},
    {"id":"portrait_espectro","kind":"portrait","name":"Espectro","desc":"Una corona rota, cadenas y un lamento azul. Solo en el Sobre del Espejo.","rarity":"mitico","price":0,"animated":true},
    {"id":"portrait_ojo","kind":"portrait","name":"El Ojo","desc":"Lo ve todo; ahora te ve a ti. Solo en el Sobre del Espejo.","rarity":"mitico","price":0,"animated":true},
    {"id":"banner_tapiz","kind":"banner","name":"Tapiz de Tarot","desc":"Hilo de oro sobre carmesí: soles, lunas, ojos y cartas.","rarity":"comun","price":300,"animated":false},
    {"id":"banner_grimorio","kind":"banner","name":"Papel de Grimorio","desc":"Un viejo libro de hechizos cuya escritura aparece sola.","rarity":"comun","price":450,"animated":true},
    {"id":"banner_cielo","kind":"banner","name":"Cielo Estrellado","desc":"Una noche inmensa que gira muy despacio sobre un campanario.","rarity":"raro","price":700,"animated":true},
    {"id":"banner_niebla","kind":"banner","name":"Niebla de Cementerio","desc":"Lápidas, cruces y una niebla que se arrastra entre ellas.","rarity":"raro","price":800,"animated":true},
    {"id":"banner_mar","kind":"banner","name":"Mar Negro","desc":"Olas de tinta y la luna temblando en el agua; un barco fantasma al fondo.","rarity":"raro","price":900,"animated":true},
    {"id":"banner_pergamino","kind":"banner","name":"Pergamino Quemado","desc":"Los bordes aún brillan como brasas bajo un sello alquímico.","rarity":"raro","price":1100,"animated":true},
    {"id":"banner_rosas","kind":"banner","name":"Jardín de Rosas Negras","desc":"Zarzas, rosas de sombra y pétalos que caen sin hacer ruido.","rarity":"raro","price":1200,"animated":true},
    {"id":"banner_vitral","kind":"banner","name":"Vitral Gótico","desc":"Cinco ventanales de catedral con la luz cambiando entre los cristales.","rarity":"epico","price":1700,"animated":true},
    {"id":"banner_mapa","kind":"banner","name":"Mapa Celeste Alquímico","desc":"Un astrolabio de oro cuyos anillos giran en sentidos contrarios.","rarity":"epico","price":2000,"animated":true},
    {"id":"banner_velas","kind":"banner","name":"Bosque de Velas","desc":"Cientos de llamas en tres filas, y cera derretida a sus pies.","rarity":"epico","price":2400,"animated":true},
    {"id":"banner_aurora","kind":"banner","name":"Aurora Carmesí","desc":"Cortinas rojas de luz ondulando sobre montañas dormidas.","rarity":"epico","price":2800,"animated":true},
    {"id":"banner_nebulosa","kind":"banner","name":"Nebulosa Dorada","desc":"Polvo de oro y brasas a la deriva alrededor de una estrella naciente. Solo en el Sobre del Espejo.","rarity":"mitico","price":0,"animated":true},
    {"id":"title_aprendiz","kind":"title","name":"Aprendiz de Arcanos","desc":"Todos empezamos barajando sin saber qué cartas salen.","rarity":"comun","price":200,"animated":false},
    {"id":"title_vidente","kind":"title","name":"Vidente","desc":"Ves lo que viene… a veces.","rarity":"comun","price":300,"animated":false},
    {"id":"title_tahur","kind":"title","name":"Tahúr del Abismo","desc":"Juega donde nadie más se atreve.","rarity":"raro","price":700,"animated":false},
    {"id":"title_hijoluna","kind":"title","name":"Hijo de la Luna","desc":"La suerte te alumbra de noche.","rarity":"raro","price":800,"animated":false},
    {"id":"title_cartomante","kind":"title","name":"Cartomante de Medianoche","desc":"Lee el futuro en cada mano repartida.","rarity":"raro","price":900,"animated":false},
    {"id":"title_alma","kind":"title","name":"Alma en Prenda","desc":"Lo apostó todo; la casa aún lo guarda.","rarity":"raro","price":1000,"animated":false},
    {"id":"title_senor","kind":"title","name":"Señor de los Arcanos","desc":"Los veintidós arcanos te obedecen.","rarity":"epico","price":1800,"animated":false},
    {"id":"title_destino","kind":"title","name":"Portador del Destino","desc":"Lleva la rueda en el bolsillo.","rarity":"epico","price":2200,"animated":false},
    {"id":"title_conde","kind":"title","name":"Conde de Ceniza","desc":"Reina sobre lo que otros perdieron.","rarity":"epico","price":2600,"animated":false},
    {"id":"title_nigromante","kind":"title","name":"Nigromante del Tapete","desc":"Resucita manos muertas. Solo en el Sobre del Espejo.","rarity":"epico","price":0,"animated":false},
    {"id":"title_espejo","kind":"title","name":"Reflejo sin Rostro","desc":"En el espejo, nadie te devuelve la mirada. Solo en el Sobre del Espejo.","rarity":"mitico","price":0,"animated":true},
    {"id":"title_ojo","kind":"title","name":"El Ojo que Todo lo Ve","desc":"Nada se le escapa a la mesa. Solo en el Sobre del Espejo.","rarity":"mitico","price":0,"animated":true}
  ]'::jsonb
$f$;

-- Entrada del catálogo (o null).
create or replace function public._tbc_cosmetic(p_id text) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select e from jsonb_array_elements(public._tbc_cosmetics()) e where e ->> 'id' = p_id
$$;

create or replace function public._tbc_cosmetic_kind(p_id text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select public._tbc_cosmetic(p_id) ->> 'kind'
$$;

-- Sobre del Espejo (COSMETIC_PACK) y polvo por duplicado (COSMETIC_DUPE_DUST).
create or replace function public._tbc_cosmetic_pack() returns jsonb
language sql immutable set search_path = public, pg_temp as $f$
  select '{"id":"mirror","name":"Sobre del Espejo","price":600,"slots":3,
    "odds":{"comun":0.6,"raro":0.29,"epico":0.09,"mitico":0.02},
    "desc":"Tres reflejos del otro lado: marcos, retratos, fondos y títulos. Aquí, y solo aquí, viven los míticos."}'::jsonb
$f$;

create or replace function public._tbc_cosmetic_dust(p_rarity text) returns int
language sql immutable set search_path = public, pg_temp as $$
  select case p_rarity when 'comun' then 20 when 'raro' then 50 when 'epico' then 120 when 'mitico' then 300 else 0 end
$$;

-- Probabilidad por sobre de que salga una baraja exótica al azar (EXOTIC_ODDS de shared/decks.js).
create or replace function public._tbc_exotic_odds() returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select '{"moon":0.003,"star":0.008,"sun":0.015,"world":0.03}'::jsonb
$$;

-- Polvo por duplicado a nivel máximo / coste de crear, por rareza.
create or replace function public._tbc_dupe_dust(p_rarity text) returns int
language sql immutable set search_path = public, pg_temp as $$
  select case p_rarity when 'comun' then 10 when 'raro' then 25 when 'epico' then 60 when 'mitico' then 150 else 0 end
$$;

create or replace function public._tbc_craft_cost(p_rarity text) returns int
language sql immutable set search_path = public, pg_temp as $$
  select case p_rarity when 'comun' then 40 when 'raro' then 100 when 'epico' then 250 when 'mitico' then 600 else 0 end
$$;

-- Unidad de apuesta base (apuesta mínima en blackjack = ciega grande en hold'em).
create or replace function public._tbc_stake_base(p_stakes text) returns int
language sql immutable set search_path = public, pg_temp as $$
  select case p_stakes when 'low' then 10 when 'mid' then 50 when 'high' then 250 else null end
$$;

-- Float en [0,1) con CSPRNG (48 bits de un uuid v4; los 12 primeros hex son aleatorios puros).
create or replace function public._tbc_rand() returns double precision
language sql volatile set search_path = public, pg_temp as $$
  select (('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))::bit(48)::bigint)::double precision
         / 281474976710656.0
$$;

-- Entero inclusivo [a,b].
create or replace function public._tbc_rint(p_a int, p_b int) returns int
language sql volatile set search_path = public, pg_temp as $$
  select p_a + floor(public._tbc_rand() * (p_b - p_a + 1))::int
$$;

-- Quita caracteres de control y marcas bidi (como cleanText de server/users.js).
create or replace function public._tbc_clean_text(p_s text, p_multiline boolean default false) returns text
language plpgsql immutable set search_path = public, pg_temp as $$
declare t text := normalize(coalesce(p_s, ''), NFC);
begin
  if p_multiline then
    t := regexp_replace(t, '[\x01-\x09\x0b-\x1f\x7f‎‏‪-‮⁦-⁩]', '', 'g');
  else
    t := regexp_replace(t, '[\x01-\x1f\x7f‎‏‪-‮⁦-⁩]', ' ', 'g');
  end if;
  return regexp_replace(t, '^\s+|\s+$', '', 'g');
end $$;

-- Nivel a partir del xp (db.js xpToLevel).
create or replace function public._tbc_xp_level(p_xp bigint) returns int
language sql immutable set search_path = public, pg_temp as $$
  select 1 + floor(sqrt(greatest(p_xp, 0)::double precision / 100))::int
$$;

-- -----------------------------------------------------------------------------
-- 2. Tablas
-- -----------------------------------------------------------------------------

create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text not null check (username ~ '^[a-zA-Z0-9_]{3,20}$'),
  display_name text check (display_name is null or char_length(display_name) <= 32),
  bio          text not null default '' check (char_length(bio) <= 280),
  avatar_url   text check (avatar_url is null or char_length(avatar_url) <= 500),
  balance      bigint not null default 1000 check (balance >= 0),
  level        int not null default 1 check (level >= 1),
  xp           bigint not null default 0 check (xp >= 0),
  hands        int not null default 0 check (hands >= 0),
  wins         int not null default 0 check (wins >= 0),
  biggest_pot  bigint not null default 0 check (biggest_pot >= 0),
  created_at   timestamptz not null default now()
);
create unique index if not exists profiles_username_lower_key on public.profiles (lower(username));

create table if not exists public.user_cards (
  user_id uuid not null references public.profiles (id) on delete cascade,
  card_id text not null check (public._tbc_rarity(card_id) is not null),
  level   smallint not null default 1 check (level between 1 and 3),
  copies  int not null default 0 check (copies >= 0),
  foil    boolean not null default false,
  primary key (user_id, card_id)
);

create table if not exists public.user_items (
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_id text not null check (item_id in ('glifo_menor', 'glifo_mayor', 'polvo')),
  qty     bigint not null default 0 check (qty >= 0),
  primary key (user_id, item_id)
);

create table if not exists public.loadouts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  cards   text[] not null default '{}' check (cardinality(cards) <= 3)
);

-- Baraja equipada (barajas/skins). La gratuita `grabado` la tienen todos.
alter table public.profiles add column if not exists equipped_deck text not null default 'grabado'
  check (public._tbc_deck_price(equipped_deck) is not null);
alter table public.profiles add column if not exists equipped_exotic boolean not null default false;

-- Cosméticos de perfil equipados (ids o null). El tipo del id debe coincidir con la columna.
alter table public.profiles add column if not exists cosmetic_frame text
  check (cosmetic_frame is null or public._tbc_cosmetic_kind(cosmetic_frame) is not distinct from 'frame');
alter table public.profiles add column if not exists cosmetic_portrait text
  check (cosmetic_portrait is null or public._tbc_cosmetic_kind(cosmetic_portrait) is not distinct from 'portrait');
alter table public.profiles add column if not exists cosmetic_banner text
  check (cosmetic_banner is null or public._tbc_cosmetic_kind(cosmetic_banner) is not distinct from 'banner');
alter table public.profiles add column if not exists cosmetic_title text
  check (cosmetic_title is null or public._tbc_cosmetic_kind(cosmetic_title) is not distinct from 'title');

-- Barajas poseídas: una fila por (baraja, variante). `grabado` normal no se guarda: se cuenta siempre.
create table if not exists public.user_decks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  deck_id text not null check (public._tbc_deck_price(deck_id) is not null),
  exotic  boolean not null default false,
  primary key (user_id, deck_id, exotic)
);

-- Cosméticos de perfil poseídos.
create table if not exists public.user_cosmetics (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  cosmetic_id text not null check (public._tbc_cosmetic_kind(cosmetic_id) is not null),
  created_at  timestamptz not null default now(),
  primary key (user_id, cosmetic_id)
);

create table if not exists public.friendships (
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status       text not null check (status in ('pending', 'accepted')),
  created_at   timestamptz not null default now(),
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
create index if not exists friendships_addressee_idx on public.friendships (addressee_id);
-- Una sola relación por pareja, sin importar el sentido.
create unique index if not exists friendships_pair_key
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create table if not exists public.daily_claims (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  day        date not null,
  amount     int not null,
  claimed_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table if not exists public.rooms (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name        text not null,
  mode        text not null check (mode in ('blackjack', 'holdem')),
  private     boolean not null default false,
  max_players int not null check (max_players between 1 and 9),
  stakes      text not null check (stakes in ('low', 'mid', 'high')),
  bots        boolean not null default false,
  host_id     uuid references public.profiles (id) on delete set null,
  closed      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
-- Cartas visibles de los rivales (config.reveal del motor): none | one | all. NULL = el valor por defecto del modo.
alter table public.rooms add column if not exists reveal text check (reveal in ('none', 'one', 'all'));
-- Baraja de la sala: todos en la mesa ven las cartas con ella (la elige el creador entre las que posee). NULL = 'grabado' normal.
alter table public.rooms add column if not exists deck text check (deck is null or public._tbc_deck_price(deck) is not null);
alter table public.rooms add column if not exists deck_exotic boolean not null default false;
-- Presagio opcional (una regla global por mano). Apagado por defecto.
alter table public.rooms add column if not exists omen boolean not null default false;
create index if not exists rooms_host_idx on public.rooms (host_id) where not closed;
create index if not exists rooms_updated_idx on public.rooms (updated_at);

create table if not exists public.room_seats (
  room_id        uuid not null references public.rooms (id),   -- sin cascade: nunca perder fichas
  user_id        uuid not null references public.profiles (id) on delete cascade,
  buyin          bigint not null check (buyin > 0),
  chips          bigint not null check (chips >= 0),
  joined_at      timestamptz not null default now(),
  last_result_at timestamptz,
  primary key (room_id, user_id),
  unique (user_id)                                              -- un solo asiento por usuario
);

-- -----------------------------------------------------------------------------
-- 3. RLS y permisos de tablas (lectura mínima; escritura solo vía RPC)
-- -----------------------------------------------------------------------------

alter table public.profiles     enable row level security;
alter table public.user_cards   enable row level security;
alter table public.user_items   enable row level security;
alter table public.user_decks   enable row level security;
alter table public.user_cosmetics enable row level security;
alter table public.loadouts     enable row level security;
alter table public.friendships  enable row level security;
alter table public.daily_claims enable row level security;
alter table public.rooms        enable row level security;
alter table public.room_seats   enable row level security;

revoke all on table public.profiles, public.user_cards, public.user_items, public.user_decks, public.user_cosmetics, public.loadouts,
  public.friendships, public.daily_claims, public.rooms, public.room_seats
  from public, anon, authenticated;

-- Perfiles: solo columnas públicas (sin balance ni xp; esos van por me()).
grant select (id, username, display_name, bio, avatar_url, level, hands, wins, biggest_pot, created_at,
              cosmetic_frame, cosmetic_portrait, cosmetic_banner, cosmetic_title)
  on public.profiles to authenticated;
grant select on public.user_cards, public.user_items, public.user_decks, public.user_cosmetics, public.loadouts,
  public.friendships, public.daily_claims, public.room_seats to authenticated;
-- Salas: sin la columna `code` (el código solo lo ve el creador al crearla).
grant select (id, name, mode, private, max_players, stakes, reveal, deck, deck_exotic, omen, bots, host_id, closed, created_at, updated_at)
  on public.rooms to authenticated;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated using (true);

drop policy if exists user_cards_select_own on public.user_cards;
create policy user_cards_select_own on public.user_cards
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists user_items_select_own on public.user_items;
create policy user_items_select_own on public.user_items
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists user_decks_select_own on public.user_decks;
create policy user_decks_select_own on public.user_decks
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists user_cosmetics_select_own on public.user_cosmetics;
create policy user_cosmetics_select_own on public.user_cosmetics
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists loadouts_select_own on public.loadouts;
create policy loadouts_select_own on public.loadouts
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists friendships_select_own on public.friendships;
create policy friendships_select_own on public.friendships
  for select to authenticated
  using (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()));

drop policy if exists daily_claims_select_own on public.daily_claims;
create policy daily_claims_select_own on public.daily_claims
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists rooms_select on public.rooms;
create policy rooms_select on public.rooms
  for select to authenticated
  using ((not private and not closed) or host_id = (select auth.uid()));

drop policy if exists room_seats_select_own on public.room_seats;
create policy room_seats_select_own on public.room_seats
  for select to authenticated using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- 4. Funciones internas (no ejecutables por clientes)
-- -----------------------------------------------------------------------------

-- Usuario autenticado o error.
create or replace function public._tbc_uid() returns uuid
language plpgsql stable set search_path = public, pg_temp as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'Debes iniciar sesión'; end if;
  return v;
end $$;

-- Bloquea la fila del perfil (serializa las operaciones económicas del usuario).
create or replace function public._tbc_lock(p_uid uuid) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  perform 1 from public.profiles where id = p_uid for update;
  if not found then raise exception 'Perfil no encontrado'; end if;
end $$;

-- Cosméticos equipados: {frame,portrait,banner,title} (ids o null).
create or replace function public._tbc_cosmetics_json(p public.profiles) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object('frame', p.cosmetic_frame, 'portrait', p.cosmetic_portrait,
                            'banner', p.cosmetic_banner, 'title', p.cosmetic_title)
$$;

create or replace function public._tbc_user_json(p public.profiles) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', p.id, 'username', p.username, 'displayName', coalesce(p.display_name, p.username),
    'bio', coalesce(p.bio, ''), 'avatarUrl', p.avatar_url, 'balance', p.balance,
    'level', p.level, 'xp', p.xp,
    'createdAt', (extract(epoch from p.created_at) * 1000)::bigint,
    'equippedDeck', jsonb_build_object('id', p.equipped_deck, 'exotic', p.equipped_exotic),
    'cosmetics', public._tbc_cosmetics_json(p))
$$;

create or replace function public._tbc_public_json(p public.profiles) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'username', p.username, 'displayName', coalesce(p.display_name, p.username),
    'bio', coalesce(p.bio, ''), 'avatarUrl', p.avatar_url, 'level', p.level,
    'cosmetics', public._tbc_cosmetics_json(p))
$$;

create or replace function public._tbc_items(p_uid uuid) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'glifo_menor', coalesce((select qty from public.user_items where user_id = p_uid and item_id = 'glifo_menor'), 0),
    'glifo_mayor', coalesce((select qty from public.user_items where user_id = p_uid and item_id = 'glifo_mayor'), 0),
    'polvo',       coalesce((select qty from public.user_items where user_id = p_uid and item_id = 'polvo'), 0))
$$;

create or replace function public._tbc_add_item(p_uid uuid, p_item text, p_qty bigint) returns void
language sql set search_path = public, pg_temp as $$
  insert into public.user_items (user_id, item_id, qty) values (p_uid, p_item, p_qty)
  on conflict (user_id, item_id) do update set qty = public.user_items.qty + excluded.qty
$$;

create or replace function public._tbc_card_json(p_uid uuid, p_id text) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object('id', card_id, 'level', level, 'copies', copies, 'foil', foil)
  from public.user_cards where user_id = p_uid and card_id = p_id
$$;

create or replace function public._tbc_add_xp(p_uid uuid, p_amount bigint) returns void
language sql set search_path = public, pg_temp as $$
  update public.profiles
     set xp = xp + greatest(0, p_amount),
         level = public._tbc_xp_level(xp + greatest(0, p_amount))
   where id = p_uid
$$;

-- Regla de duplicados (shop.js grantCard). Devuelve el Item.
create or replace function public._tbc_grant_card(p_uid uuid, p_id text, p_foil boolean) returns jsonb
language plpgsql set search_path = public, pg_temp as $$
declare
  v_row public.user_cards%rowtype;
  v_dust int;
begin
  if public._tbc_rarity(p_id) is null then raise exception 'Arcano desconocido'; end if;
  select * into v_row from public.user_cards where user_id = p_uid and card_id = p_id for update;
  if not found then
    insert into public.user_cards (user_id, card_id, level, copies, foil) values (p_uid, p_id, 1, 0, p_foil);
    return jsonb_build_object('kind', 'arcana', 'id', p_id, 'foil', p_foil, 'isNew', true, 'dupe', false);
  end if;
  if p_foil and not v_row.foil then
    update public.user_cards set foil = true where user_id = p_uid and card_id = p_id;
  end if;
  if v_row.level >= 3 then
    v_dust := public._tbc_dupe_dust(public._tbc_rarity(p_id));
    perform public._tbc_add_item(p_uid, 'polvo', v_dust);
    return jsonb_build_object('kind', 'arcana', 'id', p_id, 'foil', p_foil, 'isNew', false, 'dupe', true, 'dust', v_dust);
  end if;
  update public.user_cards set copies = copies + 1 where user_id = p_uid and card_id = p_id;
  return jsonb_build_object('kind', 'arcana', 'id', p_id, 'foil', p_foil, 'isNew', false, 'dupe', true);
end $$;

-- Elige rareza con pesos `odds`, excluyendo las inferiores a p_min_idx (0=comun..3=mitico).
create or replace function public._tbc_roll_rarity(p_odds jsonb, p_min_idx int default 0) returns text
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  rars constant text[] := array['comun', 'raro', 'epico', 'mitico'];
  w double precision[] := array[0, 0, 0, 0];
  total double precision := 0;
  x double precision;
  i int;
begin
  for i in 1..4 loop
    if i - 1 >= p_min_idx and cardinality(public._tbc_cards_of(rars[i])) > 0 then
      w[i] := (p_odds ->> rars[i])::double precision;
    end if;
    total := total + w[i];
  end loop;
  x := public._tbc_rand() * total;
  for i in 1..4 loop
    x := x - w[i];
    if x < 0 then return rars[i]; end if;
  end loop;
  return rars[4];
end $$;

-- Tirada pura de un sobre (shop.js rollPack). Devuelve jsonb array de huecos:
--   {kind:'arcana',id,foil} | {kind:'item',id,qty}
create or replace function public._tbc_roll_pack(p_pack jsonb) returns jsonb
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_cards int := (p_pack ->> 'cards')::int;
  v_guar_at int := -1;
  v_min_idx int;
  v_out jsonb := '[]'::jsonb;
  v_rar text;
  v_pool text[];
  v_kind text;
  v_x double precision;
  v_dust int[];
  i int;
begin
  if p_pack -> 'guarantee' is not null and jsonb_typeof(p_pack -> 'guarantee') = 'object' then
    v_guar_at := public._tbc_rint(0, v_cards - 1);
    v_min_idx := array_position(array['comun', 'raro', 'epico', 'mitico'], p_pack -> 'guarantee' ->> 'minRarity') - 1;
  end if;
  for i in 0..v_cards - 1 loop
    if i = v_guar_at then
      v_rar := public._tbc_roll_rarity(p_pack -> 'odds', v_min_idx);
    elsif public._tbc_rand() < (p_pack ->> 'itemChance')::double precision then
      v_x := public._tbc_rand() * 100;
      v_kind := case when v_x < 70 then 'polvo' when v_x < 92 then 'glifo_menor' else 'glifo_mayor' end;
      if v_kind = 'polvo' then
        select array_agg(e::int) into v_dust from jsonb_array_elements_text(p_pack -> 'dust') e;
        v_out := v_out || jsonb_build_object('kind', 'item', 'id', v_kind, 'qty', public._tbc_rint(v_dust[1], v_dust[2]));
      else
        v_out := v_out || jsonb_build_object('kind', 'item', 'id', v_kind, 'qty', 1);
      end if;
      continue;
    else
      v_rar := public._tbc_roll_rarity(p_pack -> 'odds', 0);
    end if;
    v_pool := public._tbc_cards_of(v_rar);
    v_out := v_out || jsonb_build_object(
      'kind', 'arcana',
      'id', v_pool[public._tbc_rint(1, cardinality(v_pool))],
      'foil', public._tbc_rand() < 0.04);
  end loop;
  return v_out;
end $$;

-- Barajas: poseídas ([{id,exotic}], `grabado` normal siempre) y catálogo con owned/exoticOwned.
create or replace function public._tbc_decks_owned(p_uid uuid) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_array(jsonb_build_object('id', 'grabado', 'exotic', false))
    || coalesce((select jsonb_agg(jsonb_build_object('id', deck_id, 'exotic', exotic) order by deck_id, exotic)
                 from public.user_decks
                 where user_id = p_uid and not (deck_id = 'grabado' and not exotic)), '[]'::jsonb)
$$;

create or replace function public._tbc_decks_shop(p_uid uuid) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_agg(t.e || jsonb_build_object(
      'owned', (t.e ->> 'price')::int = 0 or exists (
        select 1 from public.user_decks u where u.user_id = p_uid and u.deck_id = t.e ->> 'id' and not u.exotic),
      'exoticOwned', exists (
        select 1 from public.user_decks u where u.user_id = p_uid and u.deck_id = t.e ->> 'id' and u.exotic))
    order by t.o)
  from jsonb_array_elements(public._tbc_decks()) with ordinality as t(e, o)
$$;

-- ¿Cae una baraja exótica en este sobre? Devuelve su id o null. CSPRNG como el resto.
-- Solo para tests: el setting `app.test_exotic` = '0' lo anula, '1' lo fuerza (baraja al azar),
-- un id de baraja de pago lo fuerza con esa baraja; vacío/ausente = comportamiento real.
create or replace function public._tbc_roll_exotic(p_pack text) returns text
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_force text := coalesce(current_setting('app.test_exotic', true), '');
  v_ids text[];
begin
  if v_force = '0' then return null; end if;
  if v_force = '' and public._tbc_rand() >= coalesce((public._tbc_exotic_odds() ->> p_pack)::double precision, 0) then
    return null;
  end if;
  select array_agg(e ->> 'id' order by e ->> 'id') into v_ids
    from jsonb_array_elements(public._tbc_decks()) e where (e ->> 'price')::int > 0;
  if v_force = any (v_ids) then return v_force; end if;
  return v_ids[public._tbc_rint(1, cardinality(v_ids))];
end $$;

-- Concede la baraja exótica; si ya la tenías -> 500 de polvo.
create or replace function public._tbc_grant_exotic(p_uid uuid, p_id text) returns jsonb
language plpgsql set search_path = public, pg_temp as $$
begin
  insert into public.user_decks (user_id, deck_id, exotic) values (p_uid, p_id, true) on conflict do nothing;
  if found then
    return jsonb_build_object('kind', 'deck', 'id', p_id, 'exotic', true, 'isNew', true);
  end if;
  perform public._tbc_add_item(p_uid, 'polvo', 500);
  return jsonb_build_object('kind', 'deck', 'id', p_id, 'exotic', true, 'isNew', false, 'dust', 500);
end $$;

-- Cosméticos: ids poseídos y catálogo con owned.
create or replace function public._tbc_cosmetics_owned(p_uid uuid) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(cosmetic_id order by cosmetic_id), '[]'::jsonb)
  from public.user_cosmetics where user_id = p_uid
$$;

create or replace function public._tbc_cosmetics_shop(p_uid uuid) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_agg(t.e || jsonb_build_object('owned', exists (
      select 1 from public.user_cosmetics u where u.user_id = p_uid and u.cosmetic_id = t.e ->> 'id'))
    order by t.o)
  from jsonb_array_elements(public._tbc_cosmetics()) with ordinality as t(e, o)
$$;

-- Un hueco del Sobre del Espejo: rareza por odds y cosmético al azar de esa rareza (incluye price 0).
-- Solo para tests: el setting `app.test_cosmetic` = id de cosmético lo fuerza en todos los huecos.
create or replace function public._tbc_roll_cosmetic() returns text
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_force text := coalesce(current_setting('app.test_cosmetic', true), '');
  v_odds jsonb := public._tbc_cosmetic_pack() -> 'odds';
  rars constant text[] := array['comun', 'raro', 'epico', 'mitico'];
  v_total double precision := 0; x double precision; i int; v_rar text; v_ids text[];
begin
  if v_force <> '' and public._tbc_cosmetic_kind(v_force) is not null then return v_force; end if;
  for i in 1..4 loop v_total := v_total + (v_odds ->> rars[i])::double precision; end loop;
  x := public._tbc_rand() * v_total;
  v_rar := rars[4];
  for i in 1..4 loop
    x := x - (v_odds ->> rars[i])::double precision;
    if x < 0 then v_rar := rars[i]; exit; end if;
  end loop;
  select array_agg(t.e ->> 'id' order by t.o) into v_ids
    from jsonb_array_elements(public._tbc_cosmetics()) with ordinality as t(e, o)
    where t.e ->> 'rarity' = v_rar;
  return v_ids[public._tbc_rint(1, cardinality(v_ids))];
end $$;

-- Concede un cosmético; si ya lo tenías -> polvo según rareza.
create or replace function public._tbc_grant_cosmetic(p_uid uuid, p_id text) returns jsonb
language plpgsql set search_path = public, pg_temp as $$
declare v_dust int;
begin
  insert into public.user_cosmetics (user_id, cosmetic_id) values (p_uid, p_id) on conflict do nothing;
  if found then
    return jsonb_build_object('kind', 'cosmetic', 'id', p_id, 'isNew', true);
  end if;
  v_dust := public._tbc_cosmetic_dust(public._tbc_cosmetic(p_id) ->> 'rarity');
  perform public._tbc_add_item(p_uid, 'polvo', v_dust);
  return jsonb_build_object('kind', 'cosmetic', 'id', p_id, 'isNew', false, 'dust', v_dust);
end $$;

-- Resumen de sala (forma RoomSummary). `hostId` es un extra para el front.
create or replace function public._tbc_room_json(p_room public.rooms, p_with_code boolean default false) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', p_room.id, 'name', p_room.name, 'mode', p_room.mode, 'private', p_room.private,
    'players', (select count(*) from public.room_seats s where s.room_id = p_room.id),
    'maxPlayers', p_room.max_players, 'stakes', p_room.stakes, 'hostId', p_room.host_id,
    'reveal', coalesce(p_room.reveal, case p_room.mode when 'holdem' then 'none' else 'all' end),
    'deck', jsonb_build_object('id', coalesce(p_room.deck, 'grabado'), 'exotic', p_room.deck_exotic),
    'omen', coalesce(p_room.omen, false))
  || case when p_with_code then jsonb_build_object('code', p_room.code) else '{}'::jsonb end
$$;

-- Sala activa = abierta y con latido reciente (< 2 min).
create or replace function public._tbc_room_active(p_room public.rooms) returns boolean
language sql stable set search_path = public, pg_temp as $$
  select not p_room.closed and p_room.updated_at > now() - interval '2 minutes'
$$;

-- Relación entre dos usuarios: self|friends|outgoing|incoming|none.
create or replace function public._tbc_relation(p_me uuid, p_other uuid) returns text
language plpgsql stable set search_path = public, pg_temp as $$
declare v_out text; v_in text;
begin
  if p_me = p_other then return 'self'; end if;
  select status into v_out from public.friendships where requester_id = p_me and addressee_id = p_other;
  select status into v_in  from public.friendships where requester_id = p_other and addressee_id = p_me;
  if v_out = 'accepted' or v_in = 'accepted' then return 'friends'; end if;
  if v_out is not null then return 'outgoing'; end if;
  if v_in is not null then return 'incoming'; end if;
  return 'none';
end $$;

create or replace function public._tbc_count_friends(p_uid uuid) returns int
language sql stable set search_path = public, pg_temp as $$
  select count(*)::int from public.friendships
  where status = 'accepted' and (requester_id = p_uid or addressee_id = p_uid)
$$;

-- Busca un perfil por nombre (sin distinguir mayúsculas) o falla.
create or replace function public._tbc_find_user(p_username text) returns public.profiles
language plpgsql stable set search_path = public, pg_temp as $$
declare v public.profiles;
begin
  if p_username is null or p_username !~ '^[a-zA-Z0-9_]{3,20}$' then
    raise exception 'Usuario no encontrado';
  end if;
  select * into v from public.profiles where lower(username) = lower(p_username);
  if not found then raise exception 'Usuario no encontrado'; end if;
  return v;
end $$;

-- Devuelve las fichas de todos los asientos de una sala (bloqueos: sala -> perfil).
create or replace function public._tbc_refund_room(p_room uuid) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  update public.profiles p set balance = p.balance + s.chips
    from public.room_seats s where s.room_id = p_room and p.id = s.user_id;
  delete from public.room_seats where room_id = p_room;
end $$;

-- Mantenimiento: salas sin latido > 5 min se cierran y devuelven fichas; limpia cerradas antiguas.
create or replace function public._tbc_reap_rooms() returns void
language plpgsql set search_path = public, pg_temp as $$
declare r record;
begin
  for r in
    select id from public.rooms
    where updated_at < now() - interval '5 minutes'
      and (not closed or exists (select 1 from public.room_seats s where s.room_id = rooms.id))
    for update skip locked
  loop
    perform public._tbc_refund_room(r.id);
    update public.rooms set closed = true where id = r.id;
  end loop;
  delete from public.rooms
   where closed and updated_at < now() - interval '1 day'
     and not exists (select 1 from public.room_seats s where s.room_id = rooms.id);
end $$;

-- -----------------------------------------------------------------------------
-- 5. Trigger de registro: auth.users -> perfil + regalo inicial
-- -----------------------------------------------------------------------------

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_name text := new.raw_user_meta_data ->> 'username';
  v_ids text[];
begin
  if v_name is null or jsonb_typeof(new.raw_user_meta_data -> 'username') <> 'string'
     or v_name !~ '^[a-zA-Z0-9_]{3,20}$' then
    raise exception 'El usuario debe tener 3-20 caracteres: letras, números o _';
  end if;
  if exists (select 1 from public.profiles where lower(username) = lower(v_name)) then
    raise exception 'Ese nombre de usuario ya está en uso';
  end if;
  insert into public.profiles (id, username, balance) values (new.id, v_name, 1000);
  select array_agg(c) into v_ids
    from (select c from unnest(public._tbc_cards_of('comun')) c order by public._tbc_rand() limit 3) s;
  insert into public.user_cards (user_id, card_id, level, copies, foil)
    select new.id, c, 1, 0, false from unnest(v_ids) c;
  insert into public.loadouts (user_id, cards) values (new.id, v_ids);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 6. RPC: perfil
-- -----------------------------------------------------------------------------

create or replace function public.me() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); p public.profiles;
begin
  select * into p from public.profiles where id = v_uid;
  if not found then raise exception 'Perfil no encontrado'; end if;
  return public._tbc_user_json(p);
end $$;

-- p_display_name/p_bio: null = sin cambios; '' en display_name = volver al username.
create or replace function public.update_profile(p_display_name text default null, p_bio text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  v_d text; v_b text; p public.profiles;
begin
  perform public._tbc_lock(v_uid);
  if p_display_name is not null then
    v_d := public._tbc_clean_text(p_display_name, false);
    if char_length(v_d) > 32 then raise exception 'El nombre admite hasta 32 caracteres'; end if;
    update public.profiles set display_name = nullif(v_d, '') where id = v_uid;
  end if;
  if p_bio is not null then
    v_b := public._tbc_clean_text(p_bio, true);
    if char_length(v_b) > 280 then raise exception 'La bio admite hasta 280 caracteres'; end if;
    update public.profiles set bio = v_b where id = v_uid;
  end if;
  select * into p from public.profiles where id = v_uid;
  return public._tbc_user_json(p);
end $$;

-- Solo URLs públicas del bucket avatars en la carpeta del propio usuario. null/'' = quitar avatar.
create or replace function public.set_avatar(p_url text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  v_url text := btrim(coalesce(p_url, ''));
  p public.profiles;
begin
  perform public._tbc_lock(v_uid);
  if v_url = '' then
    update public.profiles set avatar_url = null where id = v_uid;
  else
    if char_length(v_url) > 500
       or v_url !~ ('^https?://[A-Za-z0-9.-]+(:[0-9]{1,5})?/storage/v1/object/public/avatars/'
                    || v_uid::text || '/[A-Za-z0-9._-]+(\?[A-Za-z0-9=&._-]*)?$')
       or v_url ~ '/\.\.?(/|\?|$)'
       or v_url ~* '^http://' and v_url !~* '^http://(localhost|127\.0\.0\.1)[:/]' then
      raise exception 'Avatar no válido: debe estar en tu carpeta del bucket avatars';
    end if;
    update public.profiles set avatar_url = v_url where id = v_uid;
  end if;
  select * into p from public.profiles where id = v_uid;
  return public._tbc_user_json(p);
end $$;

-- Diario: 250 una vez por día natural en Europe/Madrid.
create or replace function public.claim_daily() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  v_day date := (now() at time zone 'Europe/Madrid')::date;
  v_amount constant int := 250;
  v_bal bigint;
begin
  perform public._tbc_lock(v_uid);
  insert into public.daily_claims (user_id, day, amount) values (v_uid, v_day, v_amount)
    on conflict (user_id, day) do nothing;
  if not found then raise exception 'Ya has cobrado hoy. Vuelve mañana.'; end if;
  update public.profiles set balance = balance + v_amount where id = v_uid returning balance into v_bal;
  return jsonb_build_object('balance', v_bal, 'amount', v_amount);
end $$;

create or replace function public.get_profile(p_username text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); t public.profiles;
begin
  t := public._tbc_find_user(p_username);
  return jsonb_build_object('user', public._tbc_public_json(t) || jsonb_build_object(
    'stats', jsonb_build_object('hands', t.hands, 'wins', t.wins, 'biggestPot', t.biggest_pot),
    'friendship', public._tbc_relation(v_uid, t.id)));
end $$;

create or replace function public.search_users(p_q text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  v_q text := left(btrim(coalesce(p_q, '')), 32);
  v_esc text; v_users jsonb;
begin
  if v_q = '' then return jsonb_build_object('users', '[]'::jsonb); end if;
  v_esc := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_');
  select coalesce(jsonb_agg(public._tbc_public_json(p) order by (p.username ilike (v_esc || '%')) desc, p.username), '[]'::jsonb)
    into v_users
  from public.profiles p
  where p.id in (
    select q.id from public.profiles q
    where q.username ilike ('%' || v_esc || '%') or q.display_name ilike ('%' || v_esc || '%')
    order by (q.username ilike (v_esc || '%')) desc, q.username
    limit 20);
  return jsonb_build_object('users', v_users);
end $$;

-- -----------------------------------------------------------------------------
-- 7. RPC: amigos
-- -----------------------------------------------------------------------------

create or replace function public.get_friends() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); v_f jsonb; v_in jsonb; v_out jsonb;
begin
  select coalesce(jsonb_agg(public._tbc_public_json(u) order by u.username), '[]'::jsonb) into v_f
    from public.friendships f
    join public.profiles u on u.id = case when f.requester_id = v_uid then f.addressee_id else f.requester_id end
    where f.status = 'accepted' and (f.requester_id = v_uid or f.addressee_id = v_uid);
  select coalesce(jsonb_agg(public._tbc_public_json(u) order by f.created_at), '[]'::jsonb) into v_in
    from public.friendships f join public.profiles u on u.id = f.requester_id
    where f.addressee_id = v_uid and f.status = 'pending';
  select coalesce(jsonb_agg(public._tbc_public_json(u) order by f.created_at), '[]'::jsonb) into v_out
    from public.friendships f join public.profiles u on u.id = f.addressee_id
    where f.requester_id = v_uid and f.status = 'pending';
  return jsonb_build_object('friends', v_f, 'incoming', v_in, 'outgoing', v_out);
end $$;

create or replace function public.friend_request(p_username text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  t public.profiles; v_rel text;
begin
  t := public._tbc_find_user(p_username);
  if t.id = v_uid then raise exception 'No puedes añadirte a ti mismo'; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(v_uid, t.id)::text || greatest(v_uid, t.id)::text, 0));
  v_rel := public._tbc_relation(v_uid, t.id);
  if v_rel = 'friends' then raise exception 'Ya sois amigos'; end if;
  if v_rel = 'outgoing' then raise exception 'Ya enviaste una petición a este usuario'; end if;
  if v_rel = 'incoming' then
    if public._tbc_count_friends(v_uid) >= 200 or public._tbc_count_friends(t.id) >= 200 then
      raise exception 'Lista de amigos llena';
    end if;
    update public.friendships set status = 'accepted' where requester_id = t.id and addressee_id = v_uid;
  else
    if (select count(*) from public.friendships where requester_id = v_uid and status = 'pending') >= 50 then
      raise exception 'Demasiadas peticiones pendientes';
    end if;
    insert into public.friendships (requester_id, addressee_id, status) values (v_uid, t.id, 'pending');
  end if;
  return jsonb_build_object('ok', true, 'friendship', public._tbc_relation(v_uid, t.id));
end $$;

create or replace function public.friend_accept(p_username text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); t public.profiles;
begin
  t := public._tbc_find_user(p_username);
  perform pg_advisory_xact_lock(hashtextextended(least(v_uid, t.id)::text || greatest(v_uid, t.id)::text, 0));
  if not exists (select 1 from public.friendships
                 where requester_id = t.id and addressee_id = v_uid and status = 'pending') then
    raise exception 'No hay ninguna petición de ese usuario';
  end if;
  if public._tbc_count_friends(v_uid) >= 200 or public._tbc_count_friends(t.id) >= 200 then
    raise exception 'Lista de amigos llena';
  end if;
  update public.friendships set status = 'accepted'
   where requester_id = t.id and addressee_id = v_uid and status = 'pending';
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.friend_decline(p_username text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); t public.profiles;
begin
  t := public._tbc_find_user(p_username);
  delete from public.friendships where requester_id = t.id and addressee_id = v_uid and status = 'pending';
  if not found then raise exception 'No hay ninguna petición de ese usuario'; end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.friend_remove(p_username text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); t public.profiles;
begin
  t := public._tbc_find_user(p_username);
  delete from public.friendships
   where (requester_id = v_uid and addressee_id = t.id) or (requester_id = t.id and addressee_id = v_uid);
  if not found then raise exception 'No hay relación con ese usuario'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- -----------------------------------------------------------------------------
-- 8. RPC: tienda y colección
-- -----------------------------------------------------------------------------

create or replace function public.get_shop() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); v_bal bigint; v_packs jsonb;
begin
  select balance into v_bal from public.profiles where id = v_uid;
  if not found then raise exception 'Perfil no encontrado'; end if;
  select jsonb_agg(e - 'itemChance' - 'dust') into v_packs from jsonb_array_elements(public._tbc_packs()) e;
  return jsonb_build_object('packs', v_packs, 'decks', public._tbc_decks_shop(v_uid),
    'cosmetics', public._tbc_cosmetics_shop(v_uid), 'cosmeticPack', public._tbc_cosmetic_pack(), 'balance', v_bal);
end $$;

create or replace function public.open_pack(p_pack text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  v_pack jsonb; v_price bigint; v_bal bigint;
  v_slot jsonb; v_items jsonb := '[]'::jsonb; v_deck text; i int;
begin
  -- Sobre del Espejo (cosméticos de perfil)
  if p_pack = 'mirror' then
    v_pack := public._tbc_cosmetic_pack();
    v_price := (v_pack ->> 'price')::bigint;
    perform public._tbc_lock(v_uid);
    update public.profiles set balance = balance - v_price
     where id = v_uid and balance >= v_price returning balance into v_bal;
    if not found then raise exception 'No tienes suficientes Óbolos'; end if;
    for i in 1..(v_pack ->> 'slots')::int loop
      v_items := v_items || public._tbc_grant_cosmetic(v_uid, public._tbc_roll_cosmetic());
    end loop;
    return jsonb_build_object('items', v_items, 'balance', v_bal);
  end if;
  select e into v_pack from jsonb_array_elements(public._tbc_packs()) e where e ->> 'id' = p_pack;
  if v_pack is null then raise exception 'Sobre desconocido'; end if;
  v_price := (v_pack ->> 'price')::bigint;
  perform public._tbc_lock(v_uid);
  update public.profiles set balance = balance - v_price
   where id = v_uid and balance >= v_price returning balance into v_bal;
  if not found then raise exception 'No tienes suficientes Óbolos'; end if;
  for v_slot in select * from jsonb_array_elements(public._tbc_roll_pack(v_pack)) loop
    if v_slot ->> 'kind' = 'item' then
      perform public._tbc_add_item(v_uid, v_slot ->> 'id', (v_slot ->> 'qty')::bigint);
      v_items := v_items || v_slot;
    else
      v_items := v_items || public._tbc_grant_card(v_uid, v_slot ->> 'id', (v_slot ->> 'foil')::boolean);
    end if;
  end loop;
  v_deck := public._tbc_roll_exotic(p_pack);
  if v_deck is not null then
    v_items := v_items || public._tbc_grant_exotic(v_uid, v_deck);
  end if;
  return jsonb_build_object('items', v_items, 'balance', v_bal);
end $$;

create or replace function public.get_collection() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); v_cards jsonb; v_load jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', card_id, 'level', level, 'copies', copies, 'foil', foil)
                            order by card_id), '[]'::jsonb)
    into v_cards from public.user_cards where user_id = v_uid;
  select coalesce(jsonb_agg(c order by o), '[]'::jsonb) into v_load
    from public.loadouts l, unnest(l.cards) with ordinality as t(c, o)
    where l.user_id = v_uid
      and exists (select 1 from public.user_cards uc where uc.user_id = v_uid and uc.card_id = t.c)
      and o <= 3;
  return jsonb_build_object('cards', v_cards, 'items', public._tbc_items(v_uid), 'loadout', v_load,
    'decks', public._tbc_decks_owned(v_uid),
    'equippedDeck', (select jsonb_build_object('id', equipped_deck, 'exotic', equipped_exotic)
                     from public.profiles where id = v_uid),
    'cosmetics', public._tbc_cosmetics_owned(v_uid),
    'profileCosmetics', (select public._tbc_cosmetics_json(p) from public.profiles p where p.id = v_uid));
end $$;

-- Comprar una baraja normal con Óbolos (una sola vez). Devuelve {balance, decks}.
create or replace function public.buy_deck(p_deck text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); v_price int; v_bal bigint;
        v_force text; v_roll boolean; v_ex boolean := false;
begin
  v_price := public._tbc_deck_price(p_deck);
  if v_price is null then raise exception 'Baraja desconocida'; end if;
  if v_price <= 0 then raise exception 'Esa baraja es gratuita'; end if;
  perform public._tbc_lock(v_uid);
  if exists (select 1 from public.user_decks where user_id = v_uid and deck_id = p_deck and not exotic) then
    raise exception 'Ya tienes esa baraja';
  end if;
  update public.profiles set balance = balance - v_price
   where id = v_uid and balance >= v_price returning balance into v_bal;
  if not found then raise exception 'No tienes suficientes Óbolos'; end if;
  insert into public.user_decks (user_id, deck_id, exotic) values (v_uid, p_deck, false);
  -- Abrir la caja: 2 % de que venga también la exótica (si aún no la tienes).
  v_force := current_setting('app.test_deck_exotic', true);
  v_roll := case when v_force = '1' then true when v_force = '0' then false else public._tbc_rand() < 0.02 end;
  if v_roll and not exists (select 1 from public.user_decks where user_id = v_uid and deck_id = p_deck and exotic) then
    insert into public.user_decks (user_id, deck_id, exotic) values (v_uid, p_deck, true);
    v_ex := true;
  end if;
  return jsonb_build_object('balance', v_bal, 'decks', public._tbc_decks_shop(v_uid),
                            'deck', jsonb_build_object('id', p_deck, 'exotic', v_ex));
end $$;

-- Equipar una baraja que posees (la exótica solo si posees la exótica). Devuelve {equippedDeck}.
create or replace function public.set_deck(p_deck text, p_exotic boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); v_ex boolean := coalesce(p_exotic, false);
begin
  if public._tbc_deck_price(p_deck) is null then raise exception 'Baraja desconocida'; end if;
  perform public._tbc_lock(v_uid);
  if not ((not v_ex and p_deck = 'grabado')
          or exists (select 1 from public.user_decks where user_id = v_uid and deck_id = p_deck and exotic = v_ex)) then
    raise exception 'No posees esa baraja';
  end if;
  update public.profiles set equipped_deck = p_deck, equipped_exotic = v_ex where id = v_uid;
  return jsonb_build_object('equippedDeck', jsonb_build_object('id', p_deck, 'exotic', v_ex));
end $$;

-- Comprar un cosmético de perfil con Óbolos (una vez; price 0 = solo en el Sobre del Espejo).
-- Devuelve {balance, cosmetics, item}.
create or replace function public.buy_cosmetic(p_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); v_c jsonb; v_price int; v_bal bigint;
begin
  v_c := public._tbc_cosmetic(p_id);
  if v_c is null then raise exception 'Cosmético desconocido'; end if;
  v_price := (v_c ->> 'price')::int;
  if v_price <= 0 then raise exception 'Ese cosmético solo sale del Sobre del Espejo'; end if;
  perform public._tbc_lock(v_uid);
  if exists (select 1 from public.user_cosmetics where user_id = v_uid and cosmetic_id = p_id) then
    raise exception 'Ya tienes ese cosmético';
  end if;
  update public.profiles set balance = balance - v_price
   where id = v_uid and balance >= v_price returning balance into v_bal;
  if not found then raise exception 'No tienes suficientes Óbolos'; end if;
  insert into public.user_cosmetics (user_id, cosmetic_id) values (v_uid, p_id);
  return jsonb_build_object('balance', v_bal, 'cosmetics', public._tbc_cosmetics_shop(v_uid),
                            'item', jsonb_build_object('kind', 'cosmetic', 'id', p_id, 'isNew', true));
end $$;

-- Equipar cosméticos de perfil: cada parámetro es un id poseído del tipo correcto, null (quitar)
-- o '' / no enviado (sin cambios). Todo o nada. Devuelve {profileCosmetics}.
create or replace function public.set_profile_cosmetics(
  p_frame text default '', p_portrait text default '', p_banner text default '', p_title text default ''
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  v_kinds constant text[] := array['frame', 'portrait', 'banner', 'title'];
  v_ids text[] := array[p_frame, p_portrait, p_banner, p_title];
  i int; p public.profiles;
begin
  perform public._tbc_lock(v_uid);
  for i in 1..4 loop
    if v_ids[i] is null or v_ids[i] = '' then continue; end if;
    if public._tbc_cosmetic_kind(v_ids[i]) is null then raise exception 'Cosmético desconocido'; end if;
    if public._tbc_cosmetic_kind(v_ids[i]) <> v_kinds[i] then
      raise exception 'Ese cosmético no es de tipo %', v_kinds[i];
    end if;
    if not exists (select 1 from public.user_cosmetics where user_id = v_uid and cosmetic_id = v_ids[i]) then
      raise exception 'No posees ese cosmético';
    end if;
  end loop;
  update public.profiles set
    cosmetic_frame    = case when p_frame    = '' then cosmetic_frame    else p_frame    end,
    cosmetic_portrait = case when p_portrait = '' then cosmetic_portrait else p_portrait end,
    cosmetic_banner   = case when p_banner   = '' then cosmetic_banner   else p_banner   end,
    cosmetic_title    = case when p_title    = '' then cosmetic_title    else p_title    end
  where id = v_uid returning * into p;
  return jsonb_build_object('profileCosmetics', public._tbc_cosmetics_json(p));
end $$;

create or replace function public.upgrade_card(p_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  r public.user_cards;
  v_copies int; v_item text; v_qty int; v_have bigint;
begin
  if p_id is null or public._tbc_rarity(p_id) is null then raise exception 'Arcano desconocido'; end if;
  perform public._tbc_lock(v_uid);
  select * into r from public.user_cards where user_id = v_uid and card_id = p_id for update;
  if not found then raise exception 'No posees ese arcano'; end if;
  if r.level >= 3 then raise exception 'Ese arcano ya está al nivel máximo'; end if;
  if r.level = 1 then v_copies := 2; v_item := 'glifo_menor'; v_qty := 3;
  else                v_copies := 3; v_item := 'glifo_mayor'; v_qty := 2; end if;
  if r.copies < v_copies then raise exception 'Necesitas % copias extra', v_copies; end if;
  select coalesce(qty, 0) into v_have from public.user_items where user_id = v_uid and item_id = v_item;
  if coalesce(v_have, 0) < v_qty then
    raise exception 'Necesitas % %', v_qty, replace(v_item, '_', ' ');
  end if;
  update public.user_cards set level = level + 1, copies = copies - v_copies
   where user_id = v_uid and card_id = p_id;
  update public.user_items set qty = qty - v_qty where user_id = v_uid and item_id = v_item;
  return jsonb_build_object('card', public._tbc_card_json(v_uid, p_id), 'items', public._tbc_items(v_uid));
end $$;

create or replace function public.craft_card(p_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  r public.user_cards; v_cost int; v_have bigint;
begin
  if p_id is null or public._tbc_rarity(p_id) is null then raise exception 'Arcano desconocido'; end if;
  v_cost := public._tbc_craft_cost(public._tbc_rarity(p_id));
  perform public._tbc_lock(v_uid);
  select * into r from public.user_cards where user_id = v_uid and card_id = p_id for update;
  if found and r.level >= 3 then raise exception 'Ese arcano ya está al nivel máximo'; end if;
  select coalesce(qty, 0) into v_have from public.user_items where user_id = v_uid and item_id = 'polvo';
  if coalesce(v_have, 0) < v_cost then raise exception 'Necesitas % de polvo', v_cost; end if;
  update public.user_items set qty = qty - v_cost where user_id = v_uid and item_id = 'polvo';
  if r.card_id is not null then
    update public.user_cards set copies = copies + 1 where user_id = v_uid and card_id = p_id;
  else
    insert into public.user_cards (user_id, card_id, level, copies, foil) values (v_uid, p_id, 1, 0, false);
  end if;
  return jsonb_build_object('card', public._tbc_card_json(v_uid, p_id), 'items', public._tbc_items(v_uid));
end $$;

create or replace function public.set_loadout(p_ids text[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  v_ids text[] := coalesce(p_ids, '{}'::text[]);
  v_id text;
begin
  if cardinality(v_ids) > 3 then raise exception 'La Tirada admite hasta 3 arcanos'; end if;
  if array_ndims(v_ids) > 1 then raise exception 'Arcano desconocido'; end if;
  foreach v_id in array v_ids loop
    if v_id is null or public._tbc_rarity(v_id) is null then raise exception 'Arcano desconocido'; end if;
  end loop;
  if (select count(distinct x) from unnest(v_ids) x) <> cardinality(v_ids) then
    raise exception 'No repitas arcanos en la Tirada';
  end if;
  perform public._tbc_lock(v_uid);
  foreach v_id in array v_ids loop
    if not exists (select 1 from public.user_cards where user_id = v_uid and card_id = v_id) then
      raise exception 'No posees ese arcano';
    end if;
  end loop;
  insert into public.loadouts (user_id, cards) values (v_uid, v_ids)
    on conflict (user_id) do update set cards = excluded.cards;
  return jsonb_build_object('loadout', to_jsonb(v_ids));
end $$;

-- -----------------------------------------------------------------------------
-- 9. RPC: salas
-- -----------------------------------------------------------------------------

create or replace function public.list_rooms() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); v_rooms jsonb;
begin
  perform public._tbc_reap_rooms();
  select coalesce(jsonb_agg(public._tbc_room_json(r, false) order by r.created_at desc), '[]'::jsonb) into v_rooms
  from public.rooms r
  where r.id in (
    select x.id from public.rooms x
    where not x.private and not x.closed and x.updated_at > now() - interval '2 minutes'
    order by x.created_at desc limit 100);
  return jsonb_build_object('rooms', v_rooms);
end $$;

-- La firma antigua (6 parámetros) se sustituye por la nueva con p_reveal: así las llamadas antiguas no son ambiguas.
drop function if exists public.create_room(text, text, boolean, int, text, boolean);
drop function if exists public.create_room(text, text, boolean, int, text, boolean, text);
drop function if exists public.create_room(text, text, boolean, int, text, boolean, text, text, boolean);
create or replace function public.create_room(
  p_name text default null, p_mode text default null, p_private boolean default false,
  p_max int default null, p_stakes text default null, p_bots boolean default false,
  p_reveal text default null, p_deck text default null, p_deck_exotic boolean default false,
  p_omen boolean default false
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  v_lo int; v_hi int; v_max int; v_name text; v_code text; v_try int := 0;
  v_chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- 32 símbolos, sin I O 0 1
  v_bytes bytea; i int;
  v_deck text; v_dex boolean;
  r public.rooms;
begin
  if p_mode is null or p_mode not in ('blackjack', 'holdem', 'roulette') then raise exception 'Modo de juego no válido'; end if;
  if p_stakes is null or public._tbc_stake_base(p_stakes) is null then raise exception 'Apuestas no válidas'; end if;
  if p_reveal is not null and p_reveal not in ('none', 'one', 'all') then raise exception 'Cartas visibles no válidas'; end if;
  -- Baraja de la sala: sin indicar, la equipada del creador; indicada, debe poseerla (la exótica solo si posee la exótica).
  if p_deck is null then
    select equipped_deck, equipped_exotic into v_deck, v_dex from public.profiles where id = v_uid;
  else
    if public._tbc_deck_price(p_deck) is null then raise exception 'Baraja desconocida'; end if;
    v_deck := p_deck; v_dex := coalesce(p_deck_exotic, false);
    if not ((not v_dex and v_deck = 'grabado')
            or exists (select 1 from public.user_decks where user_id = v_uid and deck_id = v_deck and exotic = v_dex)) then
      raise exception 'No posees esa baraja';
    end if;
  end if;
  if p_mode = 'blackjack' then v_lo := 1; v_hi := 6; elsif p_mode = 'roulette' then v_lo := 1; v_hi := 8; else v_lo := 2; v_hi := 9; end if;
  v_max := coalesce(p_max, v_hi);
  if v_max < v_lo or v_max > v_hi then raise exception 'Jugadores: entre % y %', v_lo, v_hi; end if;
  v_name := left(public._tbc_clean_text(coalesce(p_name, ''), false), 32);
  perform public._tbc_lock(v_uid);
  perform public._tbc_reap_rooms();
  if (select count(*) from public.rooms where host_id = v_uid and not closed) >= 3 then
    raise exception 'Ya tienes demasiadas salas abiertas';
  end if;
  if (select count(*) from public.rooms where not closed) >= 300 then
    raise exception 'Demasiadas salas abiertas. Inténtalo más tarde.';
  end if;
  loop
    v_try := v_try + 1;
    if v_try > 50 then raise exception 'No se pudo generar un código de sala'; end if;
    v_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    v_code := '';
    for i in 0..5 loop
      v_code := v_code || substr(v_chars, (get_byte(v_bytes, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.rooms where code = v_code);
  end loop;
  insert into public.rooms (code, name, mode, private, max_players, stakes, reveal, deck, deck_exotic, omen, bots, host_id)
    values (v_code, coalesce(nullif(v_name, ''), 'Mesa ' || v_code), p_mode, coalesce(p_private, false),
            v_max, p_stakes, coalesce(p_reveal, case p_mode when 'holdem' then 'none' else 'all' end),
            v_deck, v_dex, coalesce(p_omen, false), coalesce(p_bots, false) and p_mode <> 'roulette', v_uid)
    returning * into r;
  return jsonb_build_object('room', public._tbc_room_json(r, true));
end $$;

create or replace function public.room_by_code(p_code text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); v_code text; r public.rooms;
begin
  v_code := upper(left(btrim(coalesce(p_code, '')), 8));
  select * into r from public.rooms where code = v_code;
  if not found or not public._tbc_room_active(r) then
    raise exception 'No existe ninguna sala con ese código';
  end if;
  return jsonb_build_object('room', public._tbc_room_json(r, false));
end $$;

-- Buy-in flexible: min(100×base, saldo), mínimo 20×base. Idempotente.
create or replace function public.room_join(p_room uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  r public.rooms; s public.room_seats;
  v_base int; v_max bigint; v_min bigint; v_buy bigint; v_bal bigint;
begin
  if p_room is null then raise exception 'Sala no válida'; end if;
  perform public._tbc_reap_rooms();
  select * into r from public.rooms where id = p_room for update;     -- orden de bloqueo: sala -> perfil
  if not found then raise exception 'La sala no existe'; end if;
  perform public._tbc_lock(v_uid);
  select * into s from public.room_seats where user_id = v_uid;
  if found then
    if s.room_id = p_room then
      return jsonb_build_object('room', public._tbc_room_json(r, false), 'chips', s.chips);
    end if;
    if exists (select 1 from public.rooms where id = s.room_id and closed) then
      -- Asiento olvidado en una sala ya cerrada: se cobra y se libera antes de sentarse en la nueva.
      update public.profiles set balance = balance + s.chips where id = v_uid;
      delete from public.room_seats where user_id = v_uid;
    else
      raise exception 'Ya estás sentado en otra sala. Sal primero.';
    end if;
  end if;
  if not public._tbc_room_active(r) then raise exception 'La sala no está disponible'; end if;
  if (select count(*) from public.room_seats where room_id = p_room) >= r.max_players then
    raise exception 'La sala está llena';
  end if;
  v_base := public._tbc_stake_base(r.stakes);
  v_max := v_base * 100;
  v_min := v_base * 20;
  select balance into v_bal from public.profiles where id = v_uid;
  v_buy := least(v_max, v_bal);
  if v_buy < v_min then
    raise exception 'Necesitas al menos % Óbolos para sentarte en esta mesa', v_min;
  end if;
  update public.profiles set balance = balance - v_buy where id = v_uid;
  insert into public.room_seats (room_id, user_id, buyin, chips) values (p_room, v_uid, v_buy, v_buy);
  return jsonb_build_object('room', public._tbc_room_json(r, false), 'chips', v_buy);
end $$;

-- Solo el host. p_seats: [{user_id,chips}], p_results: [{user_id,won,pot}].
-- Fichas limitadas a 20× el buy-in de cada usuario. Cuenta como latido.
create or replace function public.room_sync(p_room uuid, p_seats jsonb, p_results jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  r public.rooms; e jsonb; v_user uuid; v_chips numeric; v_won boolean; v_pot numeric;
  v_seat public.room_seats;
  v_uuid_re constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  v_num_re constant text := '^[0-9]{1,15}(\.[0-9]+)?$';
begin
  select * into r from public.rooms where id = p_room for update;
  if not found then raise exception 'La sala no existe'; end if;
  if r.host_id is distinct from v_uid then raise exception 'Solo el anfitrión puede sincronizar la sala'; end if;
  if r.closed then raise exception 'La sala está cerrada'; end if;
  p_seats := coalesce(p_seats, '[]'::jsonb);
  p_results := coalesce(p_results, '[]'::jsonb);
  if jsonb_typeof(p_seats) <> 'array' or jsonb_array_length(p_seats) > 20 then raise exception 'Fichas no válidas'; end if;
  if jsonb_typeof(p_results) <> 'array' or jsonb_array_length(p_results) > 20 then raise exception 'Resultados no válidos'; end if;

  -- Validar todo antes de escribir nada.
  for e in select * from jsonb_array_elements(p_seats) loop
    if jsonb_typeof(e) is distinct from 'object'
       or coalesce((e ->> 'user_id') !~ v_uuid_re, true)
       or jsonb_typeof(e -> 'chips') is distinct from 'number'
       or coalesce((e ->> 'chips') !~ v_num_re, true) then
      raise exception 'Fichas no válidas';
    end if;
  end loop;
  for e in select * from jsonb_array_elements(p_results) loop
    if jsonb_typeof(e) is distinct from 'object'
       or coalesce((e ->> 'user_id') !~ v_uuid_re, true)
       or jsonb_typeof(e -> 'won') is distinct from 'boolean'
       or jsonb_typeof(e -> 'pot') is distinct from 'number'
       or coalesce((e ->> 'pot') !~ v_num_re, true) then
      raise exception 'Resultados no válidos';
    end if;
  end loop;

  update public.rooms set updated_at = now() where id = p_room;

  for e in select * from jsonb_array_elements(p_seats) loop
    v_user := (e ->> 'user_id')::uuid;
    v_chips := floor((e ->> 'chips')::numeric);
    update public.room_seats set chips = least(v_chips, buyin * 20)::bigint
     where room_id = p_room and user_id = v_user;
  end loop;

  for e in select * from jsonb_array_elements(p_results) loop
    v_user := (e ->> 'user_id')::uuid;
    v_won := (e ->> 'won')::boolean;
    v_pot := floor((e ->> 'pot')::numeric);
    select * into v_seat from public.room_seats where room_id = p_room and user_id = v_user for update;
    if not found then continue; end if;
    if v_seat.last_result_at is not null and v_seat.last_result_at > now() - interval '2 seconds' then
      continue;                                   -- anti-spam de estadísticas
    end if;
    update public.room_seats set last_result_at = now() where room_id = p_room and user_id = v_user;
    perform public._tbc_lock(v_user);
    update public.profiles
       set hands = hands + 1,
           wins = wins + case when v_won then 1 else 0 end,
           biggest_pot = greatest(biggest_pot, case when v_won then least(v_pot, v_seat.buyin * 20)::bigint else 0 end)
     where id = v_user;
    perform public._tbc_add_xp(v_user, 8 + case when v_won then 12 else 0 end);
  end loop;
  return jsonb_build_object('ok', true);
end $$;

-- El host cada 30 s: mantiene la sala listada.
create or replace function public.room_heartbeat(p_room uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); r public.rooms;
begin
  select * into r from public.rooms where id = p_room for update;
  if not found then raise exception 'La sala no existe'; end if;
  if r.host_id is distinct from v_uid then raise exception 'Solo el anfitrión puede hacer esto'; end if;
  if r.closed then raise exception 'La sala está cerrada'; end if;
  update public.rooms set updated_at = now() where id = p_room;
  return jsonb_build_object('ok', true);
end $$;

-- El host cierra la sala; cada jugador cobra sus fichas con room_leave.
create or replace function public.room_close(p_room uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); r public.rooms;
begin
  select * into r from public.rooms where id = p_room for update;
  if not found then raise exception 'La sala no existe'; end if;
  if r.host_id is distinct from v_uid then raise exception 'Solo el anfitrión puede hacer esto'; end if;
  if not r.closed then
    update public.rooms set closed = true, updated_at = now() where id = p_room;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Sale de la sala y devuelve las fichas sincronizadas. Idempotente. Si sale el host, cierra la sala.
create or replace function public.room_leave(p_room uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  r public.rooms; s public.room_seats; v_ref bigint := 0; v_bal bigint;
begin
  select * into r from public.rooms where id = p_room for update;
  if not found then raise exception 'La sala no existe'; end if;
  perform public._tbc_lock(v_uid);
  select * into s from public.room_seats where room_id = p_room and user_id = v_uid;
  if found then
    v_ref := s.chips;
    update public.profiles set balance = balance + v_ref where id = v_uid;
    delete from public.room_seats where room_id = p_room and user_id = v_uid;
  end if;
  if r.host_id = v_uid and not r.closed and r.mode <> 'roulette' then   -- la ruleta no depende del anfitrión: la mesa sigue sin él
    update public.rooms set closed = true, updated_at = now() where id = p_room;
  end if;
  select balance into v_bal from public.profiles where id = v_uid;
  return jsonb_build_object('refunded', v_ref, 'balance', v_bal);
end $$;

-- El host liquida el asiento de un jugador que se fue sin avisar (pestaña cerrada) y no puede llamar a room_leave:
-- se le devuelven las fichas sincronizadas. Idempotente (sin asiento: refunded 0). Solo asientos de ESTA sala y nunca el del host.
create or replace function public.room_settle(p_room uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  r public.rooms; s public.room_seats; v_ref bigint := 0;
begin
  if p_room is null or p_user is null then raise exception 'Sala no válida'; end if;
  select * into r from public.rooms where id = p_room for update;     -- orden de bloqueo: sala -> perfil
  if not found then raise exception 'La sala no existe'; end if;
  if r.host_id is distinct from v_uid then raise exception 'Solo el anfitrión puede hacer esto'; end if;
  if p_user = v_uid then raise exception 'El anfitrión sale con room_leave'; end if;
  perform public._tbc_lock(p_user);
  select * into s from public.room_seats where room_id = p_room and user_id = p_user;
  if found then
    v_ref := s.chips;
    update public.profiles set balance = balance + v_ref where id = p_user;
    delete from public.room_seats where room_id = p_room and user_id = p_user;
  end if;
  return jsonb_build_object('refunded', v_ref);
end $$;

-- -----------------------------------------------------------------------------
-- 10. Permisos de funciones: solo authenticated ejecuta las RPC; el resto, nadie
-- -----------------------------------------------------------------------------

do $$
declare
  r record;
  v_rpc constant text[] := array[
    'me', 'update_profile', 'set_avatar', 'claim_daily', 'get_profile', 'search_users',
    'get_friends', 'friend_request', 'friend_accept', 'friend_decline', 'friend_remove',
    'get_shop', 'open_pack', 'get_collection', 'buy_deck', 'set_deck', 'buy_cosmetic', 'set_profile_cosmetics', 'upgrade_card', 'craft_card', 'set_loadout',
    'list_rooms', 'create_room', 'room_by_code', 'room_join', 'room_sync', 'room_heartbeat',
    'room_close', 'room_leave', 'room_settle'];
begin
  for r in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname = any (v_rpc) or p.proname like '\_tbc\_%' or p.proname = 'handle_new_user')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    if r.proname = any (v_rpc) then
      execute format('grant execute on function %s to authenticated', r.sig);
    end if;
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 11. Storage: bucket público `avatars` (solo se escribe en <uid>/, ≤ 512 KB, png/jpeg/webp)
--     En bloques que no fallan si el esquema storage no existe.
-- -----------------------------------------------------------------------------

do $$
begin
  begin
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('avatars', 'avatars', true, 524288, array['image/png', 'image/jpeg', 'image/webp'])
    on conflict (id) do update
      set public = true, file_size_limit = 524288,
          allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];
  exception when undefined_column then
    insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true)
    on conflict (id) do update set public = true;
  end;
exception when others then
  raise notice 'Storage no disponible; bucket avatars no creado (%).', sqlerrm;
end $$;

do $$
begin
  drop policy if exists "avatars_select_own" on storage.objects;
  drop policy if exists "avatars_insert_own" on storage.objects;
  drop policy if exists "avatars_update_own" on storage.objects;
  drop policy if exists "avatars_delete_own" on storage.objects;

  -- Lectura pública por URL no necesita política; esta solo sirve para upsert del propio archivo.
  create policy "avatars_select_own" on storage.objects for select to authenticated
    using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);

  create policy "avatars_insert_own" on storage.objects for insert to authenticated
    with check (
      bucket_id = 'avatars'
      and split_part(name, '/', 1) = (select auth.uid())::text
      and name ~ '^[0-9a-fA-F-]{36}/[A-Za-z0-9._-]{1,100}$'
      and name ~* '\.(png|jpe?g|webp)$'
      and coalesce((metadata ->> 'size')::bigint, 0) <= 524288
      and coalesce(lower(metadata ->> 'mimetype'), 'image/png') in ('image/png', 'image/jpeg', 'image/webp'));

  create policy "avatars_update_own" on storage.objects for update to authenticated
    using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text)
    with check (
      bucket_id = 'avatars'
      and split_part(name, '/', 1) = (select auth.uid())::text
      and name ~ '^[0-9a-fA-F-]{36}/[A-Za-z0-9._-]{1,100}$'
      and name ~* '\.(png|jpe?g|webp)$'
      and coalesce((metadata ->> 'size')::bigint, 0) <= 524288
      and coalesce(lower(metadata ->> 'mimetype'), 'image/png') in ('image/png', 'image/jpeg', 'image/webp'));

  create policy "avatars_delete_own" on storage.objects for delete to authenticated
    using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);
exception when others then
  raise notice 'Storage no disponible; políticas de avatars no creadas (%).', sqlerrm;
end $$;

-- =============================================================================
-- 12. Tragaperras «El Oráculo» (agente F · docs/diseno-tragaperras-ruleta.md §9.2)
--     El resultado SIEMPRE se calcula aquí (RNG CSPRNG `_tbc_rand()`); el cliente solo anima. RPC security definer;
--     las tablas solo se leen (propias) y se escriben únicamente por las RPC. El reparto de la Tirada del Destino
--     (slot_bonus.cards) NO es legible por ningún cliente hasta que el bonus termina.
-- =============================================================================

-- Configuración (shared/slots.js → slotsConfig(), generada; test/slots.test.js comprueba que coincide).
create or replace function public._tbc_slots_cfg() returns jsonb
language sql immutable set search_path = public, pg_temp as $f$
  select '{"betSteps":[1,2,5,10,20,50],"maxLines":10,"defaultBet":{"perLine":1,"lines":10},"minSpinMs":1200,"strips":["OMUOCWCOKOWTCTWMRKWOUOSKMWUWUCOU","KOCOWUMUFOWRWOUSWTMCOTOKOWKFMUCF","UKTMWKOMUKCFWOUROCUWSFOWOFOTCWMO","CMUFOKOUMCRWKUTOKOFWMOCTWOWSOUWF","WCWOUCUKWOKCMWOSMUWOUKWCTOMOTORU"],"lines":[[1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2],[0,0,1,2,2],[2,2,1,0,0],[1,0,0,0,1],[1,2,2,2,1],[0,1,1,1,2]],"pay":{"S":{"2":2,"3":50,"4":200,"5":1000},"T":{"2":1,"3":30,"4":100,"5":400},"M":{"3":20,"4":60,"5":250},"K":{"3":12,"4":40,"5":150},"C":{"3":8,"4":25,"5":100},"U":{"3":6,"4":15,"5":60},"W":{"3":4,"4":10,"5":40},"O":{"2":1,"3":3,"4":8,"5":30}},"bonusCards":[2,2,4,4,6,8,12,22,50],"bonusPicks":{"3":3,"4":4,"5":5},"bonusAbandonMs":86400000,"stopTimes":[0.9,1.2,1.5,1.8,2.1],"rtp":0.9601567585468292,"rtpParts":{"lines":0.6674705445766449,"bonus":0.2656862139701843,"jackpot":0.027000000000000003},"odds":{"hitAny":0.6007,"hitGeBet":0.1826,"hitAny1Line":0.1122,"bonusEvery":140.3610504563746,"wheel3":0.006767213344573975,"wheel4":0.00035002827644348145,"wheel5":0.000007241964340209961,"jackpotPerObolo":0.000002},"jackpot":{"oneIn":500000,"contribution":0.025,"seed":1000},"feedMinMult":20,"xp":{"every":5,"cap":40}}'::jsonb
$f$;

-- Misiones diarias de la tragaperras (SLOT_MISSIONS de shared/slots.js, generada).
create or replace function public._tbc_slots_missions_cfg() returns jsonb
language sql immutable set search_path = public, pg_temp as $f$
  select '[{"id":"d_oraculo","title":"Diez giros","desc":"Haz 10 tiradas","stat":"spins","goal":10,"reward":{"obolos":40,"xp":15}},{"id":"d_apuestas","title":"Probar suerte","desc":"Juega con 3 apuestas por línea distintas","stat":"steps","goal":3,"reward":{"obolos":50,"xp":15}},{"id":"d_rueda","title":"La Rueda gira","desc":"Abre una Tirada del Destino","stat":"bonuses","goal":1,"reward":{"obolos":100,"xp":30}}]'::jsonb
$f$;

create table if not exists public.slot_spins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  machine text not null default 'oraculo',
  per_line int not null,
  lines int not null,
  bet int not null,
  stops smallint[] not null,
  line_win bigint not null default 0,
  bonus_win bigint not null default 0,
  jackpot_win bigint not null default 0,
  total_win bigint not null default 0,
  bonus_id uuid,
  nonce uuid not null,
  result jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  unique (user_id, nonce)
);
create index if not exists slot_spins_user_idx on public.slot_spins (user_id, created_at desc);

create table if not exists public.slot_bonus (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  spin_id uuid not null,
  cards smallint[] not null,
  picks int not null,
  picked smallint[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'done')),
  payout bigint not null default 0,
  created_at timestamptz not null default clock_timestamp(),
  resolved_at timestamptz
);
create index if not exists slot_bonus_user_idx on public.slot_bonus (user_id, status);

create table if not exists public.slot_jackpot (
  pool_id text primary key,
  amount_milli bigint not null,
  seed bigint not null default 1000,
  hits int not null default 0,
  last_user uuid,
  last_amount bigint,
  last_at timestamptz
);
insert into public.slot_jackpot (pool_id, amount_milli, seed) values ('global', 1000000, 1000) on conflict (pool_id) do nothing;

create table if not exists public.slot_jackpot_wins (
  id bigserial primary key,
  pool_id text not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount bigint not null,
  bet int not null,
  created_at timestamptz not null default clock_timestamp()
);

create table if not exists public.user_slot_stats (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  spins bigint not null default 0,
  wagered bigint not null default 0,
  returned bigint not null default 0,
  bonuses int not null default 0,
  best_mult numeric not null default 0,
  best_win bigint not null default 0,
  biggest_line text
);

create table if not exists public.slot_seen (
  user_id uuid not null references public.profiles (id) on delete cascade,
  key text not null,
  first_at timestamptz not null default clock_timestamp(),
  primary key (user_id, key)
);

create table if not exists public.slot_daily (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  spins int not null default 0,
  steps jsonb not null default '[]',
  bonuses int not null default 0,
  xp int not null default 0,
  wagered bigint not null default 0,
  claimed jsonb not null default '[]',
  primary key (user_id, day)
);

create table if not exists public.user_limits (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  daily_wager bigint,
  break_minutes int not null default 45,
  pending_daily_wager bigint,
  effective_at timestamptz
);

alter table public.slot_spins enable row level security;
alter table public.slot_bonus enable row level security;
alter table public.slot_jackpot enable row level security;
alter table public.slot_jackpot_wins enable row level security;
alter table public.user_slot_stats enable row level security;
alter table public.slot_seen enable row level security;
alter table public.slot_daily enable row level security;
alter table public.user_limits enable row level security;

revoke all on table public.slot_spins, public.slot_bonus, public.slot_jackpot, public.slot_jackpot_wins, public.user_slot_stats,
  public.slot_seen, public.slot_daily, public.user_limits from public, anon, authenticated;
revoke all on sequence public.slot_jackpot_wins_id_seq from public, anon, authenticated;
-- slot_bonus: sin ningún permiso de lectura (contiene el reparto oculto); solo las RPC lo tocan.
grant select on public.slot_spins, public.user_slot_stats, public.slot_seen, public.slot_daily, public.user_limits, public.slot_jackpot, public.slot_jackpot_wins to authenticated;

drop policy if exists slot_spins_select_own on public.slot_spins;
create policy slot_spins_select_own on public.slot_spins for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists user_slot_stats_select_own on public.user_slot_stats;
create policy user_slot_stats_select_own on public.user_slot_stats for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists slot_seen_select_own on public.slot_seen;
create policy slot_seen_select_own on public.slot_seen for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists slot_daily_select_own on public.slot_daily;
create policy slot_daily_select_own on public.slot_daily for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists user_limits_select_own on public.user_limits;
create policy user_limits_select_own on public.user_limits for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists slot_jackpot_select on public.slot_jackpot;
create policy slot_jackpot_select on public.slot_jackpot for select to authenticated using (true);
drop policy if exists slot_jackpot_wins_select on public.slot_jackpot_wins;
create policy slot_jackpot_wins_select on public.slot_jackpot_wins for select to authenticated using (true);

-- Cuadrícula (15 letras: rodillo*3 + fila + 1) a partir de las paradas.
create or replace function public._tbc_slots_grid(p_stops int[]) returns text[]
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_strips text[] := array(select jsonb_array_elements_text(public._tbc_slots_cfg() -> 'strips'));
  v_g text[] := '{}';
begin
  for r in 0..4 loop
    for k in 0..2 loop
      v_g[r * 3 + k + 1] := substr(v_strips[r + 1], ((p_stops[r + 1] + k) % 32) + 1, 1);
    end loop;
  end loop;
  return v_g;
end $$;

-- Evaluación: mismas reglas que shared/slots.js evaluate(). → {wins:[{line,sym,count,mult,cells}], lineMult, wheels, wheelCells}
create or replace function public._tbc_slots_eval(p_stops int[], p_lines int) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_cfg jsonb := public._tbc_slots_cfg();
  v_lines jsonb := v_cfg -> 'lines';
  v_pay jsonb := v_cfg -> 'pay';
  v_g text[] := public._tbc_slots_grid(p_stops);
  v_wins jsonb := '[]'; v_cells jsonb; v_wheel jsonb := '[]';
  v_f text; v_s text; v_n int; v_mult numeric; v_sum numeric := 0; v_wheels int := 0; ln jsonb;
begin
  for li in 0..greatest(p_lines, 0) - 1 loop
    ln := v_lines -> li;
    v_f := v_g[(ln ->> 0)::int + 1];
    continue when v_f = 'R' or v_f = 'F';
    v_n := 1;
    for r in 1..4 loop
      v_s := v_g[r * 3 + (ln ->> r)::int + 1];
      if v_s = v_f or v_s = 'F' then v_n := v_n + 1; else exit; end if;
    end loop;
    v_mult := (v_pay -> v_f ->> v_n::text)::numeric;
    if v_mult is not null then
      v_cells := '[]';
      for r in 0..v_n - 1 loop v_cells := v_cells || jsonb_build_array(jsonb_build_array(r, (ln ->> r)::int)); end loop;
      v_wins := v_wins || jsonb_build_array(jsonb_build_object('line', li + 1, 'sym', v_f, 'count', v_n, 'mult', v_mult::int, 'cells', v_cells));
      v_sum := v_sum + v_mult;
    end if;
  end loop;
  for r in 0..4 loop for k in 0..2 loop
    if v_g[r * 3 + k + 1] = 'R' then v_wheels := v_wheels + 1; v_wheel := v_wheel || jsonb_build_array(jsonb_build_array(r, k)); end if;
  end loop; end loop;
  return jsonb_build_object('wins', v_wins, 'lineMult', v_sum::int, 'wheels', v_wheels, 'wheelCells', v_wheel);
end $$;

create or replace function public._tbc_slots_grid_json(p_stops int[]) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_agg(jsonb_build_array(g[r * 3 + 1], g[r * 3 + 2], g[r * 3 + 3]) order by r)
  from (select public._tbc_slots_grid(p_stops) as g) t, generate_series(0, 4) r
$$;

-- Baraja del bonus mezclada (Fisher–Yates con _tbc_rint).
create or replace function public._tbc_slots_deal() returns int[]
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  a int[] := array(select jsonb_array_elements_text(public._tbc_slots_cfg() -> 'bonusCards')::int);
  j int; t int;
begin
  for i in reverse array_length(a, 1)..2 loop
    j := public._tbc_rint(0, i - 1) + 1;
    t := a[i]; a[i] := a[j]; a[j] := t;
  end loop;
  return a;
end $$;

create or replace function public._tbc_slots_celebration(p_win bigint, p_total int, p_jackpot boolean) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case when p_jackpot then 'jackpot' when p_win <= 0 or p_total <= 0 then 'none'
    when p_win >= p_total * 100 then 'epic' when p_win >= p_total * 20 then 'big'
    when p_win >= p_total * 5 then 'good' when p_win >= p_total then 'small' else 'none' end
$$;

create or replace function public._tbc_slots_day() returns date
language sql stable set search_path = public, pg_temp as $$ select (now() at time zone 'Europe/Madrid')::date $$;

create or replace function public._tbc_slots_daily(p_uid uuid) returns public.slot_daily
language plpgsql set search_path = public, pg_temp as $$
declare r public.slot_daily;
begin
  insert into public.slot_daily (user_id, day) values (p_uid, public._tbc_slots_day()) on conflict do nothing;
  select * into r from public.slot_daily where user_id = p_uid and day = public._tbc_slots_day();
  return r;
end $$;

create or replace function public._tbc_slots_missions(p_uid uuid) returns jsonb
language plpgsql set search_path = public, pg_temp as $$
declare
  d public.slot_daily := public._tbc_slots_daily(p_uid);
  m jsonb; v_val int; v_out jsonb := '[]';
begin
  for m in select * from jsonb_array_elements(public._tbc_slots_missions_cfg()) loop
    v_val := case m ->> 'stat' when 'spins' then d.spins when 'steps' then jsonb_array_length(d.steps) when 'bonuses' then d.bonuses else 0 end;
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'id', m ->> 'id', 'kind', 'daily', 'title', m ->> 'title', 'desc', m ->> 'desc', 'goal', (m ->> 'goal')::int,
      'progress', least(v_val, (m ->> 'goal')::int), 'reward', m -> 'reward', 'done', v_val >= (m ->> 'goal')::int,
      'claimed', d.claimed ? (m ->> 'id')));
  end loop;
  return v_out;
end $$;

create or replace function public._tbc_slots_limits(p_uid uuid) returns jsonb
language plpgsql set search_path = public, pg_temp as $$
declare l public.user_limits; v_daily bigint; v_pending jsonb := 'null';
begin
  select * into l from public.user_limits where user_id = p_uid;
  if found then
    v_daily := l.daily_wager;
    if l.effective_at is not null then
      if l.effective_at <= now() then v_daily := l.pending_daily_wager;
      else v_pending := jsonb_build_object('dailyWager', l.pending_daily_wager, 'effectiveAt', (extract(epoch from l.effective_at) * 1000)::bigint); end if;
    end if;
  end if;
  return jsonb_build_object('dailyWager', v_daily, 'breakMinutes', coalesce(l.break_minutes, 45), 'pending', v_pending,
                            'wageredToday', (public._tbc_slots_daily(p_uid)).wagered);
end $$;

create or replace function public._tbc_slots_stats(p_uid uuid) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select coalesce((select jsonb_build_object('spins', spins, 'wagered', wagered, 'returned', returned, 'bonuses', bonuses, 'bestMult', best_mult,
      'bestWin', best_win, 'biggestLine', biggest_line, 'rtp', case when wagered > 0 then returned::double precision / wagered end)
    from public.user_slot_stats where user_id = p_uid),
    jsonb_build_object('spins', 0, 'wagered', 0, 'returned', 0, 'bonuses', 0, 'bestMult', 0, 'bestWin', 0, 'biggestLine', null, 'rtp', null))
$$;

create or replace function public._tbc_slots_pool() returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object('pool', floor(j.amount_milli / 1000.0)::bigint, 'seed', j.seed, 'hits', j.hits,
    'lastWin', case when j.last_at is null then null else jsonb_build_object('username', (select username from public.profiles where id = j.last_user),
      'amount', j.last_amount, 'at', (extract(epoch from j.last_at) * 1000)::bigint) end)
  from public.slot_jackpot j where j.pool_id = 'global'
$$;

create or replace function public._tbc_slots_pending(p_uid uuid) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object('bonusId', b.id, 'picks', b.picks, 'cards', 9, 'total', (select bet from public.slot_spins where id = b.spin_id),
    'revealed', coalesce((select jsonb_agg(jsonb_build_object('index', i, 'value', b.cards[i + 1]) order by o) from unnest(b.picked) with ordinality as u(i, o)), '[]'::jsonb))
  from public.slot_bonus b where b.user_id = p_uid and b.status = 'open'
$$;

-- Termina un bonus: paga la suma de las cartas elegidas × apuesta total (una sola vez).
create or replace function public._tbc_slots_finish_bonus(p_bonus public.slot_bonus) returns bigint
language plpgsql set search_path = public, pg_temp as $$
declare v_bet int; v_pay bigint; v_row public.slot_spins;
begin
  select bet into v_bet from public.slot_spins where id = p_bonus.spin_id;
  select coalesce(sum(p_bonus.cards[i + 1]), 0) * v_bet into v_pay from unnest(p_bonus.picked) as i;
  update public.slot_bonus set status = 'done', payout = v_pay, resolved_at = clock_timestamp() where id = p_bonus.id;
  update public.profiles set balance = balance + v_pay where id = p_bonus.user_id;
  update public.slot_spins set bonus_win = v_pay, total_win = total_win + v_pay where id = p_bonus.spin_id returning * into v_row;
  update public.user_slot_stats set returned = returned + v_pay, best_win = greatest(best_win, v_row.total_win),
    best_mult = greatest(best_mult, v_row.total_win::numeric / v_row.bet) where user_id = p_bonus.user_id;
  return v_pay;
end $$;

-- Un bonus abandonado más de 24 h se resuelve solo eligiendo por el jugador al azar.
create or replace function public._tbc_slots_resolve_abandoned(p_uid uuid) returns void
language plpgsql set search_path = public, pg_temp as $$
declare b public.slot_bonus; v_free int[];
begin
  select * into b from public.slot_bonus where user_id = p_uid and status = 'open' for update;
  if not found or b.created_at > clock_timestamp() - interval '24 hours' then return; end if;
  v_free := array(select i from generate_series(0, 8) i where not (i = any (b.picked)));
  while coalesce(array_length(b.picked, 1), 0) < b.picks loop
    b.picked := b.picked || v_free[public._tbc_rint(1, array_length(v_free, 1))]::smallint;
    v_free := array_remove(v_free, b.picked[array_length(b.picked, 1)]::int);
  end loop;
  update public.slot_bonus set picked = b.picked where id = b.id;
  perform public._tbc_slots_finish_bonus(b);
end $$;

-- ---------------------------------------------------------------- RPC públicas

create or replace function public.slots_state() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  p public.profiles;
  v_session jsonb; v_since timestamptz; v_n int := 0; v_wag bigint := 0; v_ret bigint := 0; v_prev timestamptz := clock_timestamp(); r record;
begin
  perform public._tbc_lock(v_uid);
  perform public._tbc_slots_resolve_abandoned(v_uid);
  select * into p from public.profiles where id = v_uid;
  for r in select created_at, bet, total_win from public.slot_spins where user_id = v_uid order by created_at desc limit 2000 loop
    exit when v_prev - r.created_at > interval '30 minutes';
    v_since := r.created_at; v_n := v_n + 1; v_wag := v_wag + r.bet; v_ret := v_ret + r.total_win; v_prev := r.created_at;
  end loop;
  v_session := jsonb_build_object('since', case when v_since is null then null else (extract(epoch from v_since) * 1000)::bigint end,
                                  'spins', v_n, 'wagered', v_wag, 'returned', v_ret);
  return jsonb_build_object(
    'balance', p.balance,
    'machines', jsonb_build_array(jsonb_build_object('id', 'oraculo', 'name', 'El Oráculo', 'unlocked', true, 'unlockLevel', 1)),
    'config', public._tbc_slots_cfg(),
    'jackpot', public._tbc_slots_pool(),
    'pendingBonus', public._tbc_slots_pending(v_uid),
    'session', v_session,
    'limits', public._tbc_slots_limits(v_uid),
    'missions', public._tbc_slots_missions(v_uid),
    'feed', coalesce((select jsonb_agg(f) from (
        select jsonb_build_object('id', s.id, 'at', (extract(epoch from s.created_at) * 1000)::bigint, 'name', coalesce(pr.display_name, pr.username),
               'amount', s.total_win, 'mult', round(s.total_win::numeric / s.bet, 1), 'jackpot', s.jackpot_win > 0) as f
        from public.slot_spins s join public.profiles pr on pr.id = s.user_id
        where s.total_win >= s.bet * ((public._tbc_slots_cfg() ->> 'feedMinMult')::int)
          and (s.user_id = v_uid or exists (select 1 from public.friendships fr where fr.status = 'accepted'
                and ((fr.requester_id = v_uid and fr.addressee_id = s.user_id) or (fr.addressee_id = v_uid and fr.requester_id = s.user_id))))
        order by s.created_at desc limit 8) q), '[]'::jsonb),
    'stats', public._tbc_slots_stats(v_uid),
    'level', p.level);
end $$;

create or replace function public.slots_spin(p_machine text, p_per_line int, p_lines int, p_nonce uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  v_cfg jsonb := public._tbc_slots_cfg();
  v_total int; v_bal bigint; v_dup jsonb; v_last timestamptz; v_lim jsonb; v_d public.slot_daily;
  v_force text := coalesce(current_setting('app.test_stops', true), '');
  v_fj text := coalesce(current_setting('app.test_jackpot', true), '');
  v_stops int[]; v_ev jsonb; v_line_win bigint; v_wheels int; v_picks int;
  v_pool bigint; v_milli bigint; v_seed bigint; v_jp bigint := 0; v_hit boolean := false;
  v_id uuid := gen_random_uuid(); v_bonus_id uuid; v_bonus jsonb := null; v_jackpot jsonb := null;
  v_win bigint; v_xp int := 0; v_steps jsonb; v_level int; v_result jsonb; v_best bigint := 0; v_key text; w jsonb;
begin
  if coalesce(p_machine, 'oraculo') <> 'oraculo' then raise exception 'Máquina desconocida'; end if;
  if p_per_line is null or p_lines is null or not (v_cfg -> 'betSteps' @> to_jsonb(p_per_line)) or p_lines < 1 or p_lines > 10 then
    raise exception 'Apuesta no válida';
  end if;
  if p_nonce is null then raise exception 'Falta el identificador de la tirada (nonce)'; end if;
  v_total := p_per_line * p_lines;
  perform public._tbc_lock(v_uid);
  -- reintento: mismo resultado, sin cobrar de nuevo
  select result into v_dup from public.slot_spins where user_id = v_uid and nonce = p_nonce;
  if found then return v_dup || '{"replay":true}'::jsonb; end if;
  perform public._tbc_slots_resolve_abandoned(v_uid);
  if exists (select 1 from public.slot_bonus where user_id = v_uid and status = 'open') then raise exception 'Tienes una Tirada del Destino sin abrir.'; end if;
  select max(created_at) into v_last from public.slot_spins where user_id = v_uid;
  if coalesce(current_setting('app.test_fast', true), '') <> '1' and v_last is not null and clock_timestamp() - v_last < interval '1200 milliseconds' then
    raise exception 'Despacio: una tirada cada segundo y medio.';
  end if;
  v_lim := public._tbc_slots_limits(v_uid);
  if (v_lim ->> 'dailyWager') is not null and (v_lim ->> 'wageredToday')::bigint + v_total > (v_lim ->> 'dailyWager')::bigint then
    raise exception 'Has llegado a tu límite de hoy.';
  end if;
  select balance into v_bal from public.profiles where id = v_uid;
  if v_bal < v_total then raise exception 'No tienes Óbolos suficientes.'; end if;

  -- 1) cobra  2) tira  3) evalúa
  update public.profiles set balance = balance - v_total where id = v_uid;
  if v_force <> '' then v_stops := string_to_array(v_force, ',')::int[];
  else v_stops := array[public._tbc_rint(0, 31), public._tbc_rint(0, 31), public._tbc_rint(0, 31), public._tbc_rint(0, 31), public._tbc_rint(0, 31)];
  end if;
  v_ev := public._tbc_slots_eval(v_stops, p_lines);
  v_line_win := (v_ev ->> 'lineMult')::bigint * p_per_line;
  v_wheels := (v_ev ->> 'wheels')::int;
  -- 4) bote: aporte (2,5 % en milésimas) y sorteo independiente de los rodillos
  select amount_milli, seed into v_milli, v_seed from public.slot_jackpot where pool_id = 'global' for update;
  v_milli := v_milli + v_total * 25;
  v_hit := case v_fj when '1' then true when '0' then false else public._tbc_rand() < least(1.0, v_total / 500000.0) end;
  if v_hit then
    v_jp := floor(v_milli / 1000.0)::bigint;
    update public.slot_jackpot set amount_milli = v_seed * 1000, hits = hits + 1, last_user = v_uid, last_amount = v_jp, last_at = clock_timestamp() where pool_id = 'global';
    insert into public.slot_jackpot_wins (pool_id, user_id, amount, bet) values ('global', v_uid, v_jp, v_total);
    v_jackpot := jsonb_build_object('amount', v_jp, 'pool', v_seed);
  else
    update public.slot_jackpot set amount_milli = v_milli where pool_id = 'global';
  end if;
  v_win := v_line_win + v_jp;
  if v_win > 0 then update public.profiles set balance = balance + v_win where id = v_uid; end if;
  -- bonus
  if v_wheels >= 3 then
    v_picks := least(v_wheels, 5);
    v_bonus_id := gen_random_uuid();
    insert into public.slot_bonus (id, user_id, spin_id, cards, picks) values (v_bonus_id, v_uid, v_id, public._tbc_slots_deal()::smallint[], v_picks);
    v_bonus := jsonb_build_object('bonusId', v_bonus_id, 'picks', v_picks, 'cards', 9);
  end if;
  -- estadísticas, misiones, XP y bestiario
  for w in select * from jsonb_array_elements(v_ev -> 'wins') loop
    if (w ->> 'mult')::bigint * p_per_line > v_best then v_best := (w ->> 'mult')::bigint * p_per_line; v_key := public._tbc_slots_sym_id(w ->> 'sym') || (w ->> 'count'); end if;
    insert into public.slot_seen (user_id, key) values (v_uid, public._tbc_slots_sym_id(w ->> 'sym') || (w ->> 'count')) on conflict do nothing;
  end loop;
  if v_bonus is not null then insert into public.slot_seen (user_id, key) values (v_uid, 'bonus' || least(v_wheels, 5)) on conflict do nothing; end if;
  if v_hit then insert into public.slot_seen (user_id, key) values (v_uid, 'jackpot') on conflict do nothing; end if;
  insert into public.user_slot_stats (user_id, spins, wagered, returned, bonuses, best_mult, best_win, biggest_line)
    values (v_uid, 1, v_total, v_win, case when v_bonus is null then 0 else 1 end, v_win::numeric / v_total, v_win, v_key)
    on conflict (user_id) do update set spins = user_slot_stats.spins + 1, wagered = user_slot_stats.wagered + excluded.wagered,
      returned = user_slot_stats.returned + excluded.returned, bonuses = user_slot_stats.bonuses + excluded.bonuses,
      best_mult = greatest(user_slot_stats.best_mult, excluded.best_mult),
      biggest_line = case when excluded.best_win > user_slot_stats.best_win and excluded.biggest_line is not null then excluded.biggest_line else user_slot_stats.biggest_line end,
      best_win = greatest(user_slot_stats.best_win, excluded.best_win);
  v_d := public._tbc_slots_daily(v_uid);
  v_steps := v_d.steps;
  if not (v_steps @> to_jsonb(p_per_line)) then v_steps := v_steps || to_jsonb(p_per_line); end if;
  if (v_d.spins + 1) % 5 = 0 and v_d.xp < 40 then v_xp := 1; end if;
  update public.slot_daily set spins = spins + 1, steps = v_steps, bonuses = bonuses + case when v_bonus is null then 0 else 1 end,
    xp = xp + v_xp, wagered = wagered + v_total where user_id = v_uid and day = v_d.day;
  if v_xp > 0 then perform public._tbc_add_xp(v_uid, v_xp); end if;
  select balance, level into v_bal, v_level from public.profiles where id = v_uid;

  v_result := jsonb_build_object(
    'spinId', v_id, 'balance', v_bal, 'bet', jsonb_build_object('perLine', p_per_line, 'lines', p_lines, 'total', v_total),
    'stops', to_jsonb(v_stops), 'grid', public._tbc_slots_grid_json(v_stops),
    'wins', coalesce((select jsonb_agg(jsonb_build_object('line', e ->> 'line', 'sym', e ->> 'sym', 'count', e -> 'count', 'mult', e -> 'mult',
         'amount', (e ->> 'mult')::bigint * p_per_line, 'cells', e -> 'cells') order by (e ->> 'line')::int) from jsonb_array_elements(v_ev -> 'wins') e), '[]'::jsonb),
    'lineWin', v_line_win, 'wheels', v_wheels, 'wheelCells', v_ev -> 'wheelCells', 'bonus', v_bonus, 'jackpot', v_jackpot, 'totalWin', v_win,
    'celebration', public._tbc_slots_celebration(v_win, v_total, v_hit),
    'xp', jsonb_build_object('gained', v_xp, 'level', v_level), 'missions', public._tbc_slots_missions(v_uid),
    'pool', floor((select amount_milli from public.slot_jackpot where pool_id = 'global') / 1000.0)::bigint, 'machine', 'oraculo');
  -- los números de línea y recuentos vuelven como números (no texto)
  v_result := jsonb_set(v_result, '{wins}', coalesce((select jsonb_agg(jsonb_set(jsonb_set(e, '{line}', to_jsonb((e ->> 'line')::int)), '{count}', to_jsonb((e ->> 'count')::int)) order by (e ->> 'line')::int)
                                                      from jsonb_array_elements(v_result -> 'wins') e), '[]'::jsonb));
  insert into public.slot_spins (id, user_id, machine, per_line, lines, bet, stops, line_win, jackpot_win, total_win, bonus_id, nonce, result)
    values (v_id, v_uid, 'oraculo', p_per_line, p_lines, v_total, v_stops::smallint[], v_line_win, v_jp, v_win, v_bonus_id, p_nonce, v_result);
  return v_result;
end $$;

create or replace function public._tbc_slots_sym_id(p_code text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case p_code when 'S' then 'sun' when 'T' then 'star' when 'M' then 'moon' when 'K' then 'skull' when 'C' then 'candle'
    when 'U' then 'cups' when 'W' then 'swords' when 'O' then 'coins' when 'F' then 'fool' when 'R' then 'wheel' end
$$;

create or replace function public.slots_bonus_pick(p_bonus uuid, p_index int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  b public.slot_bonus; v_bet int; v_pay bigint := 0; v_done boolean; v_bal bigint;
begin
  perform public._tbc_lock(v_uid);
  select * into b from public.slot_bonus where id = p_bonus and user_id = v_uid for update;
  if not found then raise exception 'No existe esa Tirada del Destino.'; end if;
  select bet into v_bet from public.slot_spins where id = b.spin_id;
  if b.status = 'open' then
    if p_index is null or p_index < 0 or p_index > 8 then raise exception 'Carta no válida.'; end if;
    if not (p_index = any (b.picked)) then
      b.picked := b.picked || p_index::smallint;
      update public.slot_bonus set picked = b.picked where id = b.id;
      if array_length(b.picked, 1) >= b.picks then v_pay := public._tbc_slots_finish_bonus(b); b.status := 'done'; end if;
    end if;
  else v_pay := b.payout; end if;
  v_done := b.status = 'done';
  select balance into v_bal from public.profiles where id = v_uid;
  return jsonb_build_object('bonusId', b.id, 'index', p_index, 'value', b.cards[p_index + 1], 'picksLeft', greatest(0, b.picks - coalesce(array_length(b.picked, 1), 0)),
    'done', v_done, 'total', case when v_done then v_pay else 0 end, 'bet', v_bet,
    'picked', coalesce((select jsonb_agg(jsonb_build_object('index', i, 'value', b.cards[i + 1]) order by o) from unnest(b.picked) with ordinality as u(i, o)), '[]'::jsonb),
    'balance', v_bal,
    'remaining', case when v_done then (select jsonb_agg(jsonb_build_object('index', i, 'value', b.cards[i + 1]) order by i) from generate_series(0, 8) i where not (i = any (b.picked))) else null end);
end $$;

create or replace function public.slots_history(p_limit int default 50) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid();
begin
  return jsonb_build_object('spins', coalesce((select jsonb_agg(h) from (
    select jsonb_build_object('id', id, 'at', (extract(epoch from created_at) * 1000)::bigint,
      'bet', jsonb_build_object('perLine', per_line, 'lines', lines, 'total', bet), 'totalWin', total_win,
      'wheels', (result ->> 'wheels')::int, 'jackpot', jackpot_win > 0, 'stops', to_jsonb(stops)) as h
    from public.slot_spins where user_id = v_uid order by created_at desc limit greatest(1, least(coalesce(p_limit, 50), 200))) t), '[]'::jsonb));
end $$;

create or replace function public.slots_stats() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin return jsonb_build_object('stats', public._tbc_slots_stats(public._tbc_uid())); end $$;

create or replace function public.jackpot_state(p_pool text default 'global') returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_p jsonb := public._tbc_slots_pool();
begin
  perform public._tbc_uid();
  return jsonb_build_object('pool', v_p -> 'pool', 'seed', v_p -> 'seed', 'wins', coalesce((select jsonb_agg(w) from (
    select jsonb_build_object('username', pr.username, 'name', coalesce(pr.display_name, pr.username), 'amount', jw.amount, 'bet', jw.bet,
      'at', (extract(epoch from jw.created_at) * 1000)::bigint) as w
    from public.slot_jackpot_wins jw join public.profiles pr on pr.id = jw.user_id where jw.pool_id = coalesce(p_pool, 'global') order by jw.id desc limit 10) t), '[]'::jsonb));
end $$;

create or replace function public.slots_claim_mission(p_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  m jsonb; cur jsonb; d public.slot_daily; p public.profiles;
begin
  select e into m from jsonb_array_elements(public._tbc_slots_missions_cfg()) e where e ->> 'id' = p_id;
  if m is null then raise exception 'Misión no válida'; end if;
  perform public._tbc_lock(v_uid);
  select e into cur from jsonb_array_elements(public._tbc_slots_missions(v_uid)) e where e ->> 'id' = p_id;
  if (cur ->> 'done')::boolean is not true then raise exception 'Aún no has completado esa misión.'; end if;
  if (cur ->> 'claimed')::boolean then raise exception 'Ya has cobrado esa misión hoy.'; end if;
  d := public._tbc_slots_daily(v_uid);
  update public.slot_daily set claimed = claimed || to_jsonb(p_id) where user_id = v_uid and day = d.day;
  update public.profiles set balance = balance + (m -> 'reward' ->> 'obolos')::bigint where id = v_uid;
  perform public._tbc_add_xp(v_uid, (m -> 'reward' ->> 'xp')::bigint);
  select * into p from public.profiles where id = v_uid;
  return jsonb_build_object('balance', p.balance, 'xp', p.xp, 'level', p.level,
    'mission', (select e from jsonb_array_elements(public._tbc_slots_missions(v_uid)) e where e ->> 'id' = p_id));
end $$;

create or replace function public.get_bestiary() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); v_total int := 0; t jsonb;
begin
  for t in select value from jsonb_each(public._tbc_slots_cfg() -> 'pay') loop v_total := v_total + (select count(*) from jsonb_object_keys(t)); end loop;
  return jsonb_build_object('seen', coalesce((select jsonb_agg(key order by first_at) from public.slot_seen where user_id = v_uid), '[]'::jsonb), 'total', v_total + 3 + 1);
end $$;

create or replace function public.get_play_limits() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin return jsonb_build_object('limits', public._tbc_slots_limits(public._tbc_uid())); end $$;

-- Bajar el tope es inmediato; subirlo o quitarlo surte efecto a las 24 h. p_daily_wager null = sin tope.
create or replace function public.set_play_limits(p_daily_wager bigint default null, p_break_minutes int default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  l public.user_limits; v_cur jsonb; v_daily bigint; v_pending bigint; v_eff timestamptz; v_lower boolean;
begin
  if p_daily_wager is not null and (p_daily_wager < 10 or p_daily_wager > 1000000) then raise exception 'El límite debe estar entre 10 y 1 000 000 Óbolos.'; end if;
  if p_break_minutes is not null and p_break_minutes not in (45, 60, 90) then raise exception 'El descanso puede ser cada 45, 60 o 90 minutos.'; end if;
  perform public._tbc_lock(v_uid);
  insert into public.user_limits (user_id) values (v_uid) on conflict do nothing;
  select * into l from public.user_limits where user_id = v_uid;
  v_cur := public._tbc_slots_limits(v_uid);
  v_daily := l.daily_wager; v_pending := l.pending_daily_wager; v_eff := l.effective_at;
  if v_eff is not null and v_eff <= now() then v_daily := v_pending; v_pending := null; v_eff := null; end if;
  v_lower := p_daily_wager is not null and ((v_cur ->> 'dailyWager') is null or p_daily_wager < (v_cur ->> 'dailyWager')::bigint);
  if v_lower or p_daily_wager is not distinct from (v_cur ->> 'dailyWager')::bigint then v_daily := p_daily_wager; v_pending := null; v_eff := null;
  else v_pending := p_daily_wager; v_eff := now() + interval '24 hours'; end if;
  update public.user_limits set daily_wager = v_daily, pending_daily_wager = v_pending, effective_at = v_eff,
    break_minutes = coalesce(p_break_minutes, break_minutes) where user_id = v_uid;
  return jsonb_build_object('limits', public._tbc_slots_limits(v_uid));
end $$;

-- Permisos: las nuevas RPC solo para authenticated; los ayudantes internos, para nadie.
do $$
declare
  r record;
  v_rpc constant text[] := array['slots_state', 'slots_spin', 'slots_bonus_pick', 'slots_history', 'slots_stats', 'jackpot_state',
    'slots_claim_mission', 'get_bestiary', 'get_play_limits', 'set_play_limits'];
begin
  for r in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname = any (v_rpc) or p.proname like '\_tbc\_slots%')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    if r.proname = any (v_rpc) then
      execute format('grant execute on function %s to authenticated', r.sig);
    end if;
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 13. Ruleta europea «La Rueda del Destino» (modo `roulette` de las salas)
--     Un solo 0, pagos clásicos (pleno 35, caballo 17, transversal 11, cuadro 8, seisena 5, docena/columna 2, simples 1).
--     La BASE DE DATOS es la autoridad (docs/diseno-tragaperras-ruleta.md §9.3): valida las apuestas, sortea el número con
--     _tbc_rand() (CSPRNG) y paga; quien esté sentado puede pedir el giro cuando vence el plazo (no depende del anfitrión).
--     Las fichas se descuentan al girar (hasta entonces siguen en el asiento: quien se levanta antes recupera todo).
--     Espejo exacto de shared/roulette.js (una prueba compara ambos). Tiempos: apuestas 25 s · giro 9 s (2 de «No va más») · pago 5 s.
-- -----------------------------------------------------------------------------

alter table public.rooms drop constraint if exists rooms_mode_check;
alter table public.rooms add constraint rooms_mode_check check (mode in ('blackjack', 'holdem', 'roulette'));
-- Último latido de cada jugador en una sala de ruleta (quien deja de consultar se retira solo y cobra sus fichas).
alter table public.room_seats add column if not exists seen_at timestamptz;

create table if not exists public.roulette_rounds (
  room_id        uuid not null references public.rooms (id) on delete cascade,
  round_no       bigint not null,
  bets_open_at   timestamptz not null,
  bets_close_at  timestamptz not null,
  number         smallint check (number between 0 and 36),
  spun_at        timestamptz,
  primary key (room_id, round_no)
);
create table if not exists public.roulette_bets (
  room_id   uuid not null,
  round_no  bigint not null,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  ord       smallint not null,
  kind      text not null,
  nums      smallint[] not null default '{}',
  amount    bigint not null check (amount > 0),
  payout    bigint not null default 0,
  primary key (room_id, round_no, user_id, ord),
  foreign key (room_id, round_no) references public.roulette_rounds (room_id, round_no) on delete cascade
);
create table if not exists public.roulette_ready (
  room_id   uuid not null,
  round_no  bigint not null,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  primary key (room_id, round_no, user_id),
  foreign key (room_id, round_no) references public.roulette_rounds (room_id, round_no) on delete cascade
);
create table if not exists public.user_roulette_stats (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  rounds         bigint not null default 0,
  wagered        bigint not null default 0,
  returned       bigint not null default 0,
  best_net       bigint not null default 0,
  straight_hits  int not null default 0
);
alter table public.roulette_rounds     enable row level security;
alter table public.roulette_bets       enable row level security;
alter table public.roulette_ready      enable row level security;
alter table public.user_roulette_stats enable row level security;
revoke all on table public.roulette_rounds, public.roulette_bets, public.roulette_ready, public.user_roulette_stats from public, anon, authenticated;

-- Números que cubre una apuesta (ordenados) o null si la forma no es válida: caballo no contiguo, seisena imposible…
create or replace function public._tbc_roulette_cover(p_kind text, p_nums int[]) returns int[]
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v int[]; v_len int; i int; a int; b int; c int; d int;
  v_reds constant int[] := array[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
begin
  if p_kind is null then return null; end if;
  p_nums := coalesce(p_nums, '{}');
  if p_kind in ('red', 'black', 'odd', 'even', 'low', 'high') then
    if array_length(p_nums, 1) is not null then return null; end if;
    return case p_kind
      when 'red' then v_reds
      when 'black' then array(select n from generate_series(1, 36) n where n <> all (v_reds) order by n)
      when 'odd' then array(select n from generate_series(1, 36) n where n % 2 = 1 order by n)
      when 'even' then array(select n from generate_series(1, 36) n where n % 2 = 0 order by n)
      when 'low' then array(select generate_series(1, 18))
      else array(select generate_series(19, 36)) end;
  end if;
  if p_kind not in ('straight', 'split', 'street', 'corner', 'sixline', 'dozen', 'column') then return null; end if;
  v_len := coalesce(array_length(p_nums, 1), 0);
  if v_len = 0 or v_len > 6 then return null; end if;
  select array_agg(n order by n) into v from unnest(p_nums) n;
  for i in 1..v_len loop
    if v[i] is null or v[i] < 0 or v[i] > 36 or (i > 1 and v[i] = v[i - 1]) then return null; end if;
  end loop;
  a := v[1]; b := v[2]; c := v[3]; d := v[4];
  if p_kind = 'straight' then return case when v_len = 1 then v end; end if;
  if p_kind = 'split' then
    if v_len <> 2 then return null; end if;
    if a = 0 then return case when b between 1 and 3 then v end; end if;
    return case when b = a + 3 or (b = a + 1 and a % 3 <> 0) then v end;
  end if;
  if p_kind = 'street' then
    if v_len <> 3 then return null; end if;
    if a = 0 then return case when (b = 1 and c = 2) or (b = 2 and c = 3) then v end; end if;   -- tríos con el 0
    return case when a % 3 = 1 and b = a + 1 and c = a + 2 then v end;
  end if;
  if p_kind = 'corner' then                                     -- sin «cuatro primeros» (0-1-2-3)
    if v_len <> 4 or a = 0 then return null; end if;
    return case when a % 3 <> 0 and b = a + 1 and c = a + 3 and d = a + 4 then v end;
  end if;
  if p_kind = 'sixline' then
    if v_len <> 6 or a = 0 then return null; end if;
    return case when a % 3 = 1 and v = array(select generate_series(a, a + 5)) then v end;
  end if;
  if v_len <> 1 or a < 1 or a > 3 then return null; end if;     -- docena / columna: nums = [1|2|3]
  if p_kind = 'dozen' then return array(select generate_series(1 + 12 * (a - 1), 12 * a)); end if;
  return array(select n from generate_series(1, 36) n where n % 3 = a % 3 order by n);
end $$;

-- Beneficio por Óbolo apostado (el cobro es apuesta × (pago + 1)).
create or replace function public._tbc_roulette_pay(p_kind text) returns int
language sql immutable set search_path = public, pg_temp as $$
  select case p_kind when 'straight' then 35 when 'split' then 17 when 'street' then 11 when 'corner' then 8 when 'sixline' then 5
    when 'dozen' then 2 when 'column' then 2 when 'red' then 1 when 'black' then 1 when 'odd' then 1 when 'even' then 1
    when 'low' then 1 when 'high' then 1 end
$$;

create or replace function public._tbc_roulette_color(p_n int) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case when p_n = 0 then 'green'
    when p_n = any (array[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]) then 'red' else 'black' end
$$;

-- Asegura que hay una ronda abierta o programada y la devuelve (el llamante tiene bloqueada la fila de la sala).
-- Una ronda sin ninguna apuesta al vencer su plazo no gira: se reabre un plazo nuevo.
create or replace function public._tbc_roulette_roll(p_room uuid) returns public.roulette_rounds
language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.roulette_rounds;
begin
  select * into c from public.roulette_rounds where room_id = p_room order by round_no desc limit 1;
  if not found then
    insert into public.roulette_rounds (room_id, round_no, bets_open_at, bets_close_at)
      values (p_room, 1, now(), now() + interval '25 seconds') returning * into c;
  elsif c.number is not null then
    insert into public.roulette_rounds (room_id, round_no, bets_open_at, bets_close_at)
      values (p_room, c.round_no + 1, greatest(now(), coalesce(c.spun_at, now()) + interval '14 seconds'),
              greatest(now(), coalesce(c.spun_at, now()) + interval '14 seconds') + interval '25 seconds') returning * into c;
  elsif now() >= c.bets_close_at and not exists (select 1 from public.roulette_bets where room_id = p_room and round_no = c.round_no) then
    delete from public.roulette_ready where room_id = p_room and round_no = c.round_no;
    update public.roulette_rounds set bets_open_at = now(), bets_close_at = now() + interval '25 seconds'
      where room_id = p_room and round_no = c.round_no returning * into c;
  end if;
  return c;
end $$;

-- Resultado de una ronda ya girada, con las apuestas de cada jugador.
create or replace function public._tbc_roulette_result(p_room uuid, p_round bigint) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare c public.roulette_rounds; v_res jsonb; v_hist jsonb;
begin
  select * into c from public.roulette_rounds where room_id = p_room and round_no = p_round;
  if not found or c.number is null then return null; end if;
  select coalesce(jsonb_agg(x.j order by x.stake desc), '[]'::jsonb) into v_res from (
    select jsonb_build_object(
        'id', b.user_id, 'username', p.username, 'displayName', coalesce(p.display_name, p.username),
        'staked', sum(b.amount), 'returned', sum(b.payout), 'net', sum(b.payout) - sum(b.amount),
        'bets', jsonb_agg(jsonb_build_object('kind', b.kind, 'nums', to_jsonb(b.nums), 'amount', b.amount, 'won', b.payout > 0, 'payout', b.payout) order by b.ord)) as j,
      sum(b.amount) as stake
    from public.roulette_bets b join public.profiles p on p.id = b.user_id
    where b.room_id = p_room and b.round_no = p_round group by b.user_id, p.username, p.display_name) x;
  select coalesce(jsonb_agg(jsonb_build_object('round', h.round_no, 'number', h.number, 'color', public._tbc_roulette_color(h.number)) order by h.round_no desc), '[]'::jsonb)
    into v_hist from (select round_no, number from public.roulette_rounds where room_id = p_room and number is not null order by round_no desc limit 37) h;
  return jsonb_build_object('round', c.round_no, 'number', c.number, 'color', public._tbc_roulette_color(c.number),
    'spunAtMs', floor(extract(epoch from c.spun_at) * 1000), 'serverNow', floor(extract(epoch from clock_timestamp()) * 1000),
    'results', v_res, 'history', v_hist);
end $$;

-- Estado de la mesa para quien llama: ronda actual, historial, jugadores (con sus apuestas), lo propio y el último resultado.
create or replace function public._tbc_roulette_state(p_room uuid, p_uid uuid) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare
  r public.rooms; c public.roulette_rounds; v_base int; v_table jsonb; v_you jsonb; v_hist jsonb; v_phase text; v_last jsonb;
begin
  select * into r from public.rooms where id = p_room;
  select * into c from public.roulette_rounds where room_id = p_room order by round_no desc limit 1;
  v_base := public._tbc_stake_base(r.stakes);
  select coalesce(jsonb_agg(public._tbc_public_json(p) || jsonb_build_object(
      'id', p.id, 'chips', s.chips,
      'ready', exists (select 1 from public.roulette_ready y where y.room_id = p_room and y.round_no = c.round_no and y.user_id = s.user_id),
      'bets', coalesce((select jsonb_agg(jsonb_build_object('kind', b.kind, 'nums', to_jsonb(b.nums), 'amount', b.amount) order by b.ord)
                        from public.roulette_bets b where b.room_id = p_room and b.round_no = c.round_no and b.user_id = s.user_id), '[]'::jsonb))
      order by s.joined_at), '[]'::jsonb)
    into v_table
  from public.room_seats s join public.profiles p on p.id = s.user_id where s.room_id = p_room;
  select coalesce(jsonb_agg(jsonb_build_object('round', h.round_no, 'number', h.number, 'color', public._tbc_roulette_color(h.number)) order by h.round_no desc), '[]'::jsonb)
    into v_hist from (select round_no, number from public.roulette_rounds where room_id = p_room and number is not null order by round_no desc limit 37) h;
  v_phase := case when now() < c.bets_open_at then 'waiting' when now() < c.bets_close_at then 'betting' else 'closing' end;
  select x into v_you from jsonb_array_elements(v_table) x where x ->> 'id' = p_uid::text;
  v_last := public._tbc_roulette_result(p_room, c.round_no - 1);
  return jsonb_build_object(
    'no', c.round_no, 'phase', v_phase,
    'opensAtMs', floor(extract(epoch from c.bets_open_at) * 1000), 'phaseEndsAt', floor(extract(epoch from c.bets_close_at) * 1000),
    'serverNow', floor(extract(epoch from clock_timestamp()) * 1000),
    'history', v_hist, 'table', v_table, 'you', v_you, 'last', v_last,
    'limits', jsonb_build_object('base', v_base, 'minSpot', v_base, 'maxInside', 10 * v_base, 'maxOutside', 50 * v_base, 'maxTotal', 100 * v_base,
                                  'chips', jsonb_build_array(v_base, 5 * v_base, 10 * v_base, 25 * v_base)));
end $$;

-- Quita los asientos de ruleta que llevan más de 90 s sin consultar (pestaña cerrada) devolviéndoles sus fichas.
create or replace function public._tbc_roulette_prune(p_room uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.room_seats;
begin
  for s in select * from public.room_seats where room_id = p_room and coalesce(seen_at, joined_at) < now() - interval '90 seconds' order by user_id loop
    perform public._tbc_lock(s.user_id);
    update public.profiles set balance = balance + s.chips where id = s.user_id;
    delete from public.roulette_bets where room_id = p_room and user_id = s.user_id and round_no = (select max(round_no) from public.roulette_rounds where room_id = p_room) and payout = 0
      and not exists (select 1 from public.roulette_rounds x where x.room_id = p_room and x.round_no = roulette_bets.round_no and x.number is not null);
    delete from public.room_seats where room_id = p_room and user_id = s.user_id;
  end loop;
end $$;

-- Prólogo común: sala de ruleta abierta (bloqueada) y el llamante sentado en ella.
create or replace function public._tbc_roulette_enter(p_room uuid, p_uid uuid) returns public.rooms
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.rooms;
begin
  if p_room is null then raise exception 'Sala no válida'; end if;
  select * into r from public.rooms where id = p_room for update;
  if not found then raise exception 'La sala no existe'; end if;
  if r.mode <> 'roulette' then raise exception 'La sala no es de ruleta'; end if;
  if r.closed then raise exception 'La sala está cerrada'; end if;
  if not exists (select 1 from public.room_seats where room_id = p_room and user_id = p_uid) then raise exception 'No estás sentado en esta sala'; end if;
  return r;
end $$;

-- Crea la ronda si no hay una abierta y devuelve el estado de la mesa. También es el latido del jugador y de la sala.
create or replace function public.roulette_round(p_room uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); r public.rooms; c public.roulette_rounds;
begin
  r := public._tbc_roulette_enter(p_room, v_uid);
  update public.room_seats set seen_at = now() where room_id = p_room and user_id = v_uid;
  update public.rooms set updated_at = now() where id = p_room;
  perform public._tbc_roulette_prune(p_room);
  c := public._tbc_roulette_roll(p_room);
  delete from public.roulette_rounds where room_id = p_room and round_no < c.round_no - 100;
  return jsonb_build_object('round', public._tbc_roulette_state(p_room, v_uid));
end $$;

-- Reemplaza TODAS las apuestas del jugador en la ronda abierta. p_bets: [{kind, nums, amount}].
create or replace function public.roulette_place_bets(p_room uuid, p_bets jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid(); r public.rooms; c public.roulette_rounds; s public.room_seats; e jsonb;
  v_base int; v_cover int[]; v_nums int[]; v_kind text; v_amt numeric; v_key text; v_keys text[] := '{}'; v_total numeric := 0; v_ord int := 0;
  v_rows jsonb := '[]'::jsonb; v_max numeric; v_merged jsonb := '{}'::jsonb; v_cur numeric; k text;
begin
  r := public._tbc_roulette_enter(p_room, v_uid);
  update public.room_seats set seen_at = now() where room_id = p_room and user_id = v_uid;
  c := public._tbc_roulette_roll(p_room);
  if now() < c.bets_open_at or now() >= c.bets_close_at then raise exception 'Las apuestas están cerradas'; end if;
  if exists (select 1 from public.roulette_ready where room_id = p_room and round_no = c.round_no and user_id = v_uid) then
    raise exception 'Ya has confirmado tus apuestas';
  end if;
  p_bets := coalesce(p_bets, '[]'::jsonb);
  if jsonb_typeof(p_bets) <> 'array' or jsonb_array_length(p_bets) > 120 then raise exception 'Apuestas no válidas'; end if;
  v_base := public._tbc_stake_base(r.stakes);
  select * into s from public.room_seats where room_id = p_room and user_id = v_uid;

  -- Validar y juntar casillas repetidas.
  for e in select * from jsonb_array_elements(p_bets) loop
    if jsonb_typeof(e) is distinct from 'object' or jsonb_typeof(e -> 'kind') is distinct from 'string'
       or jsonb_typeof(e -> 'amount') is distinct from 'number' or coalesce((e ->> 'amount') !~ '^[0-9]{1,12}$', true)
       or (e ? 'nums' and jsonb_typeof(e -> 'nums') not in ('array', 'null')) then
      raise exception 'Apuesta no válida';
    end if;
    v_kind := e ->> 'kind';
    v_amt := (e ->> 'amount')::numeric;
    begin
      select coalesce(array_agg(x::int), '{}') into v_nums from jsonb_array_elements_text(coalesce(e -> 'nums', '[]'::jsonb)) x;
    exception when others then raise exception 'Apuesta no válida';
    end;
    v_cover := public._tbc_roulette_cover(v_kind, v_nums);
    if v_cover is null then raise exception 'Apuesta no válida'; end if;
    if v_amt <= 0 then raise exception 'Importe no válido'; end if;
    if v_kind in ('dozen', 'column') then v_nums := v_nums;
    elsif v_kind in ('red', 'black', 'odd', 'even', 'low', 'high') then v_nums := '{}';
    else v_nums := v_cover; end if;
    select coalesce(array_agg(n order by n), '{}') into v_nums from unnest(v_nums) n;
    v_key := v_kind || ':' || array_to_string(v_nums, '-');
    v_cur := coalesce((v_merged ->> v_key)::numeric, 0);
    v_merged := v_merged || jsonb_build_object(v_key, v_cur + v_amt);
  end loop;
  if (select count(*) from jsonb_object_keys(v_merged)) > 60 then raise exception 'Demasiadas casillas con apuesta'; end if;
  for k in select * from jsonb_object_keys(v_merged) order by 1 loop
    v_kind := split_part(k, ':', 1);
    v_amt := (v_merged ->> k)::numeric;
    v_max := (case when v_kind in ('straight', 'split', 'street', 'corner', 'sixline') then 10 else 50 end) * v_base;
    if v_amt % v_base <> 0 then raise exception 'Las apuestas son múltiplos de %', v_base; end if;
    if v_amt > v_max then raise exception 'Máximo % Óbolos en esta casilla', v_max; end if;
    v_total := v_total + v_amt;
  end loop;
  if v_total > 100 * v_base then raise exception 'Máximo % Óbolos por ronda', 100 * v_base; end if;
  if v_total > s.chips then raise exception 'No tienes tantas fichas'; end if;

  delete from public.roulette_bets where room_id = p_room and round_no = c.round_no and user_id = v_uid;
  for k in select * from jsonb_object_keys(v_merged) order by 1 loop
    v_ord := v_ord + 1;
    insert into public.roulette_bets (room_id, round_no, user_id, ord, kind, nums, amount)
      values (p_room, c.round_no, v_uid, v_ord, split_part(k, ':', 1),
              coalesce(string_to_array(nullif(split_part(k, ':', 2), ''), '-')::smallint[], '{}'), (v_merged ->> k)::bigint);
  end loop;
  return jsonb_build_object('you', jsonb_build_object('chips', s.chips, 'total', v_total,
    'bets', coalesce((select jsonb_agg(jsonb_build_object('kind', b.kind, 'nums', to_jsonb(b.nums), 'amount', b.amount) order by b.ord)
                      from public.roulette_bets b where b.room_id = p_room and b.round_no = c.round_no and b.user_id = v_uid), '[]'::jsonb)));
end $$;

-- «Listo»: si todos los sentados lo están, el plazo se acorta a 3 s. Con p_ready = false se retira (solo si aún no se ha acortado).
create or replace function public.roulette_ready(p_room uuid, p_ready boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); r public.rooms; c public.roulette_rounds;
begin
  r := public._tbc_roulette_enter(p_room, v_uid);
  update public.room_seats set seen_at = now() where room_id = p_room and user_id = v_uid;
  c := public._tbc_roulette_roll(p_room);
  if now() < c.bets_open_at or now() >= c.bets_close_at then raise exception 'Las apuestas están cerradas'; end if;
  if coalesce(p_ready, true) then
    insert into public.roulette_ready (room_id, round_no, user_id) values (p_room, c.round_no, v_uid) on conflict do nothing;
    if not exists (select 1 from public.room_seats s where s.room_id = p_room
                   and not exists (select 1 from public.roulette_ready y where y.room_id = p_room and y.round_no = c.round_no and y.user_id = s.user_id))
       and c.bets_close_at > now() + interval '3 seconds' then
      update public.roulette_rounds set bets_close_at = now() + interval '3 seconds' where room_id = p_room and round_no = c.round_no;
    end if;
  elsif c.bets_close_at > now() + interval '4 seconds' then
    delete from public.roulette_ready where room_id = p_room and round_no = c.round_no and user_id = v_uid;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Gira: cualquiera sentado puede pedirlo al vencer el plazo. Idempotente: si la ronda ya giró devuelve el mismo resultado.
-- El número lo sortea la BD (_tbc_rand); en pruebas, app.test_roulette_number lo fuerza.
create or replace function public.roulette_spin(p_room uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid(); r public.rooms; c public.roulette_rounds; v_num int; v_base int;
  u record; b record; v_pay bigint; v_stake bigint; v_ret bigint; v_won boolean; v_hits int; v_forced text;
begin
  r := public._tbc_roulette_enter(p_room, v_uid);
  update public.room_seats set seen_at = now() where room_id = p_room and user_id = v_uid;
  select * into c from public.roulette_rounds where room_id = p_room order by round_no desc limit 1;
  if found and c.number is not null then   -- ya giró: el mismo resultado
    return jsonb_build_object('result', public._tbc_roulette_result(p_room, c.round_no), 'round', public._tbc_roulette_state(p_room, v_uid));
  end if;
  if found and c.number is null and now() >= c.bets_close_at - interval '0.5 seconds' and now() >= c.bets_open_at
     and not exists (select 1 from public.roulette_bets where room_id = p_room and round_no = c.round_no) then
    c := public._tbc_roulette_roll(p_room);                                  -- sin apuestas: no gira, se reabre el plazo
    return jsonb_build_object('idle', true, 'round', public._tbc_roulette_state(p_room, v_uid));
  end if;
  c := public._tbc_roulette_roll(p_room);
  if now() < c.bets_open_at then   -- la siguiente aún no abre: la anterior acaba de girar (otro jugador pidió el giro antes); mismo resultado
    if c.round_no > 1 and exists (select 1 from public.roulette_rounds where room_id = p_room and round_no = c.round_no - 1 and number is not null) then
      return jsonb_build_object('result', public._tbc_roulette_result(p_room, c.round_no - 1), 'round', public._tbc_roulette_state(p_room, v_uid));
    end if;
    raise exception 'La ronda aún no ha empezado';
  end if;
  if now() < c.bets_close_at - interval '0.5 seconds' then raise exception 'Aún se puede apostar'; end if;
  v_base := public._tbc_stake_base(r.stakes);
  v_forced := nullif(current_setting('app.test_roulette_number', true), '');
  v_num := coalesce(v_forced::int, public._tbc_rint(0, 36));

  for u in select b0.user_id from public.roulette_bets b0 where b0.room_id = p_room and b0.round_no = c.round_no group by b0.user_id order by b0.user_id loop
    perform public._tbc_lock(u.user_id);
    v_stake := 0; v_ret := 0; v_hits := 0;
    select coalesce(sum(amount), 0) into v_stake from public.roulette_bets where room_id = p_room and round_no = c.round_no and user_id = u.user_id;
    if not exists (select 1 from public.room_seats where room_id = p_room and user_id = u.user_id and chips >= v_stake) then
      delete from public.roulette_bets where room_id = p_room and round_no = c.round_no and user_id = u.user_id;   -- sin asiento o sin fichas: sus apuestas no cuentan
      continue;
    end if;
    for b in select * from public.roulette_bets where room_id = p_room and round_no = c.round_no and user_id = u.user_id order by ord loop
      v_won := v_num = any (public._tbc_roulette_cover(b.kind, b.nums::int[]));
      v_pay := case when v_won then b.amount * (public._tbc_roulette_pay(b.kind) + 1) else 0 end;
      if v_won then
        update public.roulette_bets set payout = v_pay where room_id = p_room and round_no = c.round_no and user_id = u.user_id and ord = b.ord;
        v_ret := v_ret + v_pay;
        if b.kind = 'straight' then v_hits := v_hits + 1; end if;
      end if;
    end loop;
    update public.room_seats set chips = chips - v_stake + v_ret, last_result_at = now() where room_id = p_room and user_id = u.user_id;
    update public.profiles
       set hands = hands + 1, wins = wins + case when v_ret > v_stake then 1 else 0 end,
           biggest_pot = greatest(biggest_pot, case when v_ret > v_stake then v_ret else 0 end)
     where id = u.user_id;
    perform public._tbc_add_xp(u.user_id, 8 + case when v_ret > v_stake then 12 else 0 end);
    insert into public.user_roulette_stats (user_id, rounds, wagered, returned, best_net, straight_hits)
      values (u.user_id, 1, v_stake, v_ret, greatest(0, v_ret - v_stake), v_hits)
      on conflict (user_id) do update set rounds = user_roulette_stats.rounds + 1, wagered = user_roulette_stats.wagered + v_stake,
        returned = user_roulette_stats.returned + v_ret, best_net = greatest(user_roulette_stats.best_net, v_ret - v_stake),
        straight_hits = user_roulette_stats.straight_hits + v_hits;
  end loop;

  update public.roulette_rounds set number = v_num, spun_at = now() where room_id = p_room and round_no = c.round_no;
  delete from public.roulette_ready where room_id = p_room and round_no = c.round_no;
  perform public._tbc_roulette_roll(p_room);                                   -- abre la siguiente (14 s después del giro)
  return jsonb_build_object('result', public._tbc_roulette_result(p_room, c.round_no), 'round', public._tbc_roulette_state(p_room, v_uid));
end $$;

create or replace function public.roulette_history(p_room uuid, p_limit int default 20) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); v_h jsonb;
begin
  if p_room is null then raise exception 'Sala no válida'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('round', h.round_no, 'number', h.number, 'color', public._tbc_roulette_color(h.number),
                                               'at', floor(extract(epoch from h.spun_at) * 1000)) order by h.round_no desc), '[]'::jsonb) into v_h
  from (select round_no, number, spun_at from public.roulette_rounds where room_id = p_room and number is not null
        order by round_no desc limit least(100, greatest(1, coalesce(p_limit, 20)))) h;
  return jsonb_build_object('history', v_h);
end $$;

create or replace function public.roulette_stats() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._tbc_uid(); s public.user_roulette_stats;
begin
  select * into s from public.user_roulette_stats where user_id = v_uid;
  return jsonb_build_object('stats', jsonb_build_object('rounds', coalesce(s.rounds, 0), 'wagered', coalesce(s.wagered, 0), 'returned', coalesce(s.returned, 0),
    'bestNet', coalesce(s.best_net, 0), 'straightHits', coalesce(s.straight_hits, 0)));
end $$;

do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and (p.proname like '\_tbc\_roulette%' or p.proname like 'roulette\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    if r.proname in ('roulette_round', 'roulette_place_bets', 'roulette_ready', 'roulette_spin', 'roulette_history', 'roulette_stats') then
      execute format('grant execute on function %s to authenticated', r.sig);
    end if;
  end loop;
end $$;
