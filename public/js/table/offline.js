// Toorband Casino · mesa · controlador de partida local contra bots. Sin DOM (se prueba en Node).
// Usa solo la API pública de los motores: createGame, startHand, applyAction, timeoutAction,
// botAction, view, addPlayer, removePlayer, pending.

export const MYSTIC_NAMES = [
  'La Viuda de Ceniza', 'El Barquero', 'La Vidente Tuerta', 'El Alquimista Mudo', 'Sor Medianoche',
  'El Cuervo Coronado', 'La Hilandera', 'El Enterrador Dorado', 'Madame Umbra', 'El Heraldo sin Rostro',
  'La Dama de las Velas', 'El Faro Ciego', 'La Sibila de Sal', 'El Notario del Olvido', 'Hermana Escarcha',
];
export const ARCANA_IDS = ['fool', 'magician', 'high_priestess', 'empress', 'emperor', 'hierophant', 'lovers', 'chariot', 'strength', 'hermit', 'wheel', 'justice', 'hanged_man', 'death', 'temperance', 'devil', 'tower', 'star', 'moon', 'sun', 'judgement', 'world'];
export const DEFAULT_LOADOUT = ['fool', 'magician', 'star'];
export const YOU = 'you';
export const DEFAULT_REVEAL = { blackjack: 'all', holdem: 'none' };
export const PRACTICE_CHIPS = 1000;

export const CONFIG = {
  blackjack: { minBet: 10, maxBet: 100 },
  holdem: { smallBlind: 5, bigBlind: 10 },
};
const minChips = (mode) => (mode === 'blackjack' ? CONFIG.blackjack.minBet : CONFIG.holdem.bigBlind);

/** Tirada del jugador a partir de GET /api/collection (o 3 arcanos por defecto). */
export function buildLoadout(collection, known) {
  const ok = (id) => (known && known.length ? known.includes(id) : true);
  const cards = Array.isArray(collection?.cards) ? collection.cards : null;
  const level = new Map((cards || []).map((c) => [c.id, Math.min(3, Math.max(1, c.level || 1))]));
  let ids = Array.isArray(collection?.loadout) ? collection.loadout.filter((id) => typeof id === 'string' && ok(id)) : [];
  if (!ids.length && cards) ids = cards.filter((c) => ok(c.id)).map((c) => c.id);
  ids = [...new Set(ids)].slice(0, 3);
  if (!ids.length) return DEFAULT_LOADOUT.filter(ok).slice(0, 3).map((id) => ({ id, level: 1 }));
  return ids.map((id) => ({ id, level: level.get(id) || 1 }));
}

function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function randomBotArcana(rng, known) {
  const pool = known && known.length ? known : ARCANA_IDS;
  return shuffle(pool, rng).slice(0, 3).map((id) => {
    const r = rng();
    return { id, level: r < 0.7 ? 1 : r < 0.95 ? 2 : 3 };
  });
}

/**
 * @param {object} o
 * @param {'blackjack'|'holdem'} o.mode
 * @param {object} o.engine  módulo del motor
 * @param {object} [o.collection]  respuesta de /api/collection (o null)
 * @param {string[]} [o.knownArcana]  ids válidos (de shared/arcana.js)
 * @param {() => number} [o.rng]
 * @param {{setTimeout, clearTimeout}} [o.timers]
 * @param {() => number} [o.now]
 * @param {number} [o.botCount] 2..5
 * @param {(view)=>void} o.onView
 * @param {(events)=>void} [o.onEvents]
 * @param {(msg)=>void} [o.onError]
 */
export function createOfflineController(o) {
  const { mode, engine } = o;
  const rng = o.rng || Math.random;
  const T = o.timers || { setTimeout: (...a) => setTimeout(...a), clearTimeout: (...a) => clearTimeout(...a) };
  const now = o.now || (() => Date.now());
  const D = { botMin: 650, botMax: 1500, between: 3000, turn: 25000, ...(o.delays || {}) };
  const practice = o.practice || PRACTICE_CHIPS;
  const botCount = Math.min(5, Math.max(2, o.botCount ?? 2 + Math.floor(rng() * 4)));

  const roster = new Map(); // id → descriptor para reponer jugadores
  const names = shuffle(MYSTIC_NAMES, rng);
  let nameIx = 0;
  const nextName = () => names[nameIx++ % names.length];
  const mk = (id, name, arcana, bot, extra = {}) => ({ id, name, avatarUrl: null, chips: practice, arcana, bot, ...extra });

  const you = mk(YOU, o.youName || 'Tú', buildLoadout(o.collection, o.knownArcana), false, { avatarUrl: o.youAvatar || null });
  const players = [you];
  roster.set(YOU, you);
  for (let i = 0; i < botCount; i++) {
    const b = mk('bot' + (i + 1), nextName(), randomBotArcana(rng, o.knownArcana), true);
    players.push(b); roster.set(b.id, b);
  }

  let st = engine.createGame({ players: players.map((p) => ({ ...p })), config: { ...CONFIG[mode], omen: o.omen === true, reveal: ['none', 'one', 'all'].includes(o.reveal) ? o.reveal : DEFAULT_REVEAL[mode] }, seed: Math.floor(rng() * 2 ** 31) });
  let dead = false, timer = null, deadline = null, turnKey = null, idle = 0, errs = 0, handNo = 0, started = false;
  const clear = () => { if (timer != null) T.clearTimeout(timer); timer = null; };

  function makeView() {
    const v = engine.view(st, YOU);
    if (v) v.deadline = deadline ?? (v.deadline || null);
    return v;
  }
  function push(events) {
    if (dead) return;
    try { o.onView?.(makeView()); } catch (e) { o.onError?.(String(e?.message || e)); }
    if (events && events.length) { try { o.onEvents?.(events); } catch (e) { o.onError?.(String(e?.message || e)); } }
  }
  const rand = (a, b) => a + rng() * (b - a);

  function advance(events) {
    if (dead) return;
    clear();
    let p;
    try { p = engine.pending(st); } catch (e) { o.onError?.('pending: ' + e.message); return; }
    if (p.handOver) {
      deadline = null; idle = 0;
      push(events);
      timer = T.setTimeout(nextHand, D.between);
      return;
    }
    if (!p.playerId) {
      // nada que esperar de nadie: reintenta y, si persiste, salta de mano
      deadline = null;
      push(events);
      idle++;
      timer = T.setTimeout(idle > 5 ? nextHand : () => advance(), 450);
      return;
    }
    idle = 0;
    if (p.playerId === YOU) {
      const key = handNo + ':' + p.phase + ':' + (p.playerId || '');
      if (key !== turnKey || !deadline || deadline <= now()) { turnKey = key; deadline = now() + D.turn; }
      const left = Math.max(0, deadline - now());
      push(events);
      timer = T.setTimeout(() => {
        if (dead) return;
        let a; try { a = engine.timeoutAction(st, YOU); } catch { a = null; }
        if (a) apply(YOU, a);
      }, left);
    } else {
      turnKey = null;
      const delay = rand(D.botMin, D.botMax);
      deadline = now() + delay;
      push(events);
      const id = p.playerId;
      timer = T.setTimeout(() => botMove(id), delay);
    }
  }

  function botMove(id) {
    if (dead) return;
    const tries = [() => engine.botAction(st, id, rng), () => engine.timeoutAction(st, id)];
    for (const t of tries) {
      let a = null;
      try { a = t(); } catch { a = null; }
      if (!a) continue;
      const r = apply(id, a);
      if (!r.error) return;
    }
    errs++;
    o.onError?.('El bot ' + id + ' no pudo actuar');
    if (errs < 4) timer = T.setTimeout(() => advance(), 600);
  }

  function apply(id, action) {
    if (dead) return { error: 'La mesa está cerrada.' };
    let res;
    try { res = engine.applyAction(st, id, action, rng); } catch (e) { return { error: String(e?.message || e) }; }
    if (!res || res.error) return { error: res?.error || 'Acción no válida.' };
    errs = 0;
    st = res.state;
    advance(res.events);
    return {};
  }

  function refill() {
    const v = engine.view(st, YOU);
    const evs = [];
    for (const p of v.players || []) {
      if (p.chips >= minChips(mode)) continue;
      const d = roster.get(p.id);
      if (!d) continue;
      const isYou = p.id === YOU;
      const nd = isYou ? { ...d, chips: practice } : mk(p.id, nextName(), randomBotArcana(rng, o.knownArcana), true);
      roster.set(p.id, nd);
      st = engine.removePlayer(st, p.id);
      st = engine.addPlayer(st, { ...nd });
      evs.push({ type: 'info', text: isYou ? 'Tus fichas de práctica se han repuesto.' : `${p.name} abandona la mesa; llega ${nd.name}.` });
    }
    return evs;
  }

  function nextHand() {
    if (dead) return;
    clear();
    let evs = [];
    try { evs = refill(); } catch (e) { o.onError?.('refill: ' + e.message); }
    try {
      const r = engine.startHand(st, rng);
      st = r.state; handNo++;
      advance([...evs, ...(r.events || [])]);
    } catch (e) { o.onError?.('startHand: ' + e.message); }
  }

  return {
    start() { if (started) return; started = true; nextHand(); },
    act(action) {
      if (!started || dead) return { error: 'La partida no ha empezado.' };
      let p;
      try { p = engine.pending(st); } catch { p = {}; }
      const isArcana = action && action.type === 'arcana';
      if (p.handOver && !isArcana) return { error: 'La mano ha terminado.' };
      if (p.playerId && p.playerId !== YOU && !isArcana) return { error: 'No es tu turno.' };
      if (!isArcana) turnKey = null;
      return apply(YOU, action);
    },
    view: () => makeView(),
    get state() { return st; },
    get handNo() { return handNo; },
    destroy() { dead = true; clear(); },
  };
}
