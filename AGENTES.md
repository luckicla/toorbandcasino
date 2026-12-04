# Equipo de agentes preparado (para lanzar cuando haya límite)

Reglas comunes para TODOS (pegar al inicio de cada prompt):
- Repo: /home/claude/toorbandcasino. Node 22 sin dependencias, front sin build (rutas RELATIVAS: se publica en GitHub Pages bajo /toorbandcasino/ con Supabase; también funciona con `node server/index.js`). Lee CONTRACT.md, SUPABASE.md y PENDIENTE.md lo justo.
- Moneda ficticia (Óbolos). NUNCA dinero real, compras ni microtransacciones.
- Otros agentes trabajan a la vez: relee cada archivo JUSTO antes de editarlo, cambios quirúrgicos, cada uno en sus archivos; CSS nuevo en archivos propios.
- No quitar ni reducir animaciones/efectos: optimizar CÓMO se hacen (transform/opacity, canvas único, sin filtros ni backdrop-filter animados, SVG→img cacheado con shared/art/cache.js).
- Antes de acabar: `node --test` completo y, si tocas SQL, `bash supabase/test/run.sh`. Prueba la build EXACTA de Pages (git archive → servir bajo /toorbandcasino/) además del servidor Node. NO hagas commit: lo hace el director.
- Entrega: máx. 8 líneas (archivos, qué cambia, pruebas, capturas en /home/claude/shots/, aviso si hay que re-ejecutar schema.sql).

---

## A. Simplificación de arcanos (Sonnet, effort high) — retomar de la rama `wip2-2026-12-04`
Sin Éter ni velas ni costes: máx. 1 arcano por mano, la carta usada descansa N manos (I:3, II:2, III:1). Un solo efecto por carta: derecho te beneficia; invertido es la contraparte mala contra rival/banca. Textos de una línea (estilo Balatro) con shared/arcana-markup.js. Presagio opcional al crear sala/offline (apagado por defecto, `p_omen` en create_room). Actualiza motores, bots, servidor, Supabase, host-room, UI de la mesa (Tirada «Lista»/«Descansa N», modal Derecho/Invertido), ficha, colección, tutorial y tests.
OBLIGATORIO: el sistema viejo no puede quedar en NINGÚN sitio. Antes de acabar haz `grep -rniE "éter|eter|ether|vela|candle|cost|coste|omen|presagio|upright|reversed" public shared server supabase test` y revisa cada aparición: motores (blackjack.js, holdem.js, bots.js), shared/arcana.js, arcana-visual.js, arcana-markup.js, ENGINE_NOTES.md, CONTRACT.md, server/rooms.js y api, supabase/schema.sql y tests, backend/supabase-api.js y host-room.js, mesa (table/*: asientos, Tirada, modal, leyenda, insignias, figuras, offline.js), tooltip.js y explain/* (ficha, reglas, leyenda), views (home: leyenda de la Tirada; collection: detalle, coste por nivel, mejora; shop; play/rooms/offline: interruptor de Presagios), contextmenu.js («leer efecto»), tutorial/*, cosméticos/explicaciones, textos de ayuda y tests. Deja una lista en la entrega de cada archivo tocado y confirma que el grep ya no encuentra restos del Éter.

## B. Apertura de sobres (Sonnet, medium) — retomar de `wip2-2026-12-04`
Quitar tirones (sin backdrop-filter, sin filtros animados, cartas como img, canvas único, bug de ctx.ellipse, `bg.configure({scale:.35,fps:30})` durante la apertura). Rarezas = aura nebulosa pequeña alrededor de la carta (gradientes pre-renderizados que respiran/giran con transform/opacity).

## C. Baraja de la sala + sonidos por baraja (Sonnet, high)
Ver PENDIENTE.md punto 3.

## D. Móvil + rendimiento (2 agentes Sonnet, high) — retomar de `wip-2026-12-04` y PERF.md
- D1 Móvil: carcasa (barra inferior, PWA, bottom sheets), tienda/colección/aperturas táctiles, mesas en vertical y horizontal (controles al pulgar, Tirada compacta, chat en hoja inferior, wake lock, vibración). Emular Pixel 7 (412×915 @2.625), Galaxy S20 (360×800 @3), horizontal y tablet; comprobación automática de desbordes y objetivos táctiles < 44 px.
- D2 Rendimiento: lista priorizada de PERF.md (cajas 3D y colección con content-visibility/IntersectionObserver, arranque en paralelo + modulepreload + imports diferidos, kit.js de la mesa con memoArt, box-shadow animados → ::after con opacity, ambiente CSS, un solo bucle rAF, fondo WebGL que baja resolución/fps con overlays y en móvil). Medir antes/después con CPU 4× y en perfil móvil.

## E. Investigación de diversión y retención SANA (Sonnet, high) → documento de diseño
Investiga (WebSearch/WebFetch) cómo hacen Pokerist y otros juegos sociales de casino sus tragaperras y ruleta (estructura de rodillos, líneas, comodines, rondas de bonus, jackpots progresivos sociales, mesas de ruleta multijugador, apuestas internas/externas, historial de números, chat), y qué mecánicas hacen que un juego sea divertido mucho tiempo con amigos: progresión (niveles, misiones diarias y semanales, colecciones, logros), variedad (eventos temáticos, máquinas desbloqueables), juego social (mesas compartidas, celebraciones visibles, competiciones amistosas, regalos de Óbolos entre amigos, clasificaciones entre amigos), ritmo y «juice» (animaciones, sonido, anticipación).
LÍMITES éticos obligatorios (Lluc quiere divertirse con sus amigos, sin lucro): nada de patrones oscuros que fuercen a seguir jugando (sin «casi premio» trucado, sin mensajes de recuperar pérdidas, sin cuentas atrás de presión, sin manipular probabilidades según el jugador); RTP transparente y probabilidades visibles; recompensas por jugar con amigos y por variedad, no por tiempo sin parar; avisos suaves de descanso tras sesiones largas.
Entrega: `docs/diseno-tragaperras-ruleta.md` con: economía en Óbolos equilibrada con el resto del juego (RTP ~95–97 %, apuestas, botes), tabla de pagos y probabilidades de la tragaperras temática (símbolos de tarot: arcanos, velas, calaveras, lunas…), rondas de bonus (p. ej. «Tirada del Destino»: elige 3 cartas boca abajo), jackpot progresivo compartido entre amigos, reglas de ruleta europea (un solo 0) con tapete místico, apuestas y pagos, sistema de misiones/logros/niveles, y qué datos guardar en servidor/Supabase. Este documento lo usan F y G.

## F. Tragaperras 2.5D «El Oráculo» (Sonnet, high; después de E)
Modo nuevo «Tragaperras» (individual, sin multijugador) según docs/diseno-tragaperras-ruleta.md: máquina 2.5D en estilo grabado místico (mueble con perspectiva, rodillos cilíndricos con curvatura y desenfoque de movimiento simulado sin filtros pesados, palanca animada, luces/velas, pantalla de bonus), 5×3 con líneas configurables, comodines y dispersores con símbolos de tarot originales (SVG generado, en shared/art/slots/), ronda de bonus, jackpot progresivo social, animaciones de premio (cascada de monedas en canvas), sonido con public/js/audio/sfx.js y escena musical propia (música.setScene('slots')). Resultado calculado en SERVIDOR (Node: endpoint; Supabase: RPC security definer con RNG CSPRNG `_tbc_rand()`), nunca en el cliente; el cliente solo anima. Historial, estadísticas, misiones. Entrada desde «Jugar» con pantalla de entrada (public/js/modeintro.js). Tests de RTP por simulación (≥1 M tiradas en test rápido de la función pura) y SQL.

## G. Ruleta 2.5D multijugador «La Rueda del Destino» (Sonnet, high; después de E)
Modo nuevo «Ruleta» europea multijugador según el documento: rueda 2.5D (perspectiva, bola con física simulada creíble y rebotes, deceleración), tapete místico con todas las apuestas (pleno, caballo, transversal, cuadro, seisena, docena, columna, rojo/negro, par/impar, falta/pasa), fichas arrastrables, rondas con temporizador compartido (fase apuestas → no va más → giro → pago), historial de números, chat, celebraciones visibles para la mesa, salas públicas/privadas como las de cartas, offline contra nadie (solo tú). Número ganador en servidor (Node: rooms + ws; Supabase: el host autoritativo genera con crypto.getRandomValues y lo registra con una RPC que valida pagos; o RPC que sortea si es más sencillo). Apuestas y pagos validados en servidor. Tests de pagos y de rondas.

## H. Sala con espera real (Sonnet, medium)
Que la cuenta atrás de 10 s de la sala de espera pause de verdad el inicio de mano en servidor/host (Node rooms.js y host-room.js), y «Estoy listo» de todos adelante el comienzo.

## I. Probadores (2 Haiku, low) — al final
Jugar desde cero en escritorio y en móvil (Playwright), cada uno con un foco (flujos y textos / errores y casos límite), y devolver solo una lista `error · dónde · cómo reproducirlo`.
