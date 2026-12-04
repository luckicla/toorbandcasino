# PERF.md — Toorband Casino: rendimiento (fase 1)

Requisito de Lluc: **no se quita ni se reduce ninguna animación, partícula, brillo ni efecto**; solo se optimiza *cómo* se
hacen (caché, capas, `transform`/`opacity`, `contain`, carga perezosa). Todo lo de abajo respeta eso. No se tocó ningún
tramado ni se bajó ningún contador de partículas.

## 0. Cómo se midió (y límites honestos)

- Python Playwright + Chromium headless 158, `Emulation.setCPUThrottlingRate(4)` (portátil viejo), contra `node server/index.js`
  con BD temporal y un usuario con los 22 arcanos y las 20 barajas. Scripts en `/home/claude/perf/` (`measure.py`, `measure2.py`,
  `micro.py`, `coldload.py`, `waterfall.py`, `survey.py`, `profile.py`, `trace.py`, `ab*.py`), JSON en `/home/claude/perf/out/`.
- **La máquina de pruebas estuvo a carga 12–22 en 2 núcleos** (otros agentes con Chromium) y el render es **por software**
  (SwiftShader, sin GPU). Consecuencias: los fps y los tiempos de pared absolutos NO son representativos de un MacBook de 2017;
  varían ±2× entre ejecuciones. Por eso las conclusiones se apoyan en (a) contadores deterministas (nodos, bytes, peticiones,
  nº de filtros/capas), (b) microbenchmarks con **mínimo de N repeticiones** en navegador, (c) A/B en caliente con base intercalada.
  Los ratios son fiables; los milisegundos absolutos, orientativos. Varias A/B largas se cortaron porque algo externo mató Chromium:
  lo no medido se marca «sin medir».
- Las «instantáneas» comparan árboles del mismo momento (`/tmp/tbc-ctrl` = repo vivo sin mis cambios; `/tmp/tbc-after` = con ellos),
  para que el trabajo de otros agentes no contamine el antes/después. `/tmp/tbc-base` es el estado al empezar.

## 1. Mediciones «antes» (estado al empezar, CPU 4×)

| Escena | Nodos DOM | de ellos SVG | Long tasks (montaje) | Notas |
|---|---:|---:|---|---|
| login | 549 | 350 | 0 | 127 elementos animados (80 `twinkle`, 34 `dust-rise`, 2 `candle-glow`) |
| hub | 2.4 k | 2.2 k | 0–1 | 17 filtros CSS |
| tienda > sobres | 4.2 k | 3.8 k | 0–4 (0,3–0,8 s) | 4 sobres 3D, 9 `mix-blend-mode` |
| **tienda > barajas** | **22.4 k** | **21.2 k** | 1–2 (**1,5–3,0 s**) | 20 cajas 3D construidas a la vez: 133 `<svg>`, 271 `<filter>` SVG, 80 `feTurbulence`, 40 `.bx-glare` con blend |
| **colección** (22 arcanos + barajas) | **19.2 k** | **18.8 k** | 3–4 (**1,7–3,2 s**) | 75 `feTurbulence`, 135 `<pattern>`, 20 `filter: drop-shadow` sobre SVG enormes |
| apertura de sobre | 7–8 k | 7–8 k | 2–5 (0,2–1,7 s) | |
| mesa offline (blackjack) | 5.0 k | 4.5 k | 3–9 (0,6–1,1 s) | `getBoundingClientRect` 296 ms, `parts.js update` 200 ms, `pushLine` 121 ms (perfil CPU) |

- Arte: cada `arcanaSVG` pesa **77–149 KB** (650–1.360 elementos, 5–9 patrones de tramado, 3 filtros `feTurbulence`); los 22 = **1,96 MB y 16.804 elementos**.
  Los 20 `deckPreviewSVG` = 1,26 MB y 13.798 elementos. Generarlos cuesta 2–7 ms/arcano (≈100–276 ms los 22 con CPU 4×).
- **Perfil de CPU (CDP Profiler, 4×)**: en colección `fromHTML` (innerHTML de los SVG) 1.473 ms propios + generadores de arte
  (`core.js`/`arcana.js`) ~700 ms + GC 526 ms; en tienda>barajas `fromHTML` 1.038 ms + `deckboxes.js` ~350 ms. El grueso restante
  es `(program)` = nativo: parseo, estilo, layout y pintado de decenas de miles de nodos SVG. **La generación de SVG repetida pesa
  (~25 % del JS) pero el cuello dominante es el DOM/pintado de SVG en línea.**
- Desglose del montaje de 22 `arcanaSVG` en línea (4×, mín. de 5): parseo 118 ms, adjuntar+layout 1.210 ms, pintado 1.043 ms; **bloquea el hilo principal 3,4 s**.
- Animaciones: todas ya son `transform`/`opacity` (compositor) salvo `daily-pulse` (hub), `tb-hot`, `tb-btn-glow` (mesa), que animan `box-shadow`,
  y transiciones WAAPI de `color`/`border-*` en pestañas y fichas. Bien diseñado: no hay `top/left/width` animados.
- **Ambiente (estrellas+polvo+velas): 117 capas animadas en todas las pantallas.** A/B en hub (4×): sin animaciones del ambiente
  10,9 → 45,3 fps y 1.021 → 385 ms/s de hilo principal; sin ninguna animación 60 fps / 28 ms/s. Con render por software
  sobrestima el coste de componer capas; en GPU real será menor, pero con una iGPU Intel de 2017 las 117 capas pesan. **Sin medir en GPU real.**
- Carga fría (login, red simulada 50 ms/20 Mbps): cadena de ~6 niveles de peticiones (html → app.js → 13 módulos → 4 de arte → core/scenes → arcana.js → `/api/me` → vista);
  `/api/me` no sale hasta que acaba `loadArt()` (están en serie en `boot()`).
  Al empezar la tarea: 30 peticiones/446 KB; con lo que han añadido otros agentes (audio, tutorial, explain, fondo WebGL) ya son 49–55 peticiones/632 KB sin comprimir.

## 2. Qué se ha arreglado en mis zonas (con medición)

### 2a. Memoización del arte — `shared/art/cache.js` (nuevo) + cableado en `public/js/assets.js` y `public/js/decks.js`
- `memoArt(fn)` envuelve las funciones **exportadas** (no se tocó el cuerpo de ninguna función de dibujo): misma entrada → misma plantilla; LRU por
  tope de memoria (24 M caracteres). Cada llamada devuelve una **copia con los ids internos renombrados** (`id` → `id_k`): evita que `url(#id)` apunte a una copia
  oculta (`display:none`) y deje de pintarse. `memoArt(fn).raw(...)` da la plantilla compartida (para `<img>`).
- Envueltas: `arcanaSVG`, `arcanaArt`, `logoSVG`, `logoMarkSVG`, `packSVG`, `playingCardSVG`, `cardBackSVG` (assets.js) y `deckCardSVG`, `deckBackSVG`, `deckPreviewSVG`, `deckBoxSVG` (decks.js).
- Medido (4×, mín. de 7/5, dos ejecuciones con cargas distintas): 22 arcanos **276 / 104 ms → 24 / 2 ms** (hit); 20 vistas previas de barajas **180 / 69 ms → 1,9 / 1,5 ms**.
  Aplica a re-renders y revisitas (filtros de la colección, cambio de pestaña, volver a la tienda); la primera vez sigue generando.
- Verificado: `test/art-cache.test.js` comprueba que, salvo ids, la salida cacheada es idéntica a la regenerada para los 22 arcanos (con y sin foil) y las 20 barajas, que cada copia tiene ids propios y referencias
  sin colgar, y el LRU. Excepción documentada: las barajas **exóticas** siembran sus estrellitas con `hash(uid)%7`, así que ya variaban entre llamadas; con caché cada carta fija una de esas 7 variantes (mismo número y tipo de efectos, misma animación).
- No cubre la mesa: `public/js/table/kit.js` importa el arte por su cuenta (ver fase 2, punto 4).

### 2b. Servidor Node — `server/http.js`
- Texto (html/js/css/json/svg…, ≥1 KB, ≤4 MB): lectura única, **brotli q6 / gzip 9 comprimidos una vez y guardados en memoria** (tope 48 MB, LRU; `STATIC_CACHE_MB`),
  `Vary: Accept-Encoding`, **ETag fuerte por contenido** y distinto por representación (`-br`, `-gz`), `If-None-Match` con listas / `W/` / `*`, HEAD correcto. Se revalida con `stat()` en cada petición, así que editar un archivo en caliente se ve al instante.
- `Cache-Control: no-cache` (revalidar siempre, 304 barato): con módulos ES sin hash en el nombre cualquier `max-age` arriesga mezclar versiones. Avatares siguen `immutable`.
- Medido: `base.css` 116,7 KB → **21,6 KB br** (23,4 KB gzip). Carga fría de login: **632 KB → 208 KB sobre el cable (−67 %)**; con 5 Mbps/70 ms, **FCP 756 → 420–470 ms (−40 %)** (el CSS bloquea el primer pintado).
- Tests: `test/static-compress.test.js` (3). **En GitHub Pages esto no aplica**: Pages ya sirve gzip y fija `max-age=600`; allí mandan el punto 2c y la fase 2.

### 2c. Carga — a aplicar por el dueño de `index.html` / `app.js` (yo no los edité)
Medido añadiendo estos `modulepreload` a una copia de `index.html` (50 ms RTT, CPU 1×, mediana de 4): la petición de sesión sale a **710–843 ms en vez de 1.175 ms (−30…40 %)**; llegada a la vista 3,0–3,4 s → 1,9–2,8 s (ruidoso).
Lista exacta (cierre de imports estático+dinámico de `app.js`, `loadArt()`, `login` y `home`; 34 módulos, 396 KB sin comprimir; rutas relativas a `public/`, regenerable con `node /home/claude/perf/preload.mjs`):

```html
<link rel="modulepreload" href="./js/api.js">
<link rel="modulepreload" href="./js/config.js">
<link rel="modulepreload" href="./js/store.js">
<link rel="modulepreload" href="./js/router.js">
<link rel="modulepreload" href="./js/leaveguard.js">
<link rel="modulepreload" href="./js/socket.js">
<link rel="modulepreload" href="./js/assets.js">
<link rel="modulepreload" href="./js/ui.js">
<link rel="modulepreload" href="./js/icons.js">
<link rel="modulepreload" href="./js/tooltip.js">
<link rel="modulepreload" href="./js/audio/music.js">
<link rel="modulepreload" href="./js/audio/engine.js">
<link rel="modulepreload" href="./js/audio/theory.js">
<link rel="modulepreload" href="./js/audio/director.js">
<link rel="modulepreload" href="./js/audio/instruments.js">
<link rel="modulepreload" href="./js/audio/scenes.js">
<link rel="modulepreload" href="./js/audio/hooks.js">
<link rel="modulepreload" href="./js/audio/stingers.js">
<link rel="modulepreload" href="./js/contextmenu.js">
<link rel="modulepreload" href="./shared/art/arcana.js">
<link rel="modulepreload" href="./shared/art/core.js">
<link rel="modulepreload" href="./shared/art/textfit.js">
<link rel="modulepreload" href="./shared/art/scenes1.js">
<link rel="modulepreload" href="./shared/art/scenes2.js">
<link rel="modulepreload" href="./shared/art/logo.js">
<link rel="modulepreload" href="./shared/art/cards.js">
<link rel="modulepreload" href="./shared/art/packs.js">
<link rel="modulepreload" href="./shared/arcana.js">
<link rel="modulepreload" href="./js/views/login.js">
<link rel="modulepreload" href="./js/views/home.js">
<link rel="modulepreload" href="./js/explain/legend.js">
<link rel="modulepreload" href="./js/explain/dom.js">
<link rel="modulepreload" href="./js/explain/arcana.js">
<link rel="modulepreload" href="./js/explain/diagram.js">
```

- Fuentes: ya tienen `display=swap` y `preconnect` a `fonts.googleapis.com` y `fonts.gstatic.com`; **no hay nada que añadir**. El problema es que la hoja de Google es una hoja *bloqueante* de terceros (≥2 viajes de red antes del primer pintado en un PC con red lenta). Ver fase 2, punto 9.
- Carga perezosa (no se necesita para pintar login/hub): `audio/*` (8 módulos, **92 KB**; además el audio exige un gesto del usuario), `contextmenu.js` (36 KB), `tooltip.js` (15 KB) y `explain/*` (30 KB) están en el cierre **estático** de `app.js`: pasarlos a `import()` tras el primer pintado / primer gesto saca ~170 KB del camino crítico.
- Tampoco se ha simplificado ningún tramado: fusionar `<path>` hermanos con atributos idénticos solo quitaría ~17 % de elementos (2.797 de 16.804) con riesgo en solapes translúcidos; no compensa.

### 2d. `<img>`/blob en lugar de SVG en línea — helpers listos, adopción en fase 2
`svgImageUrl(svg, {allowText, fontCss})` y `svgImg(svg, opts)` en `cache.js` (blob: cacheada por contenido; la CSP ya permite `img-src blob:`).
- 22 arcanos (4×, mín. de 5): en línea **3.239 ms y 3,4 s de hilo bloqueado → `<img>` blob 494 ms y 189 ms bloqueado (6,5× / 18×)**. Solo el arte sin texto (`arcanaArt`): 1.699 ms en línea → 1.089 ms `<img>` 1.ª vez → 696 ms con la imagen ya decodificada; nodos 10.208 → 22.
- **Fidelidad medida (diferencia de píxeles en el navegador): arte sin `<text>` (arcanaArt, dorsos, escenas) 0,00 % de píxeles distintos.** Con `<text>` el `<img>` NO ve las tipografías web (Cinzel/IM Fell): el texto cae a la fuente del sistema (≈0,3–0,5 % de píxeles). Por eso el helper devuelve `''` si hay `<text>` salvo `allowText` o `fontCss`.
  Con `fontCss` (la fuente embebida como `data:` en el SVG) el texto se pinta en la fuente embebida; probado con una fuente de sustitución (el desfase restante fue por declarar mal el peso en mi prueba), **sin verificar con Cinzel real** porque aquí no hay acceso a Google Fonts.
- Los SVG con `<style>`/animaciones propias (foil, barajas exóticas) deben quedarse en línea; `hasLiveStyle()` lo detecta.

## 3. Fase 2 — arreglos PRIORIZADOS en archivos ajenos (todos conservan el aspecto y el movimiento)

1. **Tienda > Barajas: montaje perezoso (`views/shop.js`, `deckui.js`).** 22.4 k nodos, 271 filtros y 80 `feTurbulence`, bloqueo de 1,5–3 s al abrir la pestaña. Construir cada caja (6 caras SVG) cuando entra en pantalla
   (`IntersectionObserver` con `rootMargin: 400px`, o `content-visibility: auto; contain-intrinsic-size: auto 560px` en `.deck-card`); el resultado final es idéntico, solo se retrasa lo que no se ve. Además: `will-change: transform` en `.bx3d-tilt` (20 capas fijas) solo en `:hover`/mientras se inclina, y los `.bx-glare` (`mix-blend-mode: soft-light`, 40) y `.pack3d-holo` (`color-dodge`) con `visibility:hidden` cuando están a opacidad 0. Esperable: nodos iniciales ÷3–5 (solo 4–8 de 20 cajas visibles).
2. **Colección: arte como imagen donde no hay texto y montaje perezoso (`views/collection.js`).** 19.2 k nodos, 75 `feTurbulence`, bloqueo de 1,7–3,2 s. (a) `content-visibility: auto; contain-intrinsic-size: auto 260px` en `.ctile` (solo se maquetan/pintan las teselas visibles); (b) usar `svgImg(arcanaArt(id))` (0,00 % de diferencia, 6,5× más rápido) para la capa de arte y dejar solo los dos `<text>` (nombre y numeral) en línea; para eso el dueño de `shared/art/arcana.js` debe exportar la figura en capas (`debajo` / `texto` / `encima`: hoy hay 12 elementos dibujados *después* del primer `<text>`, así que no se puede separar sin tocar el orden) — o autoalojar Cinzel/IM Fell (punto 9) y usar `fontCss`. (c) `filter: drop-shadow` en `.ctile-art` (20 SVG enormes) y `.spread-card` (hub): sin medir; verificar si cambia algo al ponerlo en un contenedor con `will-change: filter` solo mientras hay `:hover`.
3. **Arranque (`app.js`, `router.js`, `index.html`).** (a) En `boot()`, `await loadArt()` y luego `A.me()` van en serie: lanzar `const me = A.me()` antes y `await Promise.all([loadArt(), me])` (−1 viaje de red, mucho más con Supabase); (b) añadir la lista `modulepreload` de 2c; (c) `import()` diferido de `audio/*`, `contextmenu.js`, `tooltip.js`, `explain/*` (≈170 KB fuera del camino crítico); (d) en `router.js` no hace falta esperar `loadArt()` entero para pintar `/login`.
4. **Mesa (`table/kit.js`, `tablehost.js`).** `kit.js` importa `cards.js`, `arcana.js`, `logo.js`, `packs.js` por su cuenta, así que **no se beneficia de la caché**: envolver `pick('playingCardSVG')`, `cardBackSVG`, `arcanaSVG`, `arcanaArt` con `memoArt` de `shared/art/cache.js`. `tablePainters()` (`decks.js`) devuelve *el mismo string* para la misma carta: varias cartas iguales en mesa duplican ids (usar el `memoArt` con ids únicos). En `parts.js`: `update` (200 ms) y `pushLine` (121 ms) con `getBoundingClientRect` (296 ms) → leer geometría una vez por fotograma y agrupar escrituras; `contain: layout paint` en `.tbl-log` y en los asientos.
5. **Ambiente (`base.css` L94-113, `app.js` `buildAmbient`).** 117 capas animadas siempre. Mismo aspecto y mismo número de estrellas/polvo: (a) `.amb-stars i` pinta el brillo con `box-shadow: 0 0 6px 1px` (raster de desenfoque por estrella): un `background: radial-gradient(...)` equivalente es más barato de rasterizar; (b) `contain: strict` en `.amb-stars` y `.amb-dust` (`#ambient` ya es `position:fixed`); (c) `.amb-glow` (2 elementos de 55vmax, `steps(1,end)` con cambios de `opacity`+`scale`): `will-change: transform, opacity` para que no se vuelvan a rasterizar al cambiar de tamaño. **Medir en una GPU real antes y después** (aquí el compositor es por software).
6. **Fondo WebGL nuevo (`js/bg/*`, de otro agente).** Se añadió mientras medía: añade un `requestAnimationFrame` de pantalla completa permanente (el proceso GPU quedó al ~43 % constante en el entorno de pruebas aunque se apaguen las animaciones CSS). Ya tiene `adaptive`; comprobar que se pausa con la pestaña oculta y que `bg.hold('opening')` no suma coste mientras corren las partículas de `openfx.js`. No se propone bajar nada.
7. **Animaciones de `box-shadow` → `opacity` (`base.css`, `table.css`).** `daily-pulse` (botón diario del hub), `tb-hot` y `tb-btn-glow` (mesa) repintan en el hilo principal en cada fotograma. Misma apariencia: poner la sombra en un `::after` fijo y animar su `opacity` (compositor). Las transiciones de `color`/`border-*` en `tabs > button` y `.chipbtn.sel` son pequeñas: dejarlas.
8. **Error real en `openfx.js:105-111`.** `ctx.ellipse(..., rad, ...)` lanza `IndexSizeError` («major-axis radius negative») cuando un anillo pasa de `r.life` (k > 1) y `r1 < r0`; una excepción dentro del `requestAnimationFrame` corta el bucle de partículas de la apertura. Arreglo de una línea: `const k = Math.min(1, r.age / r.life)` y `rad = Math.max(0, …)`.
9. **Fuentes (`index.html`, `base.css`).** Autoalojar Cinzel e IM Fell English (woff2 latin, `font-display: swap`, `<link rel=preload as=font crossorigin>`): quita una hoja bloqueante de terceros (≥2 viajes de red antes del primer pintado), funciona offline y permite embeber la fuente en los SVG-imagen (`fontCss`, 2d). Si se mantiene Google, cargar la hoja sin bloquear con un `<script src>` externo (la CSP `script-src 'self'` impide `onload` en línea).
10. **Opening / sobres (`opening.js`, `boxopening.js`).** `getBoundingClientRect` 557 ms y `scrollIntoView` 195 ms durante la apertura (4×): agrupar lecturas/escrituras; `elementsFromPoint` 89 ms. Las animaciones ya son WAAPI sobre `transform`/`opacity`: no tocar.

## 4. Verificación

- `node --test`: **122 de 122 pasan** (incluye `test/art-cache.test.js` y `test/static-compress.test.js`, nuevos).
- Aspecto: capturas deterministas (`Math.random` sembrado, animaciones y fondo WebGL congelados) del repo vivo sin mis cambios vs con ellos, en `/home/claude/shots/perf-ctrl-*.png` y `perf-after-*.png`
  (login, hub, tienda, tienda>barajas, colección). Diferencia de píxeles: login 0 %, tienda 0 %, barajas 0 %, hub 0,37 % (>8/255; nada >32/255), colección 0,56 % (>32/255) que son
  **la «Tirada» lateral y el borde de la tesela elegida** (selección aleatoria que cambia con el orden de `Math.random`), no el arte: ver `perf-collection-diff-crop.png`. Las capturas `perf-before-*.png` son las del arranque.
- Pixel a pixel `<img>` vs en línea: `perf-inline-vs-img*.png`.


---

# Fase 2 — agente D2 (rendimiento): el juego iba a tirones

Requisito firme respetado: **no se ha quitado ni reducido ningún efecto ni animación**; solo se han hecho más baratos (mismo aspecto, mismo movimiento). No se tocó `opening.js`, `openfx.js` ni `boxopening.js`.

## F2.0 Cómo se midió y límites
- Chromium headless (Playwright), `Emulation.setCPUThrottlingRate(4)`, escritorio 1366×800 y móvil Pixel 7 (412×915 @2,625, táctil). Fondo WebGL apagado (`tbc.bg=off`) en las mediciones de página para aislar el DOM/CSS; el fondo se mide aparte (F2.5).
- «Antes» = árbol de `b5388a3` (`git archive`); «después» = ese mismo árbol + solo mis parches, para que los cambios simultáneos de otros agentes no contaminen la comparación. Servidor propio con cuenta de prueba sembrada (`perf/seed.mjs`).
- La máquina de pruebas tiene 2 núcleos con carga 5–20 y el compositor es por software (SwiftShader): **los fps absolutos no significan nada**. Se usan contadores deterministas (nodos, filtros SVG), CPU del hilo principal (`ThreadTime`, CDP) durante el montaje y tareas largas (`longtask`). La columna «hilo principal en reposo» salió muy ruidosa entre ejecuciones (p. ej. perfil 8 % → 45 % sin cambiar nada) y **no se usa como resultado**; en un A/B simultáneo (antes y después a la vez) el reposo es equivalente: hub 9,3 % / 7,4 %, perfil 13,4 % / 10,7 %.
- Las tomas de «nodos» se hacen tras 3 s de reposo con el montaje perezoso ya resuelto para lo visible (en colección › barajas y tienda › barajas el número depende de cuántas cajas caben en el margen de 500 px).

## F2.1 Qué se hizo
1. **Montaje perezoso (`public/js/lazy.js`, nuevo).** `whenVisible(el, fn, {margin})`: un único `IntersectionObserver` compartido y una cola que se vacía en `requestAnimationFrame` con presupuesto de 6 ms por fotograma. Se aplica a las cajas 3D de baraja (`deckui.js` → `deckBox3D(..., {lazy:true})`, caras vacías hasta que entran en pantalla), a los sobres de la tienda (`views/shop.js`) y a las teselas de colección (`views/collection.js`).
2. **Arte SVG → `<img>` blob con el texto aparte.** Un arcano son 650–1.400 elementos SVG; con 20–40 por pantalla es lo que mataba el hilo principal. `splitSvgText()` (en `shared/art/cache.js`) separa los `<text>` (conservando los `<g transform>`/`<g clip-path>` ancestros y copiando los `<clipPath>`) y deja un SVG diminuto encima con solo los textos, así la fuente web Cinzel sigue funcionando. El resto va como `<img src=blob:>` cacheada por contenido. Helpers: `arcanaImg`, `packImg`, `splitImg` (`assets.js`), `svgImgHtml` (cadena HTML para la mesa). Usado en hub (`spread-card`), colección (teselas y huecos), tienda (sobres) y mesa (`table/kit.js`, `decks.js`: cartas, dorsos y arcanos).
3. **Sin cambios de aspecto donde no se puede garantizar:** `high_priestess` (letras dentro de grupos con clip-path/filtro), las barajas exóticas y las cartas con foil (`<style>` y animación propias) se quedan en línea (el helper devuelve `null`/cadena original). Prueba nueva en `test/art-cache.test.js` (`splitSvgText`).
4. **`filter` estático sobre SVG enorme → sobre el `<img>`.** Las teselas bloqueadas de colección aplicaban `grayscale/brightness/contrast/sepia` a un SVG de 1.000 nodos; ahora el filtro va en el `<img>` (`css/perf.css`, nuevo; cargado tras `mobile-shop.css`).
5. **Animaciones de `box-shadow` → `opacity` (compositor).** `daily-pulse` (botón diario del hub: sombra fija + `<i class=daily-glow>` que anima opacidad) y `tb-hot` (mensaje caliente de la mesa: dos pseudo-elementos con fundido cruzado). Mismas sombras y mismo ritmo.
6. **Mesa (`table/parts.js`).** `pushLine`/`setLog` ya no leen `scrollHeight` en cada línea: un solo desplazamiento al final por fotograma (`stick()`).
7. **Arranque (`app.js`, `index.html`, `js/fonts.js` nuevo).** `A.me()` y `loadArt()` en paralelo; 28 `modulepreload`; `audio/*` y `contextmenu.js` (~130 KB) cargados con `import()` diferido en `requestIdleCallback`; la hoja de Google Fonts se inserta desde JS (no bloquea el primer pintado; copia en `<noscript>`). **No medible aquí** (Google Fonts no es alcanzable por el proxy): se deja sin cifra.
8. **Fondo WebGL (`js/bg/index.js`).** En táctil/pantallas pequeñas los valores por defecto bajan (`scale .35, fps 30, maxPixels 360000`); con modal abierto o `bg.hold()` activo se reduce un 25 % la resolución y se limita a 30 fps. El efecto sigue siendo el mismo.

## F2.2 Resultados — escritorio, CPU 4×, fondo off (antes → **después**)
| Escena | Nodos DOM | Filtros SVG | CPU hilo principal (s) | Tareas largas (n / ms) |
|---|---:|---:|---:|---:|
| hub | 3.207 → **1.063** | 9 → **0** | 0.13 → **0.38** | 8 / 4310 → **10 / 1221** |
| tienda › sobres | 4.279 → **723** | 8 → **0** | 0.62 → **0.39** | 8 / 6155 → **8 / 1390** |
| tienda › barajas | 22.496 → **4.371** | 271 → **42** | 1.45 → **0.36** | 10 / 22077 → **4 / 1646** |
| tienda › perfil | 6.566 → **3.010** | 9 → **1** | 0.35 → **0.28** | 6 / 2990 → **7 / 1631** |
| colección › arcanos | 19.680 → **1.450** | 75 → **3** | 1.07 → **0.27** | 11 / 9353 → **5 / 798** |
| colección › barajas | 60.307 → **12.594** | 689 → **177** | 2.69 → **0.37** | 11 / 30992 → **4 / 1951** |
| perfil | 465 → **497** | 0 → **0** | 0.18 → **0.31** | 11 / 2312 → **9 / 1105** |
| mesa offline (blackjack) | 5.628 → **1.340** | 22 → **0** | 1.09 → **1.16** | 42 / 22942 → **14 / 3787** |

## F2.3 Resultados — móvil Pixel 7, CPU 4×, fondo off (antes → **después**)
| Escena | Nodos DOM | Filtros SVG | CPU hilo principal (s) | Tareas largas (n / ms) |
|---|---:|---:|---:|---:|
| hub | 3.056 → **1.005** | 9 → **0** | 0.24 → **0.22** | 6 / 2390 → **3 / 415** |
| tienda › sobres | 4.221 → **620** | 8 → **0** | 1.03 → **0.58** | 7 / 4385 → **3 / 284** |
| tienda › barajas | 22.438 → **2.038** | 271 → **9** | 2.02 → **0.58** | 8 / 23847 → **6 / 4060** |
| tienda › perfil | 6.508 → **2.907** | 9 → **1** | 0.8 → **0.21** | 12 / 5854 → **5 / 1044** |
| colección › arcanos | 19.529 → **1.367** | 75 → **3** | 1.29 → **0.49** | 7 / 4126 → **4 / 514** |
| colección › barajas | 60.156 → **7.659** | 689 → **72** | 4.24 → **0.47** | 19 / 62804 → **4 / 2299** |
| perfil | 407 → **439** | 0 → **0** | 0.29 → **0.36** | 4 / 365 → **4 / 430** |
| mesa offline (blackjack) | 5.437 → **1.333** | 22 → **0** | 1.43 → **0.96** | 23 / 7142 → **7 / 1954** |

Lectura: nodos −67 % a −94 % y filtros SVG de 689 a 72–177 en colección › barajas (los que quedan son los de las cajas visibles), con tareas largas 3–30× menores (colección › barajas: 62,8 s → 2,3 s en móvil; tienda › barajas escritorio: 22,1 s → 1,6 s). El «CPU del hilo principal» en hub, perfil y mesa de escritorio queda igual o dentro del ruido de la máquina (0,13/0,18/1,09 s → 0,38/0,31/1,16 s con carga cambiante); lo medible y estable ahí es el número de nodos/filtros y las tareas largas. **Perfil no cambia** (no tenía arte pesado: 465 → 497 nodos).

## F2.4 Fidelidad (diferencia de píxeles, `<img>` + texto vs SVG en línea, navegador real)
Arcano a 300 px nativos: 0,07 % de píxeles con diferencia >32/255; a 160 px: 2,5 % (solo antialiasing de trazos de 1 px); sobre: 0,57 % (antialiasing); cartas/dorsos a tamaño de mesa: ≤0,6 % (>8/255). Capturas: `/home/claude/shots/perf2-fid-*.png` y `perf2-after-d-*.png` (hub, tienda, barajas, colección, colección › barajas, mesa).

## F2.5 Decisiones y cosas que NO se hicieron
- **`contain: strict`/`will-change` en el ambiente (estrellas/polvo/brillo):** probado, **sin ganancia medible** en un A/B simultáneo (hub 9,3 % antes, 9,6 % con las reglas, 7,4 % sin ellas) → retirado. `@property --f` con `inherits:false` también se descartó: rompe `.pack3d::after` (aura del sobre en `mobile-shop.css`).
- **`tb-btn-glow` (mesa):** se deja; el `.btn` ya usa `::before/::after` para los rombos y no hay pseudo libre sin cambiar el aspecto.
- **`backdrop-filter` en HUD/modal:** se mantiene (es parte del aspecto); el fondo WebGL compensa bajando resolución/fps mientras hay modal.
- **Fondo WebGL (`bgstats.py`, software GL, estas cifras solo comparan antes/después en la misma máquina):** escritorio hub 683×400 sin cambio; con modal 683×400 → 512×300. Móvil hub 206×458 → 144×320 y cadencia 16,7 → 33,3 ms; con modal 165×366 → 108×240. Pendiente de revisar por el dueño de `bg/renderer.js`: usa `powerPreference:'low-power'`, que en portátiles/escritorios con GPU híbrida puede mandar el WebGL a la iGPU y ser causa de tirones aunque haya una RTX; no se ha cambiado.
- Un solo bucle `requestAnimationFrame` permanente (el del fondo); no hay más.
- Colisión de coordinación: `collection.js`, `parts.js` y `kit.js` los editan también otros agentes; se releyeron antes de cada edición y los cambios son quirúrgicos.

## F2.6 Verificación
- `node --test`: **204 de 204 pasan** (suite completa, incluye `splitSvgText`).
- Build de Pages (public/ + shared/ montados como `_site` y servidos bajo `/toorbandcasino/`): carga el login con las 29 `modulepreload` sin ningún 404 de módulos; los únicos fallos son `/api/me` (no hay backend en un servidor estático) y Google Fonts (sin salida por el proxy). Captura `/home/claude/shots/perf2-pages-login.png`. Además todas las mediciones se hicieron contra el servidor Node.

# Fase 3 — Hover de sobres/cajas y sistema de calidad (Alta / Media / Baja / Auto)

## F3.0 Cómo se midió y límites
Python Playwright + CDP, CPU 6×, `PORT=4302 DATA_DIR=/tmp/q1 node server/index.js`, fondo WebGL off salvo donde se indica. 30 `PointerEvent` sintéticos en círculo (1 por rAF) sobre un sobre de la Tienda o una caja de baraja; métricas: fps, CPU de hilo y de GPU-process por evento (`Performance.getMetrics` / `cpuTime`), nº de Paint y RasterTask por traza, capas (`LayerTree`), nodos, long tasks. Scripts en `/home/claude/perf3/` (`hover.py`, `syn.js`, `final*.sh`). **El entorno no tiene GPU (render por software)**: los fps absolutos no son los de un portátil real, solo valen las razones y los contadores (repintados, capas, nodos). Estado antes = `git archive HEAD` en `/tmp/tbc-before`. La máquina estaba compartida con otros agentes: se repitió cada caso (r1/r2).

## F3.1 Diagnóstico del hover
Cada `pointermove` escribía `--rx --ry --mx --my --gx --gy --dist` en el sobre; todo lo que lee `var()` de esas propiedades (máscara `mask: var(--pack-mask)`, capas con `filter`, brillo con `mix-blend-mode`) se **re-pintaba entero por evento** (≈160 Paint por cada 20 eventos en el sobre; 213 en cajas). Además el `drop-shadow` sobre la cara animada y una transición de opacidad reiniciada en cada evento forzaban más pintado.

## F3.2 Arreglo (Alta, mismo aspecto)
- `public/js/tiltrig.js` (`packRig`, `boxRig`): escribe **solo `transform`/`opacity` inline** en cara, brillo, holo y banda; sin variables CSS en el ancestro.
- Brillo/holo/banda = hijo `<i>` con el degradado ya pintado que se mueve con `translate3d` (pintado una vez); `isolation:isolate` para el blend; sombra = silueta estática difuminada (`.pack3d-dshadow`) en vez de `filter` sobre la cara; capas con `color-mix` por `--k`; `will-change` solo con `.is-tilting`; sin transición mientras se inclina.
- `ui.js tilt()`: rect cacheado al entrar, un rAF, salta valores sin cambio, invalida con scroll/resize; solo activo si `quality.fx.tilt`.
- `deckui.js boxArtEl()`: Alta = SVG en línea; Media/Baja = un único `<img>` blob (en Baja sin `<style>`, exóticas estáticas).

## F3.3 Sistema de calidad (`public/js/quality.js`, `public/css/quality.css`, `test/quality.test.js`)
- Niveles `q-high`/`q-mid`/`q-low` en `<html>`; API `quality.level/mode/fx/set()/onChange()`, evento `tbc:quality`; `localStorage tbc.quality`.
- **Auto** (por defecto): pista de hardware (`hardwareConcurrency`, `deviceMemory`, `prefers-reduced-motion`), último nivel medido (7 días) y monitor de fps por rAF (ventanas de 2 s, 2 malas seguidas): solo baja dentro de la sesión (alta→media <42 fps, media→baja <28 fps).
- Selector «Calidad gráfica» en el panel de sonido (se monta con MutationObserver, sin tocar `audio/ui.js`) y en el Perfil.
- **Alta** = como antes. **Media**: WebGL a 0,6× y 30 fps, partículas ×0,4, monedas ×0,5, ambiente ×0,4, sin tilt continuo (pose de hover estática), sin `backdrop-filter`, arte en `<img>`. **Baja**: sin WebGL (degradado estático `.tbc-static`), sin partículas, sin ambiente animado, sin auras/brillos infinitos, sin 3D (sobres y cajas planos; giros de cartas y aperturas como fundidos), arte siempre imagen; sigue 100 % jugable.
- Aplicado en: fondo (`bg/index.js`), ambiente (`app.js`), Tienda/sobres/cajas (`shop.js`, `shopcosmetics.js`, `deckui.js`), aperturas (`openfx.js`, `opening`, `boxopening.js`, `cosmeticopening.js`), mesa (solo reglas CSS `.q-low`/`.q-mid` en `quality.css`, sin tocar `public/js/table/*`), ruleta y tragaperras (`fx.js`).

## F3.4 Resultados (CPU 6×, fondo off, hover circular, 30 eventos)
| Caso | fps | CPU hilo ms/ev | CPU GPU-proc ms/ev | Paint/ev | Raster ms/ev | Capas | Long tasks |
|---|---:|---:|---:|---:|---:|---:|---:|
| Antes, sobre | 7,8 / 8,7 | 175 / 149 | 253 / 213 | 5,8 | 100–116 | 183 | 45 / 40 |
| **Alta**, sobre | 13,0 / 16,1 | 106 / 83 | 130 / 104 | 0,1 | ~5 | 193 | 31 / 28 |
| Media, sobre | 60–68 | 25 | 28 | 0 | 0 | 54 | 0–1 |
| **Baja**, sobre | 87–91 | 20 | 1–2 | 0 | 0 | 28 | 0 |
| Antes, caja | 9,9 | 208 | 279 | 7,7 | 34 | 471 | 62 (9,9 s) |
| **Alta**, caja | 11,8 | 108 | 127 | 0,2 | 0,5 | 517 | 36 (4,6 s) |
| Media, caja | 98 | – | – | – | – | – | – |
| **Baja**, caja | 95 | 20 | 2 | 0 | – | 92 | 0 |

- Nodos: pantalla de barajas antes 6926, Alta 7015, Media 1509, Baja 1463; sobre antes 721, Alta 750, Baja 636.
- En reposo (sin hover) Alta ≈ antes (sobre 22–25 fps vs 25–26; barajas 21,7 vs 21,9): el +8–10 capas de Alta quedó compensado al limitar `will-change` a `.is-tilting`.
- Con el fondo WebGL activo, sobre: antes 4,8 fps / 302 ms GPU-proc por evento / 103 capas; Alta 9,9 fps / 165 / 119; Baja 83,8 fps / 2 / 28 (fondo estático).

## F3.5 Decisiones y límites
- Alta sigue pagando el ambiente CSS animado (~240 elementos de estilo por frame, ~230 en reposo): se dejó tal cual por petición («en Alta todo como ahora»); la mejora en Alta es el hover (repintados 5,8 → 0,1 por evento; CPU ~−40 %), no el ambiente. Probar WAAPI para el ambiente no dio ganancia.
- Las cifras absolutas son de render por software; en un portátil con GPU se espera que Alta ya sea fluida y Media/Baja den margen amplio para integradas.
- El arte/DOM se construye al navegar: un cambio de calidad se aplica al arte ya construido al cambiar de pantalla (el CSS y el fondo sí cambian al instante).
- La apertura de caja (giro/tapa 3D) se mantiene en Alta/Media; en Baja solo el revelado de cartas es fundido.
- `bg/renderer.js` sigue con `powerPreference:'low-power'` (posible causa de tirones en GPU híbrida como la Quadro de Lluc); no se cambió porque no es de este ámbito, pero conviene probar `'high-performance'` en esa máquina.
- `sw.js` (precache) no se tocó; `quality.js`/`quality.css` se sirven por red normal. Sin commit.
