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
    {"id":"steampunk","name":"Autómata de Latón","desc":"Engranajes, remaches y aviadores con gafas de cobre.","price":1900,"theme":"steampunk","exoticName":"Autómata de Éter"},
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
grant select (id, name, mode, private, max_players, stakes, reveal, bots, host_id, closed, created_at, updated_at)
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
    'reveal', coalesce(p_room.reveal, case p_room.mode when 'holdem' then 'none' else 'all' end))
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
create or replace function public.create_room(
  p_name text default null, p_mode text default null, p_private boolean default false,
  p_max int default null, p_stakes text default null, p_bots boolean default false,
  p_reveal text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._tbc_uid();
  v_lo int; v_hi int; v_max int; v_name text; v_code text; v_try int := 0;
  v_chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- 32 símbolos, sin I O 0 1
  v_bytes bytea; i int;
  r public.rooms;
begin
  if p_mode is null or p_mode not in ('blackjack', 'holdem') then raise exception 'Modo de juego no válido'; end if;
  if p_stakes is null or public._tbc_stake_base(p_stakes) is null then raise exception 'Apuestas no válidas'; end if;
  if p_reveal is not null and p_reveal not in ('none', 'one', 'all') then raise exception 'Cartas visibles no válidas'; end if;
  if p_mode = 'blackjack' then v_lo := 1; v_hi := 6; else v_lo := 2; v_hi := 9; end if;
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
  insert into public.rooms (code, name, mode, private, max_players, stakes, reveal, bots, host_id)
    values (v_code, coalesce(nullif(v_name, ''), 'Mesa ' || v_code), p_mode, coalesce(p_private, false),
            v_max, p_stakes, coalesce(p_reveal, case p_mode when 'holdem' then 'none' else 'all' end),
            coalesce(p_bots, false), v_uid)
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
  if r.host_id = v_uid and not r.closed then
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
