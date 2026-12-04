// Toorband Casino · tutorial · partida GUIONIZADA con los motores reales (sin DOM, se prueba en Node).
// Todo ocurre en local con fichas de juguete: no toca el servidor, ni Óbolos, ni tu colección.
//
// Para que la mano salga «como el Cartomante quiere» no se toca el motor: el estado es JSON, así que tras
// startHand (que fija el Presagio con un rng de primera tirada conocida) se reescribe el mazo predefinido.
//   · Blackjack: el mazo se consume desde el final (cartas de reparto: tú, banca, tú, banca; luego las «next»).
//   · Hold'em: las cartas ocultas están en players[i].cards y el tablero en state.runout.
// En el navegador shared/ cuelga de la raíz del sitio (../../shared); en los tests de Node, de la raíz del repo (../../../shared).
const SHARED = typeof window === 'undefined' ? '../../../shared/' : '../../shared/';
const { ARCANA } = await import(SHARED + 'arcana.js');
const { mulberry32 } = await import(SHARED + 'engine/rng.js');

export const YOU = 'you';
export const TUTORIAL_TIRADA = [{ id: 'hermit', level: 1 }, { id: 'magician', level: 1 }, { id: 'empress', level: 1 }];
export const CHIPS = 500;

const C = (r, s) => ({ r, s });

/** Manos de Blackjack. `deal` = tú, banca, tú, banca (la 2.ª de la banca va tapada); `next` = siguientes robos. */
export const BJ_HANDS = [
  // Tú 16 (10+6) contra banca 18. Pedir = Rey (te pasas) → con la linterna del Ermitaño se descarta y sale el 5: 21.
  { omen: 'star', deal: [C('10', 'H'), C('K', 'D'), C('6', 'C'), C('8', 'C')], next: [C('K', 'S'), C('5', 'D')] },
  // Tú 18 (10+8) contra banca 16 (El Sol la muestra entera). Su próximo naipe es un 5 (21). Mago invertido: toma el Rey.
  { omen: 'sun', deal: [C('10', 'S'), C('K', 'H'), C('8', 'D'), C('6', 'S')], next: [C('5', 'D'), C('K', 'C')] },
];

/** Mano de Hold'em: tú (botón) con ases, dos rivales, flop A-7-2. */
export const HOLDEM_HAND = {
  omen: 'star',
  hole: { [YOU]: [C('A', 'S'), C('A', 'H')], viuda: [C('K', 'D'), C('Q', 'D')], barquero: [C('J', 'C'), C('9', 'C')] },
  board: [C('A', 'D'), C('7', 'C'), C('2', 'S'), C('4', 'H'), C('K', 'C')],
};

export const BOT_NAMES = { viuda: 'La Viuda de Ceniza', barquero: 'El Barquero' };

/** rng cuyo PRIMER valor elige el Presagio (startHand lo consume primero) y el resto es determinista. */
export function omenRng(omenId, seed = 7) {
  const i = ARCANA.findIndex((a) => a.id === omenId);
  const first = [(Math.max(0, i) + 0.5) / ARCANA.length];
  const base = mulberry32(seed);
  return () => (first.length ? first.shift() : base());
}

const same = (a, b) => a.r === b.r && a.s === b.s;

/** Pone `top` (en orden de robo) al final del mazo y las retira del resto. */
export function stackDeck(deck, top) {
  const rest = deck.slice();
  for (const c of top) {
    const i = rest.findIndex((x) => same(x, c));
    if (i >= 0) rest.splice(i, 1);
  }
  return rest.concat(top.slice().reverse());
}

/** Tras startHand de Blackjack: reparto y robos predefinidos. */
export function rigBlackjack(state, hand) {
  const S = structuredClone(state);
  S.deck = stackDeck(S.deck, [...hand.deal, ...hand.next]);
  return S;
}

/** Tras startHand de Hold'em: cartas ocultas y tablero predefinidos. */
export function rigHoldem(state, hand = HOLDEM_HAND) {
  const S = structuredClone(state);
  for (const p of S.players) if (hand.hole[p.id]) p.cards = hand.hole[p.id].map((c) => ({ ...c }));
  S.runout = hand.board.map((c) => ({ ...c }));
  const used = [...Object.values(hand.hole).flat(), ...hand.board];
  S.deck = S.deck.filter((c) => !used.some((u) => same(u, c)));
  return S;
}

/**
 * Controlador de la partida guionizada. API parecida a la del controlador offline de la mesa.
 *   o.mode, o.engine, o.youName, o.onView(view), o.onEvents(events), o.timers?, o.delays?
 *   g.allow = (action) => bool        (la mesa solo deja pasar lo que el paso actual permite)
 *   g.deal(handIndex)                 prepara la mano (Presagio + mazo) y empieza a repartir
 *   g.act(action)                     acción del jugador (la mesa llama aquí desde ctx.send)
 */
export function createGuidedGame(o) {
  const { mode, engine } = o;
  const T = o.timers || { setTimeout: (...a) => setTimeout(...a), clearTimeout: (...a) => clearTimeout(...a) };
  const D = { bot: 700, autoBet: 900, ...(o.delays || {}) };
  const baseRng = mulberry32(2024);
  const holdem = mode === 'holdem';

  const players = [{ id: YOU, name: o.youName || 'Tú', avatarUrl: o.youAvatar || null, chips: CHIPS, arcana: TUTORIAL_TIRADA.map((a) => ({ ...a })), bot: false }];
  if (holdem) for (const id of ['viuda', 'barquero']) players.push({ id, name: BOT_NAMES[id], avatarUrl: null, chips: CHIPS, arcana: [], bot: true });
  let st = engine.createGame({ players, config: { ...(holdem ? { smallBlind: 5, bigBlind: 10 } : { minBet: 10, maxBet: 100 }), omen: true }, seed: 1234 });  // Presagios activos: el tutorial los enseña como regla opcional

  let dead = false, timer = null, autoBet = false;
  const waiters = new Set();
  const g = {
    allow: () => true,
    get state() { return st; },
    view: () => engine.view(st, YOU),
    /** Promesa que se cumple cuando pred(view) es cierto (ya, o en la próxima vista). */
    until(pred) {
      return new Promise((res) => {
        const v = g.view();
        if (pred(v)) { res(v); return; }
        waiters.add({ pred, res });
      });
    },
    deal(i, { auto = false } = {}) {
      autoBet = !!auto && !holdem;
      const omen = holdem ? HOLDEM_HAND.omen : BJ_HANDS[i].omen;
      const r = engine.startHand(st, omenRng(omen));
      if (r.error) return r;
      st = holdem ? rigHoldem(r.state) : rigBlackjack(r.state, BJ_HANDS[i]);
      push(r.events);
      schedule();
      return {};
    },
    act(action) {
      if (dead) return { error: 'La mesa está cerrada.' };
      if (!g.allow(action || {})) return { error: 'Aún no, viajero: sigue la flecha.' };
      return apply(YOU, action);
    },
    destroy() { dead = true; clear(); waiters.clear(); },
  };

  const clear = () => { if (timer != null) T.clearTimeout(timer); timer = null; };

  function push(events) {
    if (dead) return;
    const v = g.view();
    try { o.onView?.(v); } catch (e) { console.error('[tutorial] onView', e); }
    if (events && events.length) { try { o.onEvents?.(events); } catch (e) { console.error('[tutorial] onEvents', e); } }
    for (const w of [...waiters]) if (w.pred(v)) { waiters.delete(w); w.res(v); }
  }

  function apply(id, action) {
    let r;
    try { r = engine.applyAction(st, id, action, baseRng); } catch (e) { return { error: String(e?.message || e) }; }
    if (!r || r.error) return { error: r?.error || 'Acción no válida.' };
    st = r.state;
    push(r.events);
    schedule();
    return {};
  }

  // Bots pasivos y apuesta automática: nada aleatorio, para que la mano sea siempre la misma.
  function schedule() {
    clear();
    if (dead) return;
    const p = engine.pending(st);
    if (autoBet && st.phase === 'betting') {
      autoBet = false;
      timer = T.setTimeout(() => apply(YOU, { type: 'bet', amount: st.config.minBet * 2 }), D.autoBet);
      return;
    }
    if (holdem && p.playerId && p.playerId !== YOU) {
      const id = p.playerId;
      timer = T.setTimeout(() => {
        const me = st.players.find((x) => x.id === id);
        const need = (st.currentBet || 0) - (me?.bet || 0);
        const r = apply(id, { type: need > 0 ? 'call' : 'check' });
        if (r.error) apply(id, engine.timeoutAction(st, id));
      }, D.bot);
    }
  }

  return g;
}
