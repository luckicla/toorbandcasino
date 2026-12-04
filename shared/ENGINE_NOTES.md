# Notas del motor (shared/engine)

API exactamente la del contrato (`createGame, startHand, applyAction, timeoutAction, botAction, view, addPlayer, removePlayer, pending`).
Además ambos módulos exportan `legal(state, playerId)`; holdem exporta `buildPots(players)`.
`shared/arcana.js` exporta también `MAX_PER_HAND` (1), `REST_BY_LEVEL` ([3,2,1]), `ARCANA_IDS`, `arcanaText(id, 'bj'|'holdem', 'upright'|'reversed', nivel)`, `arcanaParam`, `arcanaRest(nivel)`, `omenText(id, modo)`, `fillText`. Cada arcano tiene UN efecto (derecho te beneficia; invertido es su contraparte mala contra un rival o la banca) en una línea con el marcado de `shared/arcana-markup.js`.

## Convenciones para el servidor
- Los motores no usan `Date.now()`: el servidor puede escribir `state.deadline` (ms epoch) y `view().deadline` lo devuelve.
- `applyAction` nunca lanza: ante una acción ilegal devuelve `{ state /*sin cambios*/, events: [], error: 'texto en español' }`.
- `startHand` devuelve `error` si la mano anterior no ha terminado. Holdem con <2 jugadores con fichas → `phase:'waiting'` (handOver true).
- Tras `addPlayer` el jugador entra en la siguiente mano (holdem: si hay mano en curso queda `out`). `removePlayer` deja `state.lastRemoved = {id, chips}` (fichas libres a devolver). En holdem, si estaba en mano, queda como «fantasma» (`left`, retirado, sin fichas) hasta la siguiente `startHand`, para no perder su aportación al bote; la view no lo lista.
- `state.lastEvents` guarda los eventos de la última operación (útil tras `removePlayer`, que no los devuelve).
- Acción de arcano (ambos modos): `{type:'arcana', id, orientation:'upright'|'reversed', target?}`. `target` = id de jugador o `'dealer'`; si falta y hace falta, se elige uno válido. Solo se invoca en tu turno; máx. 1 arcano por mano (2 con el Presagio de El Mundo) y la carta usada descansa N manos según su nivel (I: 3, II: 2, III: 1; `p.rest[id]` baja una al empezar cada mano posterior).
- Presagio opcional: `config.omen` (false por defecto). Sin él no hay `omen` en la view ni evento `omen`; con él, cada mano se sortea una regla global (El Sol, La Estrella, El Mundo, etc.). Se elige al crear la sala (`omen` en `POST /api/rooms`, `p_omen` en `create_room`) o en la práctica offline.
- Blackjack: la apuesta es simultánea. `pending()` devuelve `playerId` = primer jugador pendiente (para bucles simples) y `waiting:[ids]` con todos los que faltan; **cualquier jugador de `waiting` puede apostar** en cualquier orden. `timeoutAction(state,id)` sirve para cualquiera de ellos. Mazo de 2 barajas por mano, sin split. Invariante: `sum(chips) + state.bank` constante (la banca es `bank`). Holdem: `sum(chips + total)` constante.
- El servidor sirve las `view` por jugador; los `events` son públicos (nunca llevan cartas ocultas; solo reveladas).

## Campos extra en la View (solo añadidos)
Comunes: `omen.text`, `config`, `players[i].out`.
Blackjack:
- `you.legal = { bet:{min,max}|false, hit, stand, double, arcana:[{id,level,rest,usedThisHand,upright:bool,reversed:bool,targets:[ids|'dealer'] /*invertido*/, uprightTargets:[ids]}], arcanaLeft }` (`arcanaLeft` = arcanos que aún puedes invocar esta mano). `you.arcana:[{id,level,rest,usedThisHand}]`.
- `you.peek = { dealerHole, next:[cartas] } | null` (La Sacerdotisa, privado).
- `players[i].marks` (`noDouble`,`mustReach`,`hitLimit`,`surrendered`), `players[i].hand.doubled`, `dealer.soft`, `rules {dealerHitBelow,limit,bjPay,faceVal,dealerPenalty}`, `nextCard` (Presagio de la Sacerdotisa), `house` (saldo de la banca).
Hold'em:
- `you.legal = { fold, check, call, raise, allin, arcana:[...igual que bj] }` (todo falso/`[]` si no es tu turno).
- `you.handName` (mano actual), `you.foresight:[cartas]` (próximas comunitarias vistas), `you.notes:[texto]` (avisos privados, p. ej. La Justicia).
- `players[i].total` (aportado en la mano), `seat`, `inHand`, `out`; `board2` (segundo river del Presagio de la Rueda, solo en showdown), `blinds {small,big}`, `peekCard` (Presagio del Ermitaño), `pot` en showdown = bote repartido.
- `players[i].cards` muestra cartas ajenas si están expuestas públicamente (Sol, Sacerdotisa invertida, Colgado) o las has visto tú (Sacerdotisa, Mundo...).
- Con el Presagio de la Luna la 3.ª carta del flop llega como `null` hasta el turn.

## Resaltado de la jugada (hold'em)
- `bestCards(cards, ev)` en `engine/cards.js` devuelve `{ cat, used:[{r,s}], core:[{r,s}] }`: `used` = las 5 cartas de la mejor mano, `core` = las que forman la combinación (kickers fuera; escalera/color/full/escalera de color: las 5; con carta alta, solo la más alta). La rueda A-5 cuenta el as como 1.
- `you.best = { used, core } | null` (null sin flop, retirado o sin cartas); `winners[i].best = { used, core }` en showdown (null si todos se retiran). Se recalcula en cada view, así que los arcanos que cambian cartas se reflejan solos. Con `runTwice`, `best` se calcula sobre el board principal.
