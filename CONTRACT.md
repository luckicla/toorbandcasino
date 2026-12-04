# Toorband Casino — Contrato entre capas

Juego de casino místico con cartas del tarot que alteran Blackjack y Texas Hold'em.
**Moneda ficticia (Óbolos). Sin dinero real, nunca.**

## Stack
- Node 22, **cero dependencias**. `"type":"module"`. Arranque: `node server/index.js` (PORT por env, por defecto 3000).
- BD: `node:sqlite` (`DatabaseSync`) en `data/casino.db` (carpeta `data/` en .gitignore).
- Front: HTML + CSS + JS ES modules, sin build. SVG generado por código para todo el arte.
- `shared/` se sirve estático en `/shared/` y lo importan servidor Y navegador → **nada de imports de Node en shared/**.
- Tests: `node --test` (archivos `test/*.test.js`).

## Estructura
```
server/        index.js (http+estático+router) db.js auth.js api/*.js ws.js rooms.js shop.js   ← Agente BACK
shared/arcana.js  shared/engine/{cards.js,blackjack.js,holdem.js,bots.js,rng.js}            ← Agente MOTOR
shared/packs.js                                                                              ← Agente BACK
shared/art/{arcana.js,logo.js,cards.js,packs.js}                                             ← Agente ARTE
public/index.html public/css/base.css public/js/{app.js,api.js,router.js,views/*}            ← Agente FRONT
public/js/table/*  public/css/table.css                                                      ← Agente MESA
test/*.test.js     (cada agente los suyos)
```

## Los 22 Arcanos (ids fijos)
`fool(0) magician(1) high_priestess(2) empress(3) emperor(4) hierophant(5) lovers(6) chariot(7) strength(8) hermit(9) wheel(10) justice(11) hanged_man(12) death(13) temperance(14) devil(15) tower(16) star(17) moon(18) sun(19) judgement(20) world(21)`

`shared/arcana.js` exporta:
```js
export const ARCANA = [{ id, num, roman, name /*'El Loco'*/, rarity /*'comun'|'raro'|'epico'|'mitico'*/,
  upright:{bj, holdem}, reversed:{bj, holdem} /*UNA línea ES con marcado: [25%] {rival} *roba* (shared/arcana-markup.js)*/,
  params:{bj:{u:[n1,n2,n3], r:[...]}, holdem:{...}}, omen:{ text, bj, holdem } /*regla global si la sala tiene Presagios*/, flavor }];
export const BY_ID = {...}; export const RARITY = { comun:{label,color}, ... };
export const REST_BY_LEVEL = [3, 2, 1]; export const MAX_PER_HAND = 1;   // arcanaRest(nivel), arcanaParam, arcanaText, omenText
```

## Mecánica propia (NO Balatro): «La Tirada»
- Antes de jugar eliges tu **Tirada**: hasta 3 arcanos de tu colección (loadout).
- **Máx. 1 arcano por mano** (2 si el Presagio de El Mundo está activo). Sin recursos que gastar: la carta usada **descansa** las siguientes manos según su nivel (I: 3, II: 2, III: 1). En la mesa cada carta de la Tirada está «Lista» o «Descansa N».
- Cada arcano tiene **un solo efecto**: **derecho** te beneficia; **invertido** es la contraparte mala contra un rival o la banca. Tarot auténtico.
- **Presagio** (opcional, apagado por defecto): solo en salas/prácticas con `omen:true`. Al empezar cada mano se revela una regla global al azar para toda la mesa.
- **Niveles I–III**: mejorar potencia el efecto y acorta el descanso.

## Motores (shared/engine/blackjack.js y holdem.js) — API idéntica
```js
createGame({ players:[{id,name,avatarUrl,chips,arcana:[{id,level}],bot}], config, seed }) -> state
// blackjack config {minBet,maxBet}; holdem config {smallBlind,bigBlind}
startHand(state, rng)                  -> { state, events }
applyAction(state, playerId, action, rng) -> { state, events, error }
timeoutAction(state, playerId)         -> action   // lo que se hace si vence el turno
botAction(state, playerId, rng)        -> action|null
view(state, playerId)                  -> View (oculta cartas ajenas)
addPlayer(state, p) / removePlayer(state, id) -> state
pending(state) -> { playerId|null, phase, handOver:bool }
```
`rng` = función que devuelve [0,1). Estado serializable (JSON). Cartas `{r:'A'|'2'..'10'|'J'|'Q'|'K', s:'S'|'H'|'D'|'C'}`; carta oculta = `null`.
`config`: añade `omen:boolean` (Presagios) y `reveal`.
`events`: `[{type, text, ...}]` (`deal`,`omen` (solo con Presagios),`arcana`,`bet`,`action`,`win`,`bust`,`showdown`…) para animar y para el log.

Acciones:
- Blackjack: `{type:'bet',amount}` `{type:'hit'}` `{type:'stand'}` `{type:'double'}`
- Hold'em: `{type:'fold'}` `{type:'check'}` `{type:'call'}` `{type:'raise',amount /*total apostado en la ronda*/}` `{type:'allin'}`
- Ambos: `{type:'arcana', id, orientation:'upright'|'reversed', target /*playerId|'dealer'|undefined*/}`

### View común
```js
{ mode:'blackjack'|'holdem', phase, handNo, omen:{id,text}|null /*null sin Presagios*/, turn:playerId|null, deadline:msEpoch|null, log:[string] /*últimos 30*/,
  players:[{ id,name,avatarUrl,chips,bet,arcanaUsed:[ids], lastAction, bot, ... }],
  you:{ id, arcana:[{id,level,usedThisHand,rest /*manos que le quedan de descanso*/}], legal:{...acciones posibles y límites, arcanaLeft} } }
```
- Blackjack extra: `phase:'betting'|'playing'|'dealer'|'settle'`, `dealer:{cards,total|null}`, cada player `hand:{cards,total,soft,status:'waiting'|'playing'|'stand'|'bust'|'blackjack',doubled}`, `result:{delta}|null`.
- Hold'em extra: `phase:'waiting'|'preflop'|'flop'|'turn'|'river'|'showdown'`, `board`, `pot`, `currentBet`, `minRaise`, `dealerSeat`, cada player `seat,folded,allIn,cards:[c|null,c|null],handName|null`, `winners:[{id,amount,handName}]|null`. `you.cards`. `you.legal = {fold,check,call:n|false,raise:{min,max}|false,allin:n}`.

## REST (JSON; cookie `tbc_session` HttpOnly SameSite=Lax; las peticiones que modifican llevan cabecera `X-TBC: 1`)
Errores: `{error:'mensaje en español'}` con 4xx.
```
POST /api/auth/register {username,password}      -> {user}     username ^[a-zA-Z0-9_]{3,20}$, pass ≥8
POST /api/auth/login    {username,password}      -> {user}
POST /api/auth/logout
GET  /api/me                                      -> {user} | 401
PATCH /api/me {displayName?, bio?}                -> {user}     displayName ≤32, bio ≤280
POST /api/me/avatar {dataUrl}                     -> {user}     png/jpeg/webp ≤512KB
POST /api/me/password {oldPassword,newPassword}
POST /api/daily                                   -> {balance, amount} | 409 si ya cobrado hoy
GET  /api/users?q=                                -> {users:[PublicUser]}
GET  /api/users/:username                         -> {user:PublicUser & {stats, friendship:'none'|'friends'|'outgoing'|'incoming'|'self'}}
GET  /api/friends                                 -> {friends:[PublicUser&{online,roomId}], incoming:[PublicUser], outgoing:[PublicUser]}
POST /api/friends/request {username}
POST /api/friends/:username/accept | /decline
DELETE /api/friends/:username
GET  /api/shop                                    -> {packs:[Pack], balance}
POST /api/shop/open {packId}                      -> {items:[Item], balance}
GET  /api/collection                              -> {cards:[{id,level,copies,foil}], items:{glifo_menor,glifo_mayor,polvo}, loadout:[ids]}
POST /api/collection/upgrade {id}                 -> {card, items}
POST /api/collection/craft {id}                   -> {card, items}     (gasta polvo)
PUT  /api/loadout {arcana:[ids ≤3]}               -> {loadout}
GET  /api/rooms                                   -> {rooms:[RoomSummary]}  (solo públicas)
POST /api/rooms {name,mode,private,maxPlayers,stakes,bots,reveal?,omen?,deck?:{id,exotic}} -> {room}   (omen:boolean, Presagio opcional, false por defecto)
GET  /api/rooms/code/:code                        -> {room}
```
- `User` (propio): `{id,username,displayName,bio,avatarUrl,balance,level,xp,createdAt}`
- `PublicUser`: `{username,displayName,bio,avatarUrl,level}`
- `Pack`: `{id,name,arcana /*id de la portada*/,price,cards,odds:{comun,raro,epico,mitico},desc}`
- `Item`: `{kind:'arcana',id,foil,isNew,dupe}` | `{kind:'item',id:'glifo_menor'|'glifo_mayor'|'polvo',qty}`
- `RoomSummary`: `{id,name,mode,private,players,maxPlayers,stakes,omen,deck:{id,exotic},code? (solo al creador)}`; stakes = `'low'|'mid'|'high'` (low: bj 10–100 / holdem 5/10; mid ×5; high ×25). Buy-in = 100× apuesta mínima / ciega grande, se descuenta del saldo al sentarse y se devuelve al salir.

Economía: saldo inicial 1000 Óbolos y 3 arcanos comunes de regalo; diario 250. Mejora a II: 2 copias extra + 3 glifo_menor; a III: 3 copias extra + 2 glifo_mayor. Duplicados a nivel máx → polvo (comun 10, raro 25, epico 60, mitico 150). Crear: comun 40, raro 100, epico 250, mitico 600 de polvo.

Sobres (portadas = arcanos): `moon` «Sobre de La Luna» 150 (3 cartas) · `star` «La Estrella» 400 (4) · `sun` «El Sol» 900 (5, 1 raro+ garantizado) · `world` «El Mundo» 2000 (5, 1 épico+ garantizado). Además glifos/polvo pueden salir en huecos.

## WebSocket `/ws` (auth por cookie, se comprueba Origin)
Cliente → servidor: `{t:'join',roomId}` `{t:'leave'}` `{t:'act',action}` `{t:'chat',text}` `{t:'ping'}`
Servidor → cliente: `{t:'room',room:RoomSummary&{players:[PublicUser&{id}]}}` `{t:'state',view}` `{t:'events',events}` `{t:'chat',from,text,at}` `{t:'error',error}` `{t:'presence',friends:[{username,online,roomId}]}` `{t:'pong'}`
Turno: 25 s → `timeoutAction`. Entre manos 4 s. Bots de relleno si `bots:true`.

## Offline
El navegador importa `/shared/engine/*.js` y juega contra bots en local (sin Óbolos reales; fichas de práctica). Usa la Tirada del usuario.

## Estilo visual (todos)
Grabado antiguo / xilografía sobre pergamino, tinta negra con tramado, dorado viejo, carmesí y negro profundo; ojos que todo lo ven, rayos, calaveras, lunas, estrellas, velas. Místico, oscuro, elegante. Tipos: serif con versalitas (Cinzel/IM Fell vía Google Fonts con fallback `Georgia, serif`). **Arte 100% original** (no copiar barajas existentes).

## Barajas (skins de las cartas de póker)
- `shared/decks.js`: `export const DECKS = [{id, name, desc, price, theme}]` (20 + la gratuita `grabado` = estilo actual, que todos tienen). `export const DEFAULT_DECK = 'grabado'`. `export const EXOTIC_ODDS = {moon:0.003, star:0.008, sun:0.015, world:0.03}` (probabilidad por sobre de que salga una baraja exótica al azar).
- Arte `shared/art/decks.js`: `deckCardSVG(deckId, card|null, {exotic})` (null = dorso), `deckBackSVG(deckId, {exotic})`, `deckPreviewSVG(deckId, {exotic})` (abanico de 3 cartas para la tienda). La versión exótica es una variante muy especial de la misma baraja (animada, materiales/paleta únicos).
- Propiedad: `{id, exotic:boolean}`. Normal se compra en la tienda; exótica SOLO en sobres. Si ya la tienes exótica repetida → 500 de polvo.
- Node: `GET /api/shop` añade `decks:[Deck & {owned, exoticOwned}]`; `POST /api/shop/deck {deckId}` → `{balance, decks}`; `GET /api/collection` añade `decks:[{id,exotic}]` y `equippedDeck:{id,exotic}`; `PUT /api/deck {id, exotic}` → `{equippedDeck}`; `User` añade `equippedDeck`. Item de sobre nuevo: `{kind:'deck', id, exotic:true, isNew, dust?}`.
- Supabase: `buy_deck(p_deck)`, `set_deck(p_deck, p_exotic)`; `get_shop`, `get_collection`, `me` y `open_pack` con lo mismo.
- **Baraja de la sala**: al crear sala el creador elige una baraja que POSEE (`deck:{id,exotic}`; sin indicar, su equipada; 400 desconocida/mal formada, 403 no poseída, la exótica solo si posee la exótica). Se guarda en la sala y llega en `RoomSummary.deck` (lista, `GET /api/rooms/code/:code` y mensaje `room` del WS). La mesa pinta TODAS las cartas con la baraja de la sala (no con la de cada jugador); en offline, la equipada o la elegida antes de empezar. Chip con la baraja en la lista de salas y en la cabecera de la mesa; selector visual en «Crear sala» (`public/js/roomdeck.js`).
- **Sonidos por baraja** (`public/js/audio/sfx.js`, `DECK_SFX[id] = {deal, flip, shuffle}`): `sfx.play('deal'|'flip'|'shuffle', {deck:{id,exotic}})`; las 21 tienen set propio por síntesis y la exótica añade un toque extra. La mesa los usa con la baraja de la sala.
- **Cajas**: cada baraja se vende en su caja (arte `deckBoxSVG(deckId,{exotic, open})` en `shared/art/deckboxes.js`). Comprar = abrir la caja: siempre da la normal y con `DECK_BOX_EXOTIC_ODDS` (2 %) también la exótica si no la tenías. `POST /api/shop/deck` y `buy_deck` devuelven además `deck:{id, exotic:boolean}` (exotic=true si tocó).

## Cosméticos de perfil
- `shared/cosmetics.js`: `export const COSMETICS = [{id, kind:'frame'|'portrait'|'banner'|'title', name, desc, rarity:'comun'|'raro'|'epico'|'mitico', price /*0 = solo en sobre*/, animated:boolean}]`, `export const COSMETIC_PACK = {id:'mirror', name:'Sobre del Espejo', price, slots, odds:{comun,raro,epico,mitico}}`, `export const COSMETIC_DUPE_DUST = {comun:20, raro:50, epico:120, mitico:300}`. Los de `price:0` (y todos los míticos) SOLO salen en el Sobre del Espejo.
- Arte `shared/art/cosmetics.js`: `frameSVG(id,{size})` (marco que rodea el avatar, overlay transparente en el centro), `portraitSVG(id)` (retrato exclusivo cuadrado para usar como foto de perfil), `bannerSVG(id,{w,h})` (fondo/cabecera del perfil, tipo papel o lienzo, animados cuando `animated`), `titleBadge(id,text?)` (HTML/SVG de la insignia de título), `cosmeticPreviewSVG(id)` (miniatura para tienda), `mirrorPackSVG()` (arte del sobre).
- Perfil equipado: `{frame, portrait, banner, title}` (ids o null). Si `portrait` está puesto, sustituye a la foto subida.
- Node: `GET /api/shop` añade `cosmetics:[Cosmetic & {owned}]` y `cosmeticPack` (= COSMETIC_PACK). `POST /api/shop/cosmetic {id}` (solo `price>0` y no poseído; descuenta el saldo atómicamente; 400 desconocido/price 0, 409 ya lo tienes, 402 sin saldo) → `{balance, cosmetics, item:{kind:'cosmetic', id, isNew:true}}`. `POST /api/shop/open {packId:'mirror'}` abre el Sobre del Espejo (cobra `price`; `slots` huecos con rareza según `odds` y cosmético al azar de esa rareza, incluidos los `price:0` y los míticos; RNG crypto) → `{items:[{kind:'cosmetic', id, isNew, dust?}], balance}`; un duplicado (también dentro del mismo sobre) da `dust` según `COSMETIC_DUPE_DUST` y se suma al polvo. `GET /api/collection` añade `cosmetics:[ids]` y `profileCosmetics:{frame,portrait,banner,title}`. `PUT /api/profile/cosmetics {frame?,portrait?,banner?,title?}`: cada clave presente es un id poseído del tipo correcto o `null` (quitar); las ausentes no cambian; todo o nada (400 desconocido/tipo equivocado, 403 no poseído) → `{profileCosmetics}`. `User` y `PublicUser` añaden `cosmetics:{frame,portrait,banner,title}` (también en `GET /api/users`, `/api/users/:username`, `/api/friends` y en los `players` de `room` por WS, que salen de `PublicUser`; se fijan al sentarse). Tests: `TBC_TEST_COSMETIC=<id>` fuerza ese cosmético en todos los huecos del sobre.
- Supabase: tabla `user_cosmetics` (RLS: solo lectura propia) y columnas `profiles.cosmetic_frame|portrait|banner|title` (legibles por tabla, son públicas). Catálogo en `_tbc_cosmetics()` (constante generada de `shared/cosmetics.js`; `test/api.test.js` comprueba que coincide). RPC `buy_cosmetic(p_id)` → `{balance, cosmetics, item}`; `set_profile_cosmetics(p_frame, p_portrait, p_banner, p_title)` → `{profileCosmetics}` (null = quitar; `''`/no enviado = sin cambios); `open_pack('mirror')` → `{items, balance}` igual que en Node (test: setting `app.test_cosmetic=<id>`); `get_shop` (`cosmetics`, `cosmeticPack`), `get_collection` (`cosmetics`, `profileCosmetics`), `me`, `get_profile`, `get_friends` y `search_users` añaden `cosmetics`.
