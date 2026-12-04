# Pendiente (para retomar cuando haya límite)

Orden recomendado:

1. **HECHO (agente A, falta commit)** — **Simplificación de arcanos**: 1 arcano por mano y la carta descansa N manos (I:3, II:2, III:1); un efecto por carta, derecho = te beneficia, invertido = contraparte mala contra rival/banca; Presagio opcional al crear sala o práctica (apagado por defecto; `omen` en `POST /api/rooms`, `p_omen` en `create_room`). Hay que volver a ejecutar `supabase/schema.sql`.
2. **Apertura de sobres** (rama `wip2-2026-12-04`): quitar tirones y cambiar los efectos de rareza por un aura nebulosa pequeña alrededor de la carta.
3. **Baraja de la sala + sonidos por baraja** (HECHO en el árbol de trabajo, falta commit; hay que volver a ejecutar `supabase/schema.sql`):
   - Al crear sala, el creador elige una de SUS barajas (normal o exótica que posea; por defecto la equipada). Todos en la mesa ven las cartas con esa baraja (en vez de cada uno la suya). En offline se usa la equipada (o se elige antes de empezar).
   - Guardar `deck: {id, exotic}` en la sala: `POST /api/rooms`, `create_room(p_deck text, p_deck_exotic boolean)` (validar que el creador la posee), `RoomSummary.deck`, mensaje `room` del WS / Realtime; chip con la baraja en la lista de salas y en la cabecera de la mesa.
   - Selector visual en «Crear sala» con las cajas/abanicos de las barajas que posees.
   - Efectos de sonido por baraja: cada una de las 21 (y su exótica, con un toque extra) con su propio set para repartir / voltear / barajar (p. ej. talavera = cerámica, synthwave = sintes, steampunk = engranajes, hielo = cristal, ouija = madera, pixel = chiptune…), definidos en `public/js/audio/sfx.js` con síntesis, y la mesa los usa según la baraja de la sala.
   - Tests Node + SQL + E2E.
4. **Pantallas de entrada y salida de cada modo** (nuevo):
   - Al entrar en Blackjack o Hold'em (online u offline): pantalla de presentación con animación propia de cada modo (título del modo grabado, el Cartomante barajando, cartas que se reparten en abanico, nombre de la sala y la regla de cartas/presagio), que dé la sensación de «estás entrando a jugar».
   - Al salir de la mesa: pantalla de carga/transición de vuelta (cartas que se recogen, telón o humo) hasta que cargue el menú.
   - La música acompaña: al entrar se ahoga el tema del menú, suena un stinger de entrada y arranca el arreglo del modo; al salir, stinger de salida y vuelta al tema del menú (usar `music.setScene`/`music.stinger` y el filtro de `drown`).
   - Rendimiento: solo transform/opacity; que no retrase la conexión a la sala (la carga real ocurre detrás).
5. **Android** (rama `wip-2026-12-04`): terminar mesa y tienda en móvil.
6. **Rendimiento fase 2** (rama `wip-2026-12-04`, ver PERF.md).
7. **Textos breves** de explicaciones y **tutorial** (rama `wip-2026-12-04`).
8. Agentes que prueben el juego desde cero y reporten fallos.
