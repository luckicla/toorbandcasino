# Toorband Casino en GitHub Pages + Supabase — contrato

La web estática se publica en GitHub Pages (`https://luckicla.github.io/toorbandcasino/`). El "backend" es Supabase (plan gratis): Auth, Postgres con RLS, Storage y Realtime. El servidor Node (`server/`) se mantiene como alternativa para hosting propio.

## Selección de backend en el front
`public/js/config.js` exporta `SUPABASE_URL` y `SUPABASE_ANON_KEY` (la anon key es pública por diseño). Si están vacíos → se usa el servidor Node (REST + `/ws`) como ahora. Si están rellenos → adaptador Supabase. Las vistas NO cambian: `api(path, opts)` y `socket` mantienen la misma interfaz y formas de datos de CONTRACT.md.
Librería: `@supabase/supabase-js@2` importada desde `https://esm.sh/@supabase/supabase-js@2` (solo cuando hay config).

## Rutas relativas
Pages sirve en `/toorbandcasino/`, así que **nada de rutas absolutas** (`/shared/`, `/css/`, `/api`, `/favicon.svg`). El artefacto de Pages es: contenido de `public/` en la raíz + `shared/` dentro como `shared/`. Mismo layout que sirve el servidor Node, así que rutas relativas funcionan en ambos.

## Auth
Usuario + contraseña. Email sintético: `<username en minúsculas>@users.toorband.app`, `options.data.username` con el nombre tal cual. Requiere en Supabase: Auth → Providers → Email → **desactivar "Confirm email"**. Username `^[a-zA-Z0-9_]{3,20}$` (lo valida también el trigger), contraseña ≥ 8.

## Base de datos (`supabase/schema.sql`, se pega una vez en el SQL Editor; idempotente)
Tablas: `profiles`, `user_cards`, `user_items`, `loadouts`, `friendships`, `rooms`, `room_seats`, `daily_claims`. RLS activado en todas; los clientes **solo leen** lo permitido y **toda escritura va por RPC `security definer`** (salvo nada). Trigger en `auth.users` → crea perfil (1000 Óbolos, 3 comunes distintos y en la Tirada). Storage: bucket público `avatars`, cada usuario solo escribe en `<uid>/`.

RPCs (todas devuelven `jsonb` con las mismas formas que CONTRACT.md; errores con `raise exception '<mensaje en español>'`):
```
me()                                  -> User
update_profile(p_display_name, p_bio) -> User
set_avatar(p_url text)                -> User   (solo URLs del bucket avatars/<uid>/)
claim_daily()                         -> {balance, amount}
get_profile(p_username)               -> {user: PublicUser & {stats, friendship}}
search_users(p_q)                     -> {users}
get_friends()                         -> {friends, incoming, outgoing}   (online/roomId lo añade el front con Presence)
friend_request(p_username) / friend_accept(p_username) / friend_decline(p_username) / friend_remove(p_username)
get_shop()                            -> {packs, balance}
open_pack(p_pack)                     -> {items, balance}   (misma economía/odds que shared/packs.js y server/shop.js)
get_collection()                      -> {cards, items, loadout}
upgrade_card(p_id) / craft_card(p_id) -> {card, items}
set_loadout(p_ids text[])             -> {loadout}
list_rooms()                          -> {rooms}  (públicas, abiertas, actualizadas hace < 2 min)
create_room(p_name,p_mode,p_private,p_max,p_stakes,p_bots,p_reveal?,p_deck?,p_deck_exotic?,p_omen?) -> {room}  (p_deck/p_deck_exotic: baraja de la sala, debe poseerla, null = la equipada del creador, se guarda en `rooms.deck`/`deck_exotic` y sale en `RoomSummary.deck:{id,exotic}`; p_omen: Presagio opcional, false por defecto; host = creador, code solo al creador, máx 3 abiertas)
room_by_code(p_code)                  -> {room}
room_join(p_room uuid)                -> {room, chips}  (buy-in flexible: min(100×base, saldo), mínimo 20×base; idempotente)
room_sync(p_room, p_seats jsonb, p_results jsonb) -> ok  (SOLO host: [{user_id,chips}] y [{user_id,won,pot}] → stats/xp; chips por usuario ≤ 20× su buy-in)
room_leave(p_room)                    -> {refunded, balance}  (devuelve las fichas sincronizadas)
room_heartbeat(p_room)                -> ok  (host, cada 30 s; mantiene la sala listada)
room_close(p_room)                    -> ok  (host)
room_settle(p_room, p_user)           -> {refunded}  (SOLO host, idempotente: liquida el asiento de quien cerró la pestaña sin avisar; nunca el del host)
```
`p_*` son los nombres de parámetros (supabase-js: `rpc('open_pack', {p_pack:'moon'})`).

## Online: host autoritativo con Realtime
Canal `room:<roomId>` (broadcast, `self:false`). El **host** (creador de la sala) ejecuta en su navegador el motor (`shared/engine/*`) y el bucle de sala (port de `server/rooms.js`: bots, turnos 25 s, 4 s entre manos, `room_sync` tras cada mano). Mensajes broadcast:
- cliente→host: `join {userId, player}`, `act {userId, action}`, `chat {userId, from, text}`, `leave {userId}`
- host→clientes: `state {to:userId, view}`, `events {events}`, `room {room}`, `chat {from,text,at}`, `left {to, reason}`, `closed {}`
El adaptador `socket` traduce esto a los mismos mensajes que el WS de Node (`room`, `state`, `events`, `chat`, `left`, `error`) para que la mesa y `tablehost.js` no cambien. Si el host se va, la sala se cierra y cada uno cobra sus fichas sincronizadas con `room_leave`. (Limitación aceptada: moneda ficticia; un cliente con devtools podría ver vistas ajenas.)
**Recargar (F5):**
- *Invitado*: `room_join` es idempotente (devuelve su asiento y fichas sin cobrar otra vez), reenvía `join` y el host, que ya lo tiene sentado, le reenvía `room` + su `state`. El host solo da por desconectado a un jugador si su clave de presencia desaparece del todo (el `leave` de la pestaña vieja puede llegar después del `join` de la nueva).
- *Anfitrión*: tras cada cambio guarda la sala/motor (`tbc.host.<roomId>`: estado, asientos, bots, turno con su tiempo restante, `roomId`, `savedAt`) en `sessionStorage` y, de respaldo, `localStorage`; se refresca cada 5 s y en `pagehide`. Al volver a montar la mesa como host con una copia de ≤ 30 s se restaura y se rearman los turnos (el reloj estuvo parado). Mientras tanto los invitados ven «El anfitrión se está reconectando…» (cuenta atrás de 30 s, mesa congelada; mensaje `host` del socket). Si no vuelve en 30 s cada invitado hace `room_leave` (cobra lo sincronizado); si el host vuelve tarde, no se restaura nada: se cierra la sala (`room_leave`) y se borra la copia.
- *Pestaña cerrada de verdad*: el invitado es retirado por el host tras la gracia (60 s) y su asiento se liquida con `room_settle`; si esa RPC no está desplegada, o el host ya no está, cobra al volver: al cargar `me`/iniciar sesión se llama a `room_leave` de los asientos colgados (no si la URL es una mesa, ni si otra pestaña viva del navegador tiene el asiento: marca `tbc.seat.<uid>`).
- Entrar en una sala sin respuesta termina con aviso y botón «Reintentar» (nunca «Tomando asiento…» eterno).

Presencia global: canal `lobby` con Presence `{username, roomId}` → amigos online/«Unirse».

## Publicación
`.github/workflows/pages.yml`: en push a main, monta `_site/` (public/ + shared/), escribe `config.js` desde los secrets/vars `SUPABASE_URL` y `SUPABASE_ANON_KEY` del repo (si existen), y despliega con `actions/deploy-pages`.
