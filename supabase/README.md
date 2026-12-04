# Toorband Casino · Supabase

Backend gratis (plan Free) para la web de GitHub Pages. Contrato en `SUPABASE.md` y `CONTRACT.md`.

## Pasos (una sola vez)

1. Entra en [supabase.com](https://supabase.com), crea un proyecto nuevo y guarda la contraseña de la base de datos.
2. **Authentication → Providers → Email**: desactiva **Confirm email** y guarda. (Los usuarios entran con un email sintético `usuario@users.toorband.app`, no recibe correos.)
3. **SQL Editor → New query**: pega todo `supabase/schema.sql` y pulsa **Run**. Se puede volver a ejecutar sin riesgo (es idempotente y no borra datos). Si el editor avisa de "destructive operations", es por los `drop policy/trigger if exists`: acepta.
4. **Project Settings → API**: copia **Project URL** y la clave **anon public**. No uses nunca la `service_role` en la web.
5. En GitHub, repo `luckicla/toorbandcasino` → **Settings → Secrets and variables → Actions → New repository secret**: crea `SUPABASE_URL` y `SUPABASE_ANON_KEY` con esos dos valores.
6. **Settings → Pages → Source: GitHub Actions**. Haz push a `main` y el workflow publica la web.

Comprobaciones rápidas: en **Storage** debe existir el bucket público `avatars`, y en **Table Editor** las 10 tablas con RLS activado. Realtime (broadcast/presence) no necesita configuración.

## Probar el esquema en local

`bash supabase/test/run.sh` levanta un Postgres 16 temporal en `/tmp/pg`, simula lo mínimo de Supabase (`test/stubs.sql`), aplica `schema.sql` dos veces y ejecuta `test/tests.sql` (RLS, economía, barajas, cosméticos, amigos, salas, storage). Falla con código distinto de 0 si algo no cuadra. `VERBOSE=1` lista todas las comprobaciones.

## Notas de seguridad y límites

- Los clientes solo leen (RLS); todo se escribe por RPC `security definer`. `profiles.balance` y `xp` no se pueden leer por tabla, solo con `me()`.
- Tiradas de sobres con CSPRNG (`gen_random_uuid`), no con `random()`.
- El host es autoritativo (su navegador corre el motor), así que `room_sync` acota lo que puede escribir: fichas ≤ 20× el buy-in de cada jugador, resultados que cuentan como máximo cada 2 s por jugador. Un host malicioso aún puede inflar fichas hasta ese tope (moneda ficticia, limitación aceptada en el contrato).
- Salas sin latido > 5 min se cierran solas y devuelven las fichas sincronizadas (se limpia al llamar a `list_rooms`, `create_room` o `room_join`).

## Extras

Las 25 RPC del contrato más `buy_deck(p_deck)` y `set_deck(p_deck, p_exotic)` (barajas) y `buy_cosmetic(p_id)` y `set_profile_cosmetics(p_frame, p_portrait, p_banner, p_title)` (cosméticos de perfil; `open_pack('mirror')` abre el Sobre del Espejo), con sus nombres y parámetros exactos. Pequeñas ampliaciones que el front puede aprovechar:

- `RoomSummary` incluye `hostId` (uuid del host). `code` solo viene en la respuesta de `create_room`; la tabla `rooms` no deja leerlo. `players` cuenta solo humanos sentados (los bots los lleva el host).
- `create_room`: todos los parámetros tienen valor por defecto (`p_max` null = máximo del modo). Máx. 3 salas abiertas por host.
- `update_profile`: `null` = no cambia; `''` en `p_display_name` = volver al username. `set_avatar(null)` o `''` quita el avatar.
- `room_leave` es idempotente (si no estás sentado devuelve `refunded: 0`) y, si sale el host, cierra la sala. `room_join` libera solo el asiento que tuvieras en una sala ya cerrada.
- `room_sync` no falla por usuarios que ya no están sentados (los ignora) y recorta las fichas al tope en vez de rechazar el lote.
- `friend_request` devuelve `{ok, friendship}`; si la otra persona ya te había pedido amistad, la acepta.
- `claim_daily` usa el día natural de `Europe/Madrid`.
