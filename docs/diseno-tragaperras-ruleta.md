# Diseño de «El Oráculo» (tragaperras) y «La Rueda del Destino» (ruleta)

Documento de diseño para los agentes **F** (tragaperras) y **G** (ruleta). Moneda ficticia (Óbolos): nunca dinero real, compras ni microtransacciones.
Todas las cifras de probabilidad y RTP de este documento están **calculadas** con `docs/rtp-check.mjs` (enumeración exacta de las 33 554 432 posiciones de rodillo + simulación Monte Carlo + ruleta). F debe copiar de ahí `STRIPS`, `PAY`, `LINES`, `BONUS_CARDS`, `JACKPOT` a `shared/slots.js` sin cambiar un solo valor (si cambia algo, se vuelve a ejecutar el script y se actualizan las tablas).

Reproducir: `node docs/rtp-check.mjs --exact --spins=3000000` (≈ 15 s).

---

## 0. Resumen en 12 líneas

| | Tragaperras «El Oráculo» | Ruleta «La Rueda del Destino» |
|---|---|---|
| Estructura | 5 rodillos × 3 filas, 10 líneas (se juegan 1–10), comodín, dispersor, bonus, bote | Europea, 37 casillas (un solo 0), 13 tipos de apuesta |
| RTP | **96,02 %** (líneas 66,75 + Tirada del Destino 26,57 + bote 2,70) | **97,297 %** en TODAS las apuestas (36/37) |
| Multijugador | Individual; el **bote** y los avisos son compartidos entre amigos | Salas de hasta 8, temporizador compartido, chat, celebraciones |
| Resultado | Servidor (Node `randomInt`; Supabase `_tbc_rand()`) | Servidor/BD (mismo RNG); pagos validados en servidor |
| Retención sana | Misiones por variedad y amigos, colecciones, eventos, regalos, avisos de descanso, límites propios | Idem |

Si Lluc solo recuerda cuatro cosas: (1) el resultado nunca lo decide el cliente, (2) las probabilidades y el RTP se enseñan en la propia máquina, (3) nada recompensa «más tiempo seguido», solo variedad y compañía, (4) los «casi premio» no existen ni se resaltan.

---

## 1. Investigación y qué hemos decidido de ella

Fuentes consultadas (WebSearch/WebFetch, diciembre de 2026):
- Ficha de App Store de la familia **Pokerist/Slottist** (KamaGames): https://apps.apple.com/app/id1449261139 — tragaperras temáticas con *free spins*, comodines de varios tipos, minijuegos de bonus, tragaperras enlazadas a **jackpot** con sorteo y clasificación, torneos de slots, **misiones diarias**, **pase de casino de temporada**, **álbumes de cartas** con recompensas por nivel, chat, perfiles con logros, clasificaciones, modo invitado.
- Ficha de **Roulettist** (KamaGames): https://apps.apple.com/ie/app/casino-roulette-roulettist/id972048572 — ruleta europea/americana/francesa, mesas multijugador en tiempo real, **invitar amigos a tu mesa**, apuestas básicas (rojo/negro, par/impar) y francesas (**Voisins, Orphelins**), modo práctica, chat, **regalos de fichas entre amigos**, ligas, álbumes y pase de temporada.
- GameAnalytics, «Meta features of social casino games»: https://gameanalytics.com/blog/meta-features-social-casino-games/ — niveles de lealtad (7 niveles Bronce→Diamante Negro), ligas y divisiones, clubes, **playoffs semanales**, mini-juegos que se desbloquean por nivel, retención típica D1≈40 %, D7≈20 %, D28≈15 %, y el **«Watch tables»** (ver jugar a un amigo) y regalos/emojis de Pokerist.
- Wikipedia «Slot machine» (RTP, frecuencia de acierto, volatilidad, líneas, *ways*, comodín, dispersor, bote progresivo, *losses disguised as wins*): https://en.wikipedia.org/wiki/Slot_machine
- Wikipedia «Roulette» (orden de la rueda europea, pagos, 2,70 % de ventaja): https://en.wikipedia.org/wiki/Roulette
- Literatura sobre el **efecto «casi premio»** (near-miss) en tragaperras, que lo muestra como un recurso que alarga el juego: https://pmc.ncbi.nlm.nih.gov/articles/PMC7214505/ y https://pubmed.ncbi.nlm.nih.gov/31522339/

Limitación honesta: las fichas de tienda enumeran funciones, no matemáticas; los PAR sheets de los juegos comerciales son secretos. Las cifras de este documento son propias (diseñadas y verificadas aquí), no copiadas de nadie. Tampoco hay arte ni nombres de máquinas ajenas.

### Qué adoptamos
| Hallazgo | Decisión |
|---|---|
| Tragaperras de vídeo 5×3 con líneas, comodín, dispersor que dispara bonus | Sí (§4) |
| Bote progresivo enlazado | Sí, **social entre amigos** y con RTP transparente (§4.6) |
| Álbumes / colecciones | Sí: «Bestiario del Oráculo» (§7.4), sin azar de pago |
| Misiones diarias y semanales, pase de temporada | Misiones sí; pase **no** (sería presión por no perder la temporada). En su lugar, **eventos temáticos** sin caducidad agresiva (§7.5) |
| Ligas / playoffs semanales | «Copa de amigos» semanal solo entre amigos y por **múltiplo de apuesta** (§7.6) |
| Regalos de fichas entre amigos | Sí, con topes y solo amigos (§7.7) |
| Ruleta con apuestas de serie (Voisins, Orphelins, Tiers) | Sí, como **atajos** que se descomponen en apuestas estándar (§5.4) |
| Ver a un amigo jugar | Sí: «Asomarse a la mesa» en ruleta (público), y celebraciones visibles (§5.8) |

### Qué rechazamos (patrones oscuros)
- **«Casi premio» trucado**: la literatura muestra que casi-ganar prolonga el juego. Nuestras bandas se detienen con una **posición uniforme** (§4.1); no hay pesos distintos para «quedarse cerca». Además la interfaz **no resalta** los casi-aciertos (nada de «¡tan cerca!», ralentizar el último rodillo, latidos del dispersor…).
- **Pérdidas disfrazadas de premio** (LDW): un pago menor que la apuesta se muestra en gris y **sin sonido ni fanfarria** (§4.8). Las celebraciones empiezan a ≥ 1× la apuesta total.
- Mensajes de «recupera lo perdido», cuentas atrás de presión, ofertas «solo hoy», rachas que se pierden si faltas un día.
- Manipular probabilidades según el jugador (saldo, racha, nivel, hora). **El RNG no recibe ningún dato del jugador.** Nivel y misiones nunca tocan RTP.
- Autojuego sin freno: no hay *autoplay* (ver §8).

---

## 2. Principios éticos (lista comprobable para F, G y los tests)

1. **RTP transparente**: cada máquina/mesa muestra RTP exacto, 1-en-X de cada fila de pago, frecuencia del bonus y regla del bote. Se sirve desde la misma constante que usa el servidor.
2. **Aleatoriedad uniforme**: cada rodillo se detiene en una posición uniforme de su anillo de 32; la ruleta, uniforme entre 0–36. Sin ajuste por jugador.
3. **Sin «casi premio»**: sin pesos engañosos, sin resaltado, sin ralentización especial; los tiempos de parada de los rodillos son fijos.
4. **Sin LDW festivos**: solo se celebra ≥ 1× la apuesta total.
5. **Recompensas por variedad y compañía**, con topes diarios; nunca por minutos jugados ni por apostar más.
6. **Descanso**: recordatorio suave a los 45 min y luego cada 30 (con resumen neutro de la sesión); límite diario voluntario de apuesta (§8).
7. **Sin presión**: nada caduca en horas; los eventos duran semanas; perder un día no cuesta nada.
8. **Un solo origen del azar** (servidor), reproducible en test con RNG inyectable.
9. **Todo en Óbolos ficticios.** Ningún texto sugiere dinero real, premios canjeables ni «rentabilidad».

---

## 3. Economía en Óbolos

### 3.1 Referencias del juego actual (de `shared/packs.js`, `server/shop.js`, `shared/decks.js`, `shared/cosmetics.js`, `CONTRACT.md`)
- Saldo inicial **1000**; diario **250** (una vez por día natural).
- Sobres de arcanos: Luna 150 · Estrella 400 · Sol 900 · Mundo 2000. Sobre del Espejo (cosméticos) 600.
- Barajas: 300–3000. Mesas de cartas: stakes `low/mid/high` con base 10/50/250 y buy-in = 100× base.

### 3.2 Presupuesto de la tragaperras
- **Apuesta**: `perLine ∈ {1,2,5,10,20,50}` × `lines ∈ {1..10}` → apuesta total 1–500 Óbolos por tirada. Apuesta por defecto **10** (1 por línea × 10 líneas).
- **Coste esperado** = apuesta × (1 − 0,9602) = **3,98 %** de lo apostado. A apuesta 10: 0,40 Óbolos por tirada. A un ritmo cómodo de ~5 s por tirada (720/h) son ≈ 286 Óbolos/h esperados de pérdida, es decir, **el diario más las misiones sostienen una hora diaria a apuesta mínima**; con la apuesta máxima (500) se pierden de media 20 por tirada, así que los topes y los avisos de §8 importan.
- **El sumidero** (≈ 4 % de lo apostado en slots, 2,7 % en ruleta) retira Óbolos que alimentan las compras cosméticas, que son aspiracionales (barajas 300–3000, sobres). Las fuentes son: diario 250 + misiones (§7.2) + semanales + eventos. El bote **no crea Óbolos** salvo la semilla (1000 por cada bote pagado, equivalente a 0,2 % de lo apostado, ya contado en el RTP).
- **Recompensas de misiones**: diarias ≤ ~200 Óbolos/día sumando las tres; semanales ≤ ~600/semana (≈ 85/día). Total de fuentes sin jugar mucho: ≈ 250 + 200 + 85 ≈ **535/día**, comparable al coste esperado de una hora a apuesta 10 (286) más compras ocasionales. No hay inflación peligrosa porque los premios de máquina son una devolución del ~96 % de lo apostado, no un grifo.
- **Regalos entre amigos**: transferencia (no crea Óbolos), con topes (§7.7).

### 3.3 Presupuesto de la ruleta
- Mesas con las mismas `stakes` y buy-in que las de cartas (base 10/50/250; buy-in = min(100×base, saldo), mínimo 20×base; se devuelven al salir). Fichas = `base × {1, 5, 10, 25}`.
- Ventaja de la casa **2,703 %** en todas las apuestas (RTP 97,297 %): es la ruleta europea estándar y queda ligeramente por encima de la banda 95–97 %; **se mantiene a propósito** porque inventar otra tabla de pagos sería menos honesto que la ruleta real. Si Lluc prefiere ≤ 97 %, la palanca sería pagar el pleno 34:1 (RTP 94,6 %), pero no se recomienda.

---

## 4. Tragaperras «El Oráculo»

### 4.1 Estructura matemática
- **5 rodillos × 3 filas.** Cada rodillo es un anillo de **32 posiciones**; la parada es un entero uniforme `0..31` y se ven las posiciones `i, i+1, i+2` (mod 32). Los 5 rodillos son independientes.
  - Consecuencia útil: cada fila tiene la misma distribución, así que **el RTP por línea es idéntico en las 10 líneas** y **no depende de cuántas líneas se jueguen**.
- **10 líneas fijas** (se activan las `n` primeras, `n ∈ 1..10`; fila 0 = arriba):

| Línea | Rodillo 1–5 | Línea | Rodillo 1–5 |
|---|---|---|---|
| 1 | 1 1 1 1 1 | 6 | 0 0 1 2 2 |
| 2 | 0 0 0 0 0 | 7 | 2 2 1 0 0 |
| 3 | 2 2 2 2 2 | 8 | 1 0 0 0 1 |
| 4 | 0 1 2 1 0 | 9 | 1 2 2 2 1 |
| 5 | 2 1 0 1 2 | 10 | 0 1 1 1 2 |

- **Pago**: de **izquierda a derecha**, símbolos iguales consecutivos desde el rodillo 1. La línea paga `mult × apuestaPorLínea`. Las líneas se suman. Pagos de línea y bonus son independientes; el bonus se paga sobre la **apuesta total**.
- **Comodín «El Loco» (F)**: solo en los rodillos 2, 3 y 4; sustituye a cualquier símbolo de pago menos al dispersor. No puede abrir una línea (el rodillo 1 no lo tiene).
- **Dispersor «La Rueda» (R)**: 1 por rodillo, en cualquier posición visible. **3, 4 o 5 Ruedas en cualquier parte de la pantalla** disparan la **Tirada del Destino** (§4.5). No bloquea ni se sustituye.
- Símbolo especial **«El Mundo»**: **no aparece en los rodillos**. Solo existe en la ceremonia del bote (§4.6). Así nunca hay «dos Mundos y falta uno».

### 4.2 Símbolos (arte original SVG en `shared/art/slots/`, estilo grabado)
| Id | Nombre | Tipo | Arte sugerido |
|---|---|---|---|
| `sun` | El Sol | alto | Sol con rostro y rayos ondulados, tinta y oro |
| `star` | La Estrella | alto | Estrella de 8 puntas sobre agua, carmesí |
| `moon` | La Luna | medio | Luna creciente con rostro, dos torres al fondo |
| `skull` | La Calavera | medio | Calavera con corona de laurel |
| `candle` | La Vela | medio | Vela encendida goteando, llama animada con transform/opacity |
| `cups` | Copas | bajo | Cáliz grabado |
| `swords` | Espadas | bajo | Espada vertical |
| `coins` | Oros | bajo | Moneda con pentáculo |
| `fool` | El Loco | **comodín** | Caminante con perro, marco dorado |
| `wheel` | La Rueda | **dispersor** | Rueda de la Fortuna con sus cuatro figuras |
| `world` | El Mundo | bote | Corona de laurel con cuatro criaturas (solo en la ceremonia) |

### 4.3 Rodillos (copiar tal cual; `S T M K C U W O F R` = `sun star moon skull candle cups swords coins fool wheel`)
```
R1  OMUOCWCOKOWTCTWMRKWOUOSKMWUWUCOU
R2  KOCOWUMUFOWRWOUSWTMCOTOKOWKFMUCF
R3  UKTMWKOMUKCFWOUROCUWSFOWOFOTCWMO
R4  CMUFOKOUMCRWKUTOKOFWMOCTWOWSOUWF
R5  WCWOUCUKWOKCMWOSMUWOUKWCTOMOTORU
```
Cuenta por rodillo (R1/R5 = sin comodín): S1 T2 M3 K3 C4 U5 W6 O7 R1 · (R2–R4) S1 T2 M3 K3 C3 U4 W5 O7 F3 R1. Disposición sin vecinos iguales y con las Ruedas/Locos a ≥ 3 posiciones.

### 4.4 Tabla de pagos, probabilidades exactas y RTP (por línea)
Probabilidad de la combinación **exacta de N símbolos consecutivos desde el rodillo 1 en una línea concreta** (sobre 32⁵ = 33 554 432; el numerador es el recuento exacto). «RTP» = contribución sobre la apuesta de esa línea.

| Símbolo | N | Paga (× línea) | Recuento | Prob. | 1 de cada | RTP aporta |
|---|---|---|---|---|---|---|
| El Sol | 2 | 2 | 114 688 | 0,342 % | 292,6 | 0,684 % |
| El Sol | 3 | 50 | 14 336 | 0,0427 % | 2 340,6 | 2,136 % |
| El Sol | 4 | 200 | 1 984 | 0,00591 % | 16 912,5 | 1,183 % |
| El Sol | 5 | **1000** | 64 | 0,000191 % | 524 288 | 0,191 % |
| La Estrella | 2 | 1 | 276 480 | 0,824 % | 121,4 | 0,824 % |
| La Estrella | 3 | 30 | 43 200 | 0,129 % | 776,7 | 3,862 % |
| La Estrella | 4 | 100 | 7 500 | 0,0224 % | 4 473,9 | 2,235 % |
| La Estrella | 5 | 400 | 500 | 0,00149 % | 67 108,9 | 0,596 % |
| La Luna | 3 | 20 | 89 856 | 0,268 % | 373,4 | 5,356 % |
| La Luna | 4 | 60 | 18 792 | 0,0560 % | 1 785,6 | 3,360 % |
| La Luna | 5 | 250 | 1 944 | 0,00579 % | 17 260,5 | 1,448 % |
| La Calavera | 3 | 12 | 89 856 | 0,268 % | 373,4 | 3,214 % |
| La Calavera | 4 | 40 | 18 792 | 0,0560 % | 1 785,6 | 2,240 % |
| La Calavera | 5 | 150 | 1 944 | 0,00579 % | 17 260,5 | 0,869 % |
| La Vela | 3 | 8 | 119 808 | 0,357 % | 280,1 | 2,856 % |
| La Vela | 4 | 25 | 24 192 | 0,0721 % | 1 387,0 | 1,802 % |
| La Vela | 5 | 100 | 3 456 | 0,0103 % | 9 709,0 | 1,030 % |
| Copas | 3 | 6 | 196 000 | 0,584 % | 171,2 | 3,505 % |
| Copas | 4 | 15 | 46 305 | 0,138 % | 724,6 | 2,070 % |
| Copas | 5 | 60 | 8 575 | 0,0256 % | 3 913,1 | 1,533 % |
| Espadas | 3 | 4 | 294 912 | 0,879 % | 113,8 | 3,516 % |
| Espadas | 4 | 10 | 79 872 | 0,238 % | 420,1 | 2,380 % |
| Espadas | 5 | 40 | 18 432 | 0,0549 % | 1 820,4 | 2,197 % |
| Oros | 2 | 1 | 1 576 960 | 4,70 % | 21,3 | 4,700 % |
| Oros | 3 | 3 | 492 800 | 1,47 % | 68,1 | 4,406 % |
| Oros | 4 | 8 | 175 000 | 0,522 % | 191,7 | 4,172 % |
| Oros | 5 | 30 | 49 000 | 0,146 % | 684,8 | 4,381 % |
| **Suma líneas** | | | | | | **66,747 %** |

Combinaciones con comodín incluidas (por eso 2 de un símbolo con Loco cuenta). Los `2` de Sol/Estrella/Oros pagan 2×/1×/1× (los de 1× devuelven la apuesta de esa línea: no son beneficio).

### 4.5 Bonus «Tirada del Destino»
- **Disparo**: ≥ 3 Ruedas visibles. Probabilidad exacta por tirada: 3 Ruedas **0,6767 %**, 4 Ruedas **0,0350 %**, 5 Ruedas **0,000724 %** → **1 bonus cada 140,4 tiradas**.
- **Desarrollo**: aparece una mesa con **9 cartas boca abajo** (arcanos reales de `shared/art/arcana.js`). El jugador **elige 3** (con 4 Ruedas, 4; con 5 Ruedas, 5). Cada carta oculta un multiplicador **de la apuesta total**. Los 9 valores son **siempre los mismos** y se barajan al abrir el bonus: **`[2, 2, 4, 4, 6, 8, 12, 22, 50]`** (suma 110, media 12,22).
  - Media del bonus: 3 picks = 36,67× · 4 picks = 48,89× · 5 picks = 61,11× la apuesta total (mín/máx de 3 picks: 8× / 84×).
  - **Elegir no cambia la esperanza** (el reparto ya está barajado en servidor). Se dice en la ayuda: *«Elegir es solo ritual: el reparto ya estaba hecho»*.
  - Al terminar, las cartas sin elegir se voltean **en gris** para demostrar el reparto original (opción «Mostrar el reparto» activada por defecto y desactivable).
- Asociación de arte (fija por valor): 2→`hermit`, 2→`hanged_man`, 4→`temperance`, 4→`justice`, 6→`lovers`, 8→`chariot`, 12→`empress`, 22→`emperor`, 50→`magician`.
- **RTP del bonus: 26,569 %** (= 0,2658 × apuesta total por tirada de media).
- Ambientación: tras elegir la primera carta suena «Tarot» (§4.9); el fondo cambia a mesa de terciopelo con velas; la carta de 50 revela una **«Gran Lectura»** (celebración épica, §4.8).

### 4.6 Bote social «El Bote de los Amigos»
- **Un solo bote global** (`pool_id = 'global'`; el servidor es de un grupo de amigos). En el modelo de datos va ya con `pool_id` para poder tener un bote por círculo más adelante.
- **Aporte**: **2,5 %** de cada apuesta entra al bote (en milésimas de Óbolo para no perder fracciones).
- **Disparo**: en cada tirada hay un sorteo **independiente de los rodillos** con probabilidad `min(1, apuestaTotal / 500 000)` (es decir, **1 por cada 500 000 Óbolos apostados**; apuesta 50 → 1 entre 10 000). Así **apostar más aumenta la oportunidad proporcionalmente** y la esperanza por Óbolo es igual para todos.
- **Pago**: el bote entero (incluido el aporte de esa misma tirada), redondeado hacia abajo. Después **vuelve a la semilla de 1000** (la pone la casa).
- **RTP del bote: 2,700 %** = 2,5 % aportado (todo lo aportado acaba pagándose) + 0,2 % de semilla (1000 / 500 000). Tamaño medio del bote al caer ≈ 13 500 Óbolos; con 5 amigos jugando unas 25 000 Óbolos de apuesta al día suele caer cada ~3 semanas.
- **Ceremonia**: tras detenerse los rodillos y pagar las líneas, los 5 rodillos se sustituyen por **5 «El Mundo»** alineados (la animación del cliente; los rodillos de verdad ya se resolvieron) y el contador del bote rueda hasta la cifra ganada. Duración ≈ 8 s, se puede saltar con un toque.
- **Visible siempre**: contador del bote (el valor real que da el servidor; **no hay contadores falsos que suban solos**; el cliente puede interpolar suavemente entre dos lecturas reales cada 10 s), 5 velas en el mueble que se encienden según el tramo (1k, 3k, 6k, 10k, 15k) y «Último ganador: nombre · cantidad · hace X».
- **Avisos a los amigos**: cuando alguien gana el bote, todos los conectados reciben un aviso («¡Mei ha ganado El Bote de los Amigos: 14 250 Óbolos!») por WS (`{t:'jackpot'}`) o por el canal Realtime `lobby`. En fase 2: «Brindis», el ganador puede **invitar una ronda** (hasta el 5 % del premio repartido entre amigos conectados, dentro de los topes de §7.7).

### 4.7 RTP total y perfil de la máquina
| Componente | Valor |
|---|---|
| Líneas (10 líneas, sobre apuesta total) | 66,747 % |
| Tirada del Destino | 26,569 % |
| Bote (aporte 2,5 % + semilla 0,2 %) | 2,700 % |
| **RTP TOTAL** | **96,016 %** (ventaja de la casa 3,98 %) |

- **Frecuencia de acierto** (exacta, 10 líneas): algún pago de línea **60,07 %** de las tiradas, pero solo **18,26 %** pagan **≥ la apuesta total**; el resto (≈ 41,8 %) son devoluciones parciales (sobre todo Oros y 1× de Estrella/Oros). Con 1 línea, algún pago en **11,22 %** de las tiradas.
- **Volatilidad**: media-alta. Desviación típica por tirada (10 líneas): 1,69× la apuesta total solo de líneas y ≈ 5,5× contando bonus y bote (Monte Carlo 3 M: RTP 96,23 %, dentro del ruido esperado).
- **Premios máximos**: línea 5 Soles = 1000× la apuesta por línea (=100× la total a 10 líneas); bonus hasta 98× (5 picks); más el bote.
- **Tiradas orientativas**: 1 bonus por 140; 5 de un mismo símbolo medio (Luna) por línea ≈ 1 en 17 000; bote ≈ 1 entre 500 000 Óbolos apostados.
- Resultado de comprobar con `docs/rtp-check.mjs`: líneas 66,747 % · bonus 26,569 % · bote 2,700 % · total 96,016 %. Con 3 M de tiradas simuladas, 96,23 % (apuesta 50) y 95,96–96,8 % a 1 línea (más ruido, desviación típica alta); a 200 000 tiradas el ruido es de ±1 punto, por eso el test rápido usa ≥ 1 M.

**Test de F obligatorio** (`test/slots.test.js`): (a) enumeración exacta (≈ 5 s) comprueba `lineRtp = 0,66747…` y `P(Ruedas ≥3) = 0,0070…` con 6 decimales; (b) Monte Carlo ≥ 1 M de la **función pura** `rollSpin(rint)` (PRNG con semilla fija para que el test sea determinista) con RTP total en [94,3; 97,7] % a apuesta 5×10 (la desviación típica por tirada es ≈ 5,5×, así que con 1 M el error típico es ±0,55 puntos y la tolerancia es ≈ 3σ; la prueba **de verdad** es la enumeración exacta de (a)); (c) golden vectors:
- `stops [0,0,0,0,0]` → rejilla `OMU KOC UKT CMU WCW`, líneas 4 y 10 pagan Oros×2 (1×) → `lineMult 2`, 0 Ruedas.
- `stops [21,14,19,26,14]` → 5 Soles en la línea 1 → `lineMult 1000`.
- `stops [15,10,14,9,29]` → 5 Ruedas, `lineMult 0` → bonus de 5 picks.
- `stops [15,10,14,0,0]` → 3 Ruedas → bonus de 3 picks.
- `stops [0,0,14,9,29]` → 3 Ruedas y línea 4 Oros×3 (3×) + línea 10 Oros×2 (1×) → `lineMult 4`.

### 4.8 Ritmo, «juice» y celebraciones (todo con transform/opacity, canvas único para monedas)
- **Palanca**: arrastrable (ratón/táctil). Al soltar se lanza. Un clic en el botón «Girar» hace lo mismo. Tecla Espacio. Mínimo 1,2 s entre tiradas (animación + servidor).
- **Parada de rodillos** escalonada con tiempos **fijos** (0,9 / 1,2 / 1,5 / 1,8 / 2,1 s tras el giro). Sin ralentizar ninguno por «tensión» ni resaltar casi-aciertos. Rodillos cilíndricos con curvatura y desenfoque de movimiento simulado (cadena de símbolos alargada con opacidad degradada).
- **Cartel de resultado** inmediato y sobrio. **Escala de celebración por múltiplo de la apuesta total**:

| Premio | Celebración |
|---|---|
| < 1× | Solo texto gris «Recuperas 12 de 50». **Sin sonido, sin monedas.** |
| 1× – 5× | «Gong» corto, 6–10 monedas |
| 5× – 20× | Campanas, cascada breve, líneas ganadoras parpadeando |
| 20× – 100× | «Gran Lectura»: cascada completa (≈ 3 s), velas del mueble parpadean, el Oráculo «habla» una frase |
| ≥ 100× o bonus 50× | **Épica**: pantalla dorada, banner con el nombre del jugador, anuncio a los amigos |
| Bote | Ceremonia de 8 s (§4.6) + aviso a todos |

  Todas las celebraciones son **saltables** (toque) y el contador sube con un «conteo rápido». Los avisos a los amigos aparecen solo desde la **escala 20×** y se pueden silenciar en ajustes.
- **Frases del Oráculo** (neutrales, sin «casi»): «Las cartas hablan», «Un presagio cumplido», «El destino no tiene prisa». Prohibidas: «¡Casi!», «¡Tan cerca!», «¡Un giro más!», «Recupera…».
- **Sonido** (en `public/js/audio/sfx.js`, síntesis): `slotLever`, `slotReelSpin` (bucle), `slotReelStop`×5 (tonos escalonados), `slotWinSmall`, `slotWinBell`, `slotBig`, `slotEpic`, `slotWheelHit` (cuando cae una Rueda: un tañido discreto, igual de fuerte con 1 que con 2), `slotCardFlip`, `slotCardReveal`, `slotJackpot`, `slotCoin` (aleatorio con ligero detune). Música: `music.setScene('slots')`, arreglo lento, órgano grave y campanas; en la Tirada del Destino sube a un arreglo con arpa y se vuelve a la escena al terminar. Stinger de entrada/salida como indica `PENDIENTE.md` punto 4.
- **Mueble 2.5D**: perspectiva en CSS 3D con `transform`, luces con `opacity`, velas con sprites animados; **sin `filter`/`backdrop-filter` animados**; símbolos como `<img>` desde SVG cacheado (`shared/art/cache.js`).

### 4.9 Máquinas desbloqueables (hoja de ruta; solo **El Oráculo** es obligatoria en la primera entrega)
La API ya lleva `machine` para poder añadirlas sin tocar contratos. **Todas deben cumplir RTP total 95,5–96,5 %** y publicar su tabla con el mismo script (cambiando `STRIPS`/`PAY`). Perfiles propuestos:
| Id | Nombre | Se desbloquea | Idea |
|---|---|---|---|
| `oraculo` | El Oráculo | nivel 1 | La del documento |
| `cripta` | La Cripta | nivel 5 | Alta volatilidad: sin pago de 2, bonus «Las Tumbas» (12 losas, eliges 4), calaveras y velas |
| `observatorio` | El Observatorio | nivel 10 | 243 *ways* (sin líneas), constelaciones, bonus «Lluvia de estrellas» con multiplicadores crecientes |
| `espejo` | El Espejo | nivel 15 o logro «Cuatro Modos» | Comodines que se **reflejan** (dos rodillos con comodín espejado), baja volatilidad |

Desbloquear no mejora el RTP: añade **variedad** (alineado con §1). Los logros ligados a máquinas se listan en §7.3.

---

## 5. Ruleta europea «La Rueda del Destino»

### 5.1 Reglas
- Rueda de 37 casillas: **0** (verde) y 1–36. Orden físico en sentido horario:
`0-32-15-19-4-21-2-25-17-34-6-27-13-36-11-30-8-23-10-5-24-16-33-1-20-14-31-9-22-18-29-7-28-12-35-3-26`.
- Rojos: `1 3 5 7 9 12 14 16 18 19 21 23 25 27 30 32 34 36`. El resto (1–36) son negros.
- Una ronda = una bola. Número ganador **uniforme** en 0–36. Con el 0 pierden todas las apuestas excepto el pleno al 0 (y las combinaciones que lo incluyan). **Sin «la partage» ni «en prison»** (ver «Decisiones abiertas»).
- Cada jugador apuesta con las **fichas de su asiento** (como en las mesas de cartas); el pago devuelve apuesta + ganancia.

### 5.2 Apuestas y pagos (todas RTP 97,297 % = 36/37)
| Apuesta | Cubre | Prob. | Paga | RTP |
|---|---|---|---|---|
| Pleno (`straight`) | 1 número | 1/37 = 2,703 % | 35:1 | 97,297 % |
| Caballo (`split`) | 2 contiguos | 2/37 = 5,405 % | 17:1 | 97,297 % |
| Transversal (`street`) | 3 de una fila | 3/37 = 8,108 % | 11:1 | 97,297 % |
| Cuadro (`corner`) | 4 en cuadro | 4/37 = 10,811 % | 8:1 | 97,297 % |
| Seisena (`sixline`) | 6 (dos filas) | 6/37 = 16,216 % | 5:1 | 97,297 % |
| Docena (`dozen`, 1.ª/2.ª/3.ª) | 12 | 12/37 = 32,432 % | 2:1 | 97,297 % |
| Columna (`column`, 1/2/3) | 12 | 12/37 = 32,432 % | 2:1 | 97,297 % |
| Rojo / Negro | 18 | 18/37 = 48,649 % | 1:1 | 97,297 % |
| Par / Impar | 18 | 18/37 = 48,649 % | 1:1 | 97,297 % |
| Falta (`low`, 1–18) / Pasa (`high`, 19–36) | 18 | 18/37 = 48,649 % | 1:1 | 97,297 % |

Notas: el 0 pertenece a pleno, a caballos (0-1, 0-2, 0-3) y a las apuestas de serie; **no** hay apuesta «cuatro primeros» en la primera entrega. Los **tríos con 0** (`street [0,1,2]` y `street [0,2,3]`, 11:1) y los caballos con 0 (`split [0,1]`, `[0,2]`, `[0,3]`, 17:1) **sí** se admiten (también son 36/37) porque las apuestas de serie los necesitan.

### 5.3 Tapete místico
- Tapete de terciopelo oscuro con filigrana dorada. Casilla 0 arriba en curva. Rejilla 3×12 (filas 3-2-1 de arriba abajo, como el tapete real). Debajo: tres docenas «Primera/Segunda/Tercera» con símbolos sol/luna/estrella, y a la derecha las tres columnas «2 a 1».
- Fila de apuestas externas: **Falta (1–18)**, **Par**, **Rojo** (rombo carmesí), **Negro** (rombo ónix), **Impar**, **Pasa (19–36)**. Rojo/Negro no dependen solo del color: llevan **forma y texto** (accesibilidad).
- Zonas de apuesta de **inside** como en cualquier tapete: se pinta el pleno en el centro de la casilla, el caballo en el borde entre dos casillas, el transversal en el borde inferior de una fila, el cuadro en la esquina, la seisena en la esquina inferior entre dos filas. Zonas táctiles ≥ 44 px (aumentar hit-area invisible con `padding` en móvil; se admite zoom del tapete).
- **Fichas arrastrables**: bandeja de 4 fichas `base × {1,5,10,25}`; arrastrar suelta una ficha en la zona (clic = ficha seleccionada se añade). Clic derecho / mantener pulsado = quitar la última. Botones: **Deshacer**, **Borrar**, **Repetir** (apuestas de la ronda anterior), **Doblar**.
- Resaltado al pasar el ratón: iluminan los números cubiertos y se muestra el pago («Caballo 17:1 · 5,4 %»).

### 5.4 Apuestas de serie (atajos, mismos pagos)
Botones que **colocan varias fichas** estándar; no tienen pago propio:
- **Vecinos del cero** (Voisins du zéro, 17 números, 9 fichas): transversal 0-2-3 ×2, caballos 4-7, 12-15, 18-21, 19-22 y 32-35 ×1 cada uno, cuadro 25-26-28-29 ×2.
- **Huérfanos** (Orphelins): 5 fichas = pleno 1 + caballos 6-9, 14-17, 17-20, 31-34.
- **Tercio del cilindro** (Tiers): 6 caballos 5-8, 10-11, 13-16, 23-24, 27-30, 33-36.
- **Vecinos de N**: elige un número y toma 2 a cada lado (según el orden de la rueda, §5.1): 5 plenos.
Como en el tapete real el reparto de fichas es el estándar; G lo implementa en `shared/roulette.js` como `expandSeries(name, unit)` → `[{kind, nums, amount}]` y lo valida el servidor como apuestas normales.

### 5.5 Límites de mesa y fases
- `base` = 10 / 50 / 250 según `stakes` (`low/mid/high`). Mínimo por casilla: `base`. Máximo por casilla: **pleno/caballo/transversal/cuadro/seisena 10×base · externas 50×base**. Máximo total por ronda y jugador: **100×base** (= el buy-in) o las fichas del asiento.
- **Fases y temporizador compartido**:
  1. **Apuestas** 25 s (hay barra de tiempo; en cuanto todos pulsan «Listo», adelanta a 5 s: «los humanos listos adelantan el comienzo»).
  2. **No va más** 2 s: se cierran las apuestas, la bola se lanza.
  3. **Giro** ≈ 7 s (animación).
  4. **Pago** ≈ 5 s (se iluminan las apuestas ganadoras, las fichas perdedoras se retiran, monedas a los ganadores, el historial se actualiza).
  Total de ronda ≈ 39 s. Con 0 jugadores humanos activos la mesa no gira (se queda en «Esperando jugadores»). Un jugador sin apuestas sigue mirando; tras **3 rondas seguidas sin apostar** pasa a «Mirando» (libera su asiento tras otra gracia de 60 s; ya existe lógica de GRACE).
- **Rueda y bola 2.5D**: rueda en perspectiva (canvas único o `transform: rotate`), bola en pista exterior con decaimiento de velocidad angular, caída al llegar a una velocidad límite, rebotes en los **deflectores** (diamantes) y asentamiento en la casilla. **La animación se genera de forma determinista** a partir de `(roundId, número)` para que todos los clientes vean la **misma** trayectoria (semilla = `roundId`); la duración total es fija (7 s) con la última vuelta ajustada para caer en el número que dice el servidor. Sin sonido «casi» ni cámara lenta cuando la bola pasa cerca de un número apostado.
- **Historial** de los últimos **20** números (círculos de color) y estadística pública: «Rojo 9 · Negro 10 · Verde 1» de las últimas 37. Etiqueta **fija**: *«Cada giro es independiente; la rueda no tiene memoria.»* No hay «números calientes/fríos» destacados (falacia del jugador); si G quiere un panel de frecuencias, solo con ese aviso.
- **Chat** como en las mesas de cartas (reutiliza el del WS / host-room), y **reacciones rápidas** con iconos propios (copa, ojo, vela, calavera).

### 5.6 Salas
- Públicas y privadas con código, como las de cartas. `mode: 'roulette'`, jugadores 1–8, `stakes` low/mid/high. Sin bots (`bots` siempre `false`).
- **Offline («contra nadie»)**: solo tú, fichas de práctica (no tocan Óbolos), RNG local con `crypto.getRandomValues`, mismos tapete y animaciones. Cabecera «Práctica: no cuenta».

### 5.7 Datos y estadísticas
Por ronda: número, color, quién apostó, cuánto y qué ganó. Por jugador: giros, apostado total, devuelto total, mejor premio (múltiplo), plenos acertados, y se suma a `profiles.hands/wins/biggest_pot` y XP (§7.1).

### 5.8 Celebraciones visibles para la mesa
- **Pleno acertado**: el número ganador estalla en dorado en el tapete, se muestra un banner flotante «¡Pleno de {nombre}! +{cantidad}» a **toda la mesa** con el avatar del jugador, tañido de campana y confeti de monedas en canvas.
- **Ronda en que ≥ 2 jugadores aciertan**: «El destino sonríe a la mesa» (efecto suave).
- **Brindis**: botón de reacción para felicitar a quien gana; el ganador ve las reacciones que le llegan.
- Los premios **menores de 1×** el total apostado de la ronda **no** celebran.
- Sin contadores de rachas (no hay «¡racha de 3 rojos!»).

### 5.9 Servidor y RNG (ver §9.2)
Número en servidor (Node: `randomInt(0,37)` de `node:crypto`; Supabase: `floor(_tbc_rand()*37)`, que es uniforme exacto porque `2^48/37` no es entero pero el sesgo es < 1,3·10⁻¹³ y se acepta; si G prefiere exactitud puede usar rechazo con `_tbc_rand()`/`gen_random_uuid`). Pagos calculados siempre en servidor/BD, nunca en cliente.

---

## 6. Interfaz común de datos del documento (resumen de cifras para la UI)
La pantalla «Probabilidades» de cada modo debe mostrar, calculadas desde las constantes compartidas:
- Tragaperras: RTP total (96,0 %), RTP por componente, frecuencia «algún pago» (60,1 % a 10 líneas) y «pago ≥ apuesta» (18,3 %), 1-de-X de cada fila de §4.4, bonus 1 de 140, regla del bote («apuesta/500 000 por tirada»), reparto de la Tirada del Destino y fecha de la última auditoría (ver `docs/rtp-check.mjs`).
- Ruleta: tabla de §5.2 y «ventaja de la casa 2,70 % en todas las apuestas».

---

## 7. Progresión, misiones, logros, colecciones, eventos y juego social

### 7.1 Niveles y XP (reutiliza `profiles.xp` y `level`; fórmula actual `1 + floor(sqrt(xp/100))`)
| Nivel | XP acumulado |
|---|---|
| 5 | 1 600 |
| 10 | 8 100 |
| 15 | 19 600 |
| 20 | 36 100 |

XP **con tope diario** para no premiar el maratón:
- Tragaperras: **1 XP cada 5 tiradas**, hasta **40 XP/día**.
- Ruleta: **2 XP por ronda con apuesta**, hasta **40 XP/día**.
- Cartas: lo que ya hay (`room_sync`).
- **Primera partida de cada modo del día: +15 XP** (hasta 60 XP/día por probar los 4 modos).
- **Jugar con un amigo en la misma sala: +10 XP por ronda**, hasta 50/día.
- Misiones y logros: 20–100 XP.
Total diario típico ≈ 200 XP → nivel 5 en ~8 días, nivel 10 en ~40 días, nivel 15 en ~100 días. El nivel desbloquea **máquinas, cosméticos y títulos**; nunca RTP.

### 7.2 Misiones
Diarias: cada día el servidor ofrece **3** de este catálogo, elegidas determinista por `(user, día)` (no por su comportamiento), con **un cambio** gratis al día. Las **semanales**: 3 misiones. Las recompensas se reclaman manualmente (`claim_mission`).

**Diarias** (recompensa Óbolos + XP):
| Id | Misión | Óbolos | XP |
|---|---|---|---|
| `d_variedad` | Juega al menos una ronda en **3 modos distintos** (cartas, tragaperras, ruleta) | 80 | 30 |
| `d_amigo` | Juega una ronda en una sala con **un amigo** | 100 | 30 |
| `d_oraculo` | Haz **10** tiradas en cualquier máquina | 40 | 15 |
| `d_rueda` | Juega **5** rondas de ruleta | 40 | 15 |
| `d_cartas` | Completa **3** manos de blackjack o hold'em | 40 | 15 |
| `d_tapete` | En la ruleta, apuesta en **4 tipos de apuesta distintos** (en total hoy) | 60 | 20 |
| `d_regalo` | Regala **25** Óbolos o más a un amigo | 50 | 20 |
| `d_invita` | Un amigo se une a una sala que has creado | 100 | 30 |
| `d_nueva` | Prueba una máquina o modo que no jugaste ayer | 60 | 20 |
Tope realista (3 misiones al azar del catálogo): ≈ 130–220/día, media ≈ 190.

**Semanales**:
| Id | Misión | Óbolos | Extra |
|---|---|---|---|
| `w_tres_dias` | Juega en **3 días distintos** de la semana (no seguidos) | 150 | 60 XP |
| `w_amigos` | Juega rondas con **3 amigos distintos** | 200 | 80 XP |
| `w_todos` | Juega **los 4 modos** al menos una vez | 150 | 100 de polvo |
Total máximo 500–600/semana. Ninguna depende de ganar ni de apostar mucho.

Reglas anti-abuso: contador por `(user, misión, periodo)`; el progreso solo suma eventos reales de servidor (no mensajes del cliente).

### 7.3 Logros (se desbloquean una vez, con recompensa pequeña y título)
24 logros (algunos dependen de suerte y **no** dan Óbolos, solo título/arte):
| Grupo | Logros |
|---|---|
| Tragaperras | **Primera Tirada** (1 tirada) · **Tres Ruedas** (disparar el bonus) · **Gran Lectura** (premio ≥ 20× la apuesta) · **El Sol Sale** (5 Soles en una línea) · **El Mundo** (ganar el bote) · **Coleccionista de Presagios** (completar el Bestiario §7.4) · **Cuatro Modos** (jugar los 4 modos en un día) |
| Ruleta | **Primer Giro** · **Pleno** (acertar un pleno) · **Docena Fiel** (acertar docenas en 3 rondas distintas, no seguidas) · **Mesa Llena** (jugar con 4+ personas) · **Vecino del Cero** (usar la apuesta de serie) |
| Social | **Primer Regalo** · **Buen Anfitrión** (3 amigos distintos en tus salas) · **Copa de Amigos** (quedar 1.º en una Copa) · **Brindis** (felicitar 10 veces) |
| Progresión | Niveles 5, 10, 15, 20 · **Coleccionista** (30 arcanos) · **Mazo Completo** (una baraja exótica) |
Recompensa: títulos y marcos nuevos de logro (ver «Decisiones abiertas»: hoy los cosméticos `price:0` solo salen del Sobre del Espejo), más Óbolos 50–300 en los de hito.

### 7.4 Colecciones: «Bestiario del Oráculo» (sin azar de pago)
Una página con **un casillero por símbolo × tamaño de combinación** (p. ej. «Luna ×3», «Luna ×4», «Luna ×5») = 8 símbolos × (3 o 4 tamaños) = 26 casilleros + el bonus (3/4/5 picks) + el bote. Un casillero se **descubre** la primera vez que cobras esa combinación. Completar una fila (símbolo) → **polvo** (10–40) y un sello; completarlo todo → título «Cronista del Oráculo». Es colección pasiva: **no empuja a apostar más**, solo recuerda lo ya conseguido.

### 7.5 Eventos temáticos (semanas, no horas)
Definidos en `shared/events.js`: `{id, name, from, to, theme, missionSet, cosmetic}`. **Nunca cambian el RTP**: cambian el aspecto (mueble, símbolos reskineados, música) y añaden misiones y un cosmético.
- **Luna Llena** (cada luna llena): mueble de plata, símbolos en tinta azul, 3 misiones de variedad, título «Hijo de la Luna».
- **Noche de Difuntos** (1–2 de noviembre, ventana de 2 semanas): calaveras y cempasúchil, marco «Catrina».
- **Solsticio** (invierno/verano): amanecer dorado, 3 misiones con amigos.
- **Carnaval del Destino** (febrero): máscaras, fichas de colores en la ruleta.
- **Noche de Amigos**: viernes por la noche, **XP doble por jugar con amigos** (tope diario igual, por tanto sin presionar).
El calendario del año va en el archivo y se evalúa por fecha en el cliente y en servidor (para misiones); nada de cuentas atrás de «solo X horas».

### 7.6 Competiciones amistosas (solo entre amigos)
- **Copa de amigos semanal** (reinicio lunes 00:00 Europe/Madrid, como el diario): clasificación entre amigos por **mejor premio relativo** (múltiplo de la apuesta total) **con apuesta mínima de 10** para evitar la trampa de 1 Óbolo a 1 línea. No hay clasificación por total ganado, porque eso incentiva apostar fuerte.
- **Copa de Variedad**: quien más modos/máquinas distintos juegue (cuenta distintos, no minutos).
- Premios: título de la semana + 100 de polvo al 1.º, sello al resto de los que participan. Sin ligas con descenso (presión).
- Clasificación `friends_leaderboard`: solo amigos aceptados + tú.

### 7.7 Regalos de Óbolos entre amigos
- Solo a **amigos aceptados desde hace ≥ 24 h**, el emisor con **nivel ≥ 2**.
- Mínimo 10, máximo **100 por amigo y día**, **200 al día en total** emitidos; un amigo puede **recibir hasta 500 al día**.
- Es una **transferencia** (resta al emisor, suma al receptor), no crea Óbolos. Mensaje opcional de 80 caracteres. El receptor ve un aviso y puede dar las gracias con un icono.
- Se registra en `gifts` (auditable) y cuenta para `d_regalo`.

### 7.8 Datos persistentes (resumen)
Ver §9.3: tiradas, bonus pendientes, bote, misiones, logros, bestiario, regalos, límites del jugador, estadísticas agregadas.

---

## 8. Descanso y juego sano
- **Recordatorio de descanso**: a los **45 minutos** de sesión (se corta la sesión tras 30 min sin jugar) y luego cada **30 minutos**. Texto neutro: *«Llevas 45 min. Esta sesión: 312 tiradas, 3 120 apostados, 2 987 devueltos. ¿Un descanso?»* con botones «Seguir» / «Descansar» (descansar vuelve al menú). Se puede alargar el intervalo hasta 90 min en ajustes, **no desactivar**.
- **Límite diario voluntario**: `set_play_limits(p_daily_wager)`: tope de Óbolos apostados al día en tragaperras + ruleta. Al llegar, la tirada se rechaza con texto amable («Has llegado a tu límite de hoy»). **Bajarlo es inmediato; subirlo o quitarlo surte efecto a las 24 h** (`effective_at`).
- **Sin autoplay**. Si en el futuro se añade, máx. 10 tiradas, se detiene en cualquier premio ≥ 5× o bonus.
- **Sin recompensas por tiempo seguido**; las misiones no se renuevan ni dan bonus extra por jugar más.
- **Sin mensajes de pérdidas**: el resumen de sesión es descriptivo; nada de «Casi consigues», «Recupera», «Otra más».
- **Saldo cero**: si no queda saldo se muestra «Sin Óbolos por hoy: vuelve mañana al diario» y, sin presionar, enlaza a las misiones y regalos (no a compras).
- Todos los pantallazos de información incluyen la nota «Juego de ficción con moneda ficticia».

---

## 9. Backend: contratos concretos

Convenciones: errores `{error:'mensaje'}` (Node) / `raise exception` (Supabase), como el resto. Peticiones que modifican llevan `X-TBC: 1`. Todas las rutas autenticadas. Todo con **RNG inyectable** en las funciones puras (`rint(n)` → entero uniforme `0..n-1`).

### 9.1 Funciones puras compartidas
`shared/slots.js` (mismo contenido en navegador, Node y generando la constante SQL):
```js
export const MACHINES = { oraculo: { id:'oraculo', name:'El Oráculo', unlockLevel:1, lines:LINES, strips:STRIPS, pay:PAY, bonus:{cards:BONUS_CARDS, picks:BONUS_PICKS}, jackpot:JACKPOT } };
export const BET_STEPS = [1, 2, 5, 10, 20, 50];     // por línea
export const MAX_LINES = 10, MIN_SPIN_MS = 1200;
export function gridFromStops(stops)                // [[sym,sym,sym] × 5]
export function evaluate(grid, nLines)              // {wins:[{line,sym,count,mult}], lineMult, wheels}
export function rollSpin(rint, machineId='oraculo') // {stops:[5×0..31]}
export function bonusDeal(rint)                     // baraja barajada de 9 valores (Fisher-Yates con rint)
export function bonusPicks(wheels)                  // 3→3, 4→4, 5→5
export function jackpotHit(rnd, totalBet)           // rnd()< min(1,totalBet/500000)
export function lineProbabilities(machineId)        // para la pantalla «Probabilidades» (exacto, analítico)
```
`shared/roulette.js`:
```js
export const WHEEL_ORDER, RED, PAYS = {straight:35, split:17, street:11, corner:8, sixline:5, dozen:2, column:2, red:1, black:1, odd:1, even:1, low:1, high:1};
export function colorOf(n)                           // 'green'|'red'|'black'
export function coverage(kind, nums)                 // números cubiertos (valida forma: split contiguo, street 3 de fila…)
export function validateBets(bets, {base, chips})    // {ok, total, error?}
export function settle(bets, number)                 // [{...bet, won, payout /*apuesta+ganancia*/}]
export function expandSeries(name, unit)             // apuestas de serie
export function spin(rint)                           // rint(37)
```
Tests F/G sobre estas funciones puras (rápidos), más simulación ≥ 1 M para slots y comprobaciones exactas 36/37 para ruleta.

### 9.2 Tragaperras

#### Node (`server/api/slots.js`, `server/slots.js`)
| Método | Ruta | Cuerpo | Respuesta |
|---|---|---|---|
| GET | `/api/slots` | — | `SlotsState` |
| POST | `/api/slots/spin` | `{machine:'oraculo', perLine:5, lines:10, nonce:'uuid'}` | `SpinResult` |
| POST | `/api/slots/bonus/pick` | `{bonusId, index:0..8}` | `BonusState` |
| GET | `/api/slots/history?limit=50` | — | `{spins:[SpinSummary]}` |
| GET | `/api/slots/stats` | — | `{stats}` |
| GET | `/api/slots/jackpot` | — | `{pool, seed, wins:[JackpotWin]}` |

```jsonc
// SlotsState
{ "balance": 1480, "machines": [{"id":"oraculo","name":"El Oráculo","unlocked":true,"unlockLevel":1}],
  "config": { "betSteps":[1,2,5,10,20,50], "maxLines":10, "strips":["OMU…","KOC…","UKT…","CMU…","WCW…"],
              "lines":[[1,1,1,1,1],…], "pay":{"S":{"2":2,"3":50,…}}, "bonusCards":[2,2,4,4,6,8,12,22,50],
              "rtp":0.96016, "odds":{"hitAny":0.6007,"hitGeBet":0.1826,"bonusEvery":140.4,"jackpotPerObolo":2e-6} },
  "jackpot": { "pool": 13420, "seed": 1000, "lastWin": {"username":"mei","amount":14250,"at":"…"} },
  "pendingBonus": null | { "bonusId":"…", "picks":3, "revealed":[{"index":4,"value":12}], "cards":9 },
  "session": { "since":"…", "spins":0, "wagered":0, "returned":0 },
  "limits": { "dailyWager": null, "wageredToday": 0 } }

// SpinResult
{ "spinId":"…", "balance": 1450,
  "bet": { "perLine":5, "lines":10, "total":50 },
  "stops": [21,14,19,26,14],
  "grid": [["O","S","K"], …],                       // por rodillo, 3 filas (arriba→abajo); lo calcula también el cliente a partir de stops
  "wins": [{"line":1,"sym":"S","count":5,"mult":1000,"amount":5000}],
  "lineWin": 5000, "wheels": 0,
  "bonus": null | { "bonusId":"…", "picks":3, "cards":9 },
  "jackpot": null | { "amount": 14250, "pool": 1000 },
  "totalWin": 5000,          // líneas + bote (el bonus se cobra al terminarlo)
  "celebration": "none|small|good|big|epic|jackpot",   // calculada por el servidor a partir de totalWin/total
  "xp": { "gained": 1, "level": 3 }, "missions": [{"id":"d_oraculo","progress":4,"goal":10}],
  "pool": 13421 }
// BonusState
{ "bonusId":"…", "index":4, "value":12, "picksLeft":2, "done":false,
  "total": 0, "balance": 1450, "remaining": null }
// al terminar (done:true): "total": 1100 (suma × apuesta total), "balance": 2550, "remaining":[{"index":0,"value":2},…] (reparto sin elegir, para mostrar en gris)
```
Reglas del servidor:
1. `perLine ∈ BET_STEPS`, `lines ∈ 1..10`, `total = perLine×lines ≤ 500`; saldo suficiente; nada de bonus pendiente (si hay uno, responde 409 con `pendingBonus`).
2. **`nonce` único** por usuario: reintentos (doble clic, red caída) devuelven el **mismo** `SpinResult` sin cobrar otra vez.
3. Mínimo 1,2 s entre tiradas del mismo usuario (429 si menos).
4. Transacción atómica (SQLite `tx`): cobra la apuesta → `rollSpin(secureInt)` → `evaluate` → suma el aporte al bote (2,5 % en milésimas) → sorteo del bote con `secureRandom()` → paga líneas y bote → guarda `slot_spins` → si hay bonus, guarda `slot_bonus` con el reparto barajado (`bonusDeal`) → actualiza misiones/XP/Bestiario → devuelve resultado. **El RNG no recibe nunca nada del jugador.**
5. El bonus se **paga solo al terminar** (`bonus/pick` final) y es idempotente (`picked` es único). Un bonus abandonado más de 24 h se **resuelve solo** eligiendo por el jugador al azar la próxima vez que abra la máquina.
6. Si se alcanza `dailyWager` → 403 «Has llegado a tu límite de hoy».
7. Avisos: si hay `jackpot`, el servidor emite por WS a los amigos conectados `{t:'jackpot', username, amount, at}` y los celebrados épicos `{t:'bigwin', username, machine, amount, mult}` (solo desde 20× y a los amigos que no lo hayan silenciado).

#### Supabase (RPC `security definer`, mismo esquema de nombres)
```
slots_state()                                                        -> SlotsState
slots_spin(p_machine text, p_per_line int, p_lines int, p_nonce uuid) -> SpinResult
slots_bonus_pick(p_bonus uuid, p_index int)                          -> BonusState
slots_history(p_limit int default 50)                                -> {spins}
slots_stats()                                                        -> {stats}
jackpot_state(p_pool text default 'global')                          -> {pool, seed, wins}
```
Detalles SQL:
- Constante `_tbc_slots_cfg()` (jsonb generado de `shared/slots.js`; `test/api.test.js` compara con el JS como ya se hace con cosméticos) y funciones `_tbc_slots_eval(stops int[], lines int)` → `jsonb {wins, lineMult, wheels}` con las mismas reglas.
- RNG: `public._tbc_rint(0, 31)` por rodillo (uniforme exacto: `floor(_tbc_rand()*32)`, 2⁴⁸ es múltiplo de 32). Barajado del bonus con Fisher-Yates usando `_tbc_rint`. Sorteo del bote: `_tbc_rand() < least(1, v_total / 500000.0)`.
- Concurrencia: `perform _tbc_lock(v_uid)` (ya existe) y `select … from slot_jackpot where pool_id='global' for update` (orden de bloqueo: perfil → bote).
- `slots_spin` es el **único** punto de escritura. Un test SQL (`supabase/test/tests.sql`) comprueba los 5 golden vectors de §4.7 con `_tbc_slots_eval`, el cobro/pago atómico, la idempotencia de `p_nonce`, el rechazo de apuestas inválidas, el reseteo del bote a semilla y que **otro usuario no pueda leer ni escribir** en `slot_spins` por la API de tablas.
- Se añaden las nuevas RPC a la lista `v_rpc` del bloque de permisos (`revoke … grant execute … to authenticated`).

#### Tablas (SQLite `MIGRATIONS` v4; Postgres con RLS: solo lectura propia, escritura solo por RPC)
```sql
slot_spins(id uuid pk, user_id, machine text, per_line int, lines int, bet int,
           stops smallint[5], line_win bigint, bonus_win bigint default 0, jackpot_win bigint default 0,
           total_win bigint, bonus_id uuid null, nonce uuid, created_at timestamptz,
           unique(user_id, nonce));                     -- índice (user_id, created_at desc)
slot_bonus(id uuid pk, user_id, spin_id, cards smallint[9], picks int, picked smallint[], status text, -- 'open'|'done'
           payout bigint default 0, created_at, resolved_at);
slot_jackpot(pool_id text pk, amount_milli bigint, seed bigint default 1000, hits int default 0,
             last_user uuid null, last_amount bigint null, last_at timestamptz null);
slot_jackpot_wins(id, pool_id, user_id, amount bigint, bet int, created_at);   -- historial
user_slot_stats(user_id pk, spins bigint, wagered bigint, returned bigint, bonuses int, best_mult numeric, best_win bigint, biggest_line text);
slot_seen(user_id, key text, first_at, primary key(user_id, key));             -- Bestiario («moon3», «bonus3», «jackpot»…)
```
Retención: guardar el detalle de `slot_spins` **90 días**; las agregadas y `slot_seen` son permanentes.

### 9.3 Ruleta

#### Node
Se añade `roulette` a `rooms.js` (`STAKES.roulette = {low:{base:10}, mid:{base:50}, high:{base:250}}`, `LIMITS.roulette=[1,8]`, buy-in `base×100` y mínimo `base×20`, igual que cartas). Como no usa el motor de cartas, el bucle de rondas va en un módulo propio `server/roulette.js` que `rooms.js` invoca para `mode==='roulette'`.

WS Cliente → servidor (además de `join`, `leave`, `chat`, `ping` ya existentes):
```jsonc
{"t":"bets","bets":[{"kind":"straight","nums":[17],"amount":10},{"kind":"red","nums":[],"amount":50}]}   // reemplaza TODAS tus apuestas de la ronda
{"t":"clear"}              // quitas todas
{"t":"ready","ready":true} // «listo» (adelanta el comienzo si todos)
```
Servidor → cliente:
```jsonc
{"t":"roulette","round":{ "no":123, "phase":"betting|closing|spinning|payout|idle",
   "phaseEndsAt": 1733300000000, "serverNow": 1733299990000,
   "history":[17,0,32,…20], "limits":{"base":10,"minSpot":10,"maxInside":100,"maxOutside":500,"maxTotal":1000,"chips":[10,50,100,250]},
   "table":[{"id":"…","username":"mei","bets":120,"ready":true}],            // totales por jugador (no el detalle de los demás)
   "you":{"chips":1020,"bets":[…],"total":60} }}
{"t":"spin","round":123,"number":17,"color":"black","startsAt":…,"durationMs":7000,"seed":"<roundId>"}
{"t":"result","round":123,"number":17,"color":"black",
   "results":[{"id":"…","username":"mei","staked":60,"returned":360,"net":300,
               "bets":[{"kind":"straight","nums":[17],"amount":10,"won":true,"payout":360}]}],
   "history":[17,…], "seats":[{"id":"…","chips":1320}], "celebrations":[{"id":"…","username":"mei","kind":"straight","net":350}]}
```
- Reglas: validar con `validateBets` (forma, límites, saldo de fichas). Las fichas se **retienen** en el servidor al colocar (reemplazo: se reintegran las anteriores y se retienen las nuevas). A `no va más` las apuestas quedan congeladas. En `payout` se pagan `amount×(pays+1)` por apuesta ganadora. Mensajes fuera de fase → `{t:'error'}`.
- El número lo elige el servidor al **comenzar el giro** (`randomInt(0,37)`), y se emite en `spin`. (La UI oculta el número hasta que la bola cae; ver el spoiler en la consola es un riesgo aceptado: moneda ficticia.)
- Si no hay humanos con apuesta, la mesa se queda en `idle`; al apostar el primero arranca la ronda. Las rondas se guardan en `roulette_rounds` para el historial.
- Estadísticas: se suma `hands`, `wins`, `biggest_pot` y XP para cada jugador que apostó.

REST complementaria:
```
GET /api/roulette/history?room=ID&limit=20 -> {history:[{round,number,color,at}]}
GET /api/roulette/stats                    -> {stats:{rounds,wagered,returned,bestNet,straightHits}}
```

#### Supabase (la base de datos es la autoridad; el host solo difunde)
Como el esquema usa host autoritativo para cartas, la ruleta es **más sencilla y más segura con RPC**: el número lo sortea la BD y todos pueden pedir el giro cuando vence el plazo (no depende de que el host siga vivo). Se amplía `rooms.mode` a `('blackjack','holdem','roulette')` y `create_room` acepta `p_mode='roulette'` (jugadores 1–8, `p_bots` ignorado; `room_join`, `room_leave`, `room_settle`, `room_heartbeat`, `room_close` valen tal cual).
```
roulette_round(p_room uuid)                              -> {round: RoundState}      // crea la ronda si no hay una abierta
roulette_place_bets(p_room uuid, p_bets jsonb)           -> {you:{chips,bets,total}} // reemplaza las apuestas del jugador
roulette_ready(p_room uuid, p_ready boolean)             -> {ok:true}
roulette_spin(p_room uuid)                               -> {result: ResultState}    // cualquiera sentado; idempotente
roulette_history(p_room uuid, p_limit int default 20)    -> {history:[…]}
roulette_stats()                                         -> {stats}
```
- `roulette_round`: `select … from rooms … for update`; si no existe ronda abierta crea `roulette_rounds(room_id, round_no, phase, bets_open_at = now(), bets_close_at = now()+25s)`. Devuelve `{no, phase, closesAt, serverNow, history, limits, table, you}`.
- `roulette_place_bets`: valida con la misma lógica que `shared/roulette.js` (cobertura de cada apuesta, límites por casilla y por ronda, fichas disponibles en `room_seats`), reemplaza sus filas en `roulette_bets` y **resta de `room_seats.chips`** (devuelve las anteriores primero). Solo entre `bets_open_at` y `bets_close_at`.
- `roulette_spin`: solo si `now() >= bets_close_at` (o todos `ready`), bloquea la sala, **si ya hay `number` devuelve el mismo resultado** (idempotente), si no: `v_num := _tbc_rint(0,36)`, para cada apuesta calcula `payout` con `_tbc_roulette_pay(kind, nums, amount, number)`, suma a `room_seats.chips`, actualiza `profiles.hands/wins/biggest_pot/xp`, registra `roulette_rounds.number/spun_at`, abre la ronda siguiente con `bets_open_at = now() + 14 s` (giro + pago) y `bets_close_at = bets_open_at + 25 s`. **El cliente anima y no calcula.** El resultado se difunde por Realtime (`{result}` del que llamó) y cualquiera lo puede pedir por `roulette_round`.
- Realtime del canal `room:<id>`: mensajes nuevos `roulette_phase {round,phase,at}`, `roulette_result {result}` (solo informativos; la verdad está en la BD), `roulette_bets {user, total}`; el adaptador `socket` los traduce a `{t:'roulette'|'spin'|'result'}` iguales a los de Node.
- SQL: `_tbc_roulette_cover(kind text, nums int[])` → `int[]` o error; `_tbc_roulette_pay(...)`. **Tests SQL**: cada tipo de apuesta paga bien con números forzados (setting de test `app.test_roulette_number`, como `app.test_cosmetic`), rechazos de formas inválidas (caballo no contiguo, seisena imposible), fichas insuficientes, doble `roulette_spin` no paga dos veces, y suma conservada (fichas antes + después = ± pagos).

```sql
roulette_rounds(room_id uuid, round_no bigint, phase text, bets_open_at timestamptz, bets_close_at timestamptz, number smallint null,
                spun_at timestamptz null, primary key(room_id, round_no));
roulette_bets(room_id uuid, round_no bigint, user_id uuid, ord smallint, kind text, nums smallint[], amount bigint,
              payout bigint default 0, primary key(room_id, round_no, user_id, ord));
user_roulette_stats(user_id pk, rounds bigint, wagered bigint, returned bigint, best_net bigint, straight_hits int);
```
Retención: `roulette_bets` 30 días; `roulette_rounds` conserva `number` 90 días (historial). Las filas de salas cerradas se borran con `_tbc_reap_rooms`.

### 9.4 Misiones, logros, regalos, límites y clasificaciones (comunes)

| Node | Supabase RPC | Respuesta |
|---|---|---|
| `GET /api/missions` | `get_missions()` | `{daily:[Mission], weekly:[Mission], rerolls:1, resetsAt:{daily,weekly}}` |
| `POST /api/missions/reroll {id}` | `reroll_mission(p_id)` | `{daily:[Mission]}` |
| `POST /api/missions/claim {id}` | `claim_mission(p_id)` | `{balance, xp, level, mission}` |
| `GET /api/achievements` | `get_achievements()` | `{achievements:[{id, name, desc, unlockedAt?, progress?, goal?, reward}]}` |
| `GET /api/bestiary` | `get_bestiary()` | `{seen:["moon3","star5",…], total:30}` |
| `POST /api/gifts {username, amount, message?}` | `send_gift(p_username, p_amount, p_message)` | `{balance, sentToday}` |
| `GET /api/gifts` | `get_gifts()` | `{received:[{from, amount, message, at, seen}], sentToday, receivedToday}` |
| `PUT /api/play-limits {dailyWager, breakMinutes}` | `set_play_limits(p_daily_wager, p_break_minutes)` | `{limits:{dailyWager, breakMinutes, pending?:{dailyWager, effectiveAt}}}` |
| `GET /api/leaderboard/friends?board=bestmult|variety&period=week` | `friends_leaderboard(p_board, p_period)` | `{board, period, entries:[{username, value, rank}]}` |

```jsonc
// Mission
{ "id":"d_amigo", "kind":"daily", "title":"En buena compañía", "desc":"Juega una ronda con un amigo",
  "goal":1, "progress":0, "reward":{"obolos":100,"xp":30}, "claimed":false, "done":false }
```
- `send_gift`: aplica los topes de §7.7; transacción con bloqueo de ambos perfiles en orden de uuid para evitar bloqueos mutuos.
- El progreso de las misiones se calcula **en el servidor** al registrar cada evento (`slots_spin`, `roulette_spin`, `room_sync`, `send_gift`, `room_join`), nunca por mensajes del cliente.
- Tablas: `user_missions(user_id, mission_id, period_key text /* '2026-12-04' o '2026-W49' */, progress int, claimed boolean, primary key(user_id, mission_id, period_key))`, `user_achievements(user_id, id, unlocked_at, primary key(user_id,id))`, `gifts(id, from_user, to_user, amount, message, day date, created_at, seen_at)`, `user_limits(user_id pk, daily_wager bigint null, break_minutes int default 45, pending_daily_wager bigint null, effective_at timestamptz null)`, `daily_play(user_id, day, wagered bigint, rounds jsonb /*{modos jugados}*/ , primary key(user_id, day))`.
- La selección diaria es `hash(user_id, day)` → 3 misiones del catálogo `shared/missions.js` (catálogo compartido por servidor y UI; el servidor lo importa).

### 9.5 Cambios en el adaptador Supabase del front
Añadir en `public/js/backend/supabase-api.js` las rutas `R(...)` del §9.2–9.4 con el mismo estilo (`rpc('slots_spin', {p_machine, p_per_line, p_lines, p_nonce})`), y el `socket` de Supabase debe traducir los mensajes de ruleta. Las vistas no cambian de forma de datos entre Node y Supabase.

---

## 10. Pantalla de entrada y salida (para `public/js/modeintro.js`)
- **Tragaperras**: título «El Oráculo» grabado, el mueble se enciende vela a vela, suena un acorde grave y el lema «Cada giro es independiente». Salida: las velas se apagan, telón.
- **Ruleta**: la rueda gira en perspectiva, el croupier-cartomante barre el tapete; lema «La rueda no tiene memoria». Salida: la rueda se detiene y se vela con un paño.
- Ambas muestran un recuadro «Probabilidades» abrible y el aviso «Moneda ficticia».
- Música: `music.setScene('slots')` / `music.setScene('roulette')` con stingers de entrada/salida (ahogando el tema del menú).

## 11. Plan de trabajo sugerido
**Agente F (tragaperras)**: 1) `shared/slots.js` + tests con `docs/rtp-check.mjs`; 2) SQLite v4 + `server/slots.js` + `server/api/slots.js`; 3) SQL (`schema.sql` tablas + RPC + tests); 4) adaptador Supabase; 5) UI 2.5D, arte en `shared/art/slots/`, audio, intro; 6) misiones/XP/bestiario/regalos en el módulo común (se coordina con G, que usa lo mismo).
**Agente G (ruleta)**: 1) `shared/roulette.js` + tests de pagos y `expandSeries`; 2) Node `server/roulette.js` + integración en `rooms.js`; 3) SQL y RPC; 4) tapete/rueda 2.5D, fichas arrastrables, historial, chat, celebraciones; 5) offline de práctica; 6) intro.
**Compartido (acordar quién lo hace primero, propuesta: F)**: `shared/missions.js`, `shared/events.js`, tablas de misiones/logros/regalos/límites y los endpoints de §9.4. G solo **emite eventos** (`roulette_spin` llama al registrador de progreso).

## 12. Decisiones abiertas para Lluc / el director
1. **Cosméticos de logro**: `shared/cosmetics.js` dice que `price:0` solo sale del Sobre del Espejo; para dar títulos/marcos por logro hace falta un campo nuevo (`source:'achievement'`) y tocar el contrato.
2. **Ruleta**: «la partage» (devolver media apuesta a las apuestas pares con el 0) sube el RTP de las externas a 98,65 %. Se deja fuera por simplicidad; es fácil añadirla como opción de sala.
3. **Bote por círculo de amigos**: hoy global (un solo grupo). Si el servidor se abre a más gente, el modelo ya admite `pool_id` por grupo.
4. **Brindis del bote** (el ganador invita una ronda): fase 2.
5. **Más máquinas** (§4.9): tras la primera entrega.
6. **Tolerancias de test del RTP simulado**: ±1,7 puntos con 1 M de tiradas (≈ 3σ); el exacto de líneas y la probabilidad de Ruedas **sí** se comprueban con 6 decimales.

## 13. Anexo: cómo se verificó
`docs/rtp-check.mjs` (sin dependencias) contiene las bandas, la tabla de pagos, las líneas, el bonus, el bote y la ruleta; con `--exact` enumera todas las posiciones (33 554 432) y confirma: líneas 66,747 %, Ruedas ≥ 3 en 1 de cada 140,4, bonus 26,569 %, bote 2,700 % → **96,016 %**; Monte Carlo (3 M tiradas, semilla fija): 96,23 % a 10×5; ruleta: 36/37 = **97,297 %** en las 10 familias de apuesta y simulación de 2 M giros 97,25 %. El script exporta `STRIPS`, `PAY`, `LINES`, `BONUS_CARDS`, `JACKPOT`, `evaluate`, `gridFromStops`, `WHEEL_ORDER`, `BETS` y `coverage` y no ejecuta nada al importarse.
