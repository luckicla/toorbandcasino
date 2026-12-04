// Ruleta offline («mesa de práctica»): el MISMO motor que usa el servidor (shared/engine/roulette.js) corriendo en el navegador,
// con unos jugadores simulados que apuestan para que la mesa se sienta viva. Sin DOM: se prueba en Node.
// Moneda ficticia: las fichas de práctica no tocan tu saldo.
import { STAKE_UNITS, allInsideBets, ALL_OUTSIDE, parseSpot, validateBets, expandSeries } from '../../shared/roulette.js';

export const YOU = 'you';
export const PRACTICE_CHIPS = 100; // veces la ficha mínima
const GHOSTS = ['La Viuda de Ceniza', 'El Barquero', 'Madame Umbra', 'El Cuervo Coronado', 'Sor Medianoche', 'La Sibila de Sal'];
const clone = (x) => JSON.parse(JSON.stringify(x));

/**
 * @param {object} o  { engine, stakes:'low'|'mid'|'high', youName, youAvatar, onView(view), onEvents(events), onChat(msg), rng, timers, now, ghosts }
 */
export function createRouletteOffline(o) {
  const engine = o.engine;
  const rng = o.rng || Math.random;
  const now = o.now || (() => Date.now());
  const T = o.timers || { setTimeout: (...a) => setTimeout(...a), clearTimeout: (...a) => clearTimeout(...a) };
  const unit = STAKE_UNITS[o.stakes] || STAKE_UNITS.low;
  const practice = unit * PRACTICE_CHIPS;
  const ghostCount = Math.min(GHOSTS.length, Math.max(0, o.ghosts ?? 3));
  const names = GHOSTS.slice().sort(() => rng() - 0.5).slice(0, ghostCount);
  const players = [{ id: YOU, name: o.youName || 'Tú', avatarUrl: o.youAvatar || null, chips: practice }];
  names.forEach((n, i) => players.push({ id: 'ghost' + (i + 1), name: n, avatarUrl: null, chips: practice }));
  let st = engine.createGame({ players, config: { unit }, seed: Math.floor(rng() * 2 ** 31) });
  let dead = false, timer = null, ghostTimers = [], started = false;
  const clear = () => { if (timer != null) T.clearTimeout(timer); timer = null; };
  const clearGhosts = () => { for (const t of ghostTimers) T.clearTimeout(t); ghostTimers = []; };

  const makeView = () => { const v = engine.view(st, YOU); v.serverNow = now(); return v; };
  function push(events) {
    if (dead) return;
    try { o.onView?.(makeView()); } catch (e) { console.error(e); }
    if (events?.length) { try { o.onEvents?.(events); } catch (e) { console.error(e); } }
  }

  /** Apuestas de un jugador simulado: un par de apuestas exteriores y a veces algún pleno o caballo. */
  function ghostBets(p) {
    const pool = [];
    const cfg = st.config;
    const outs = ALL_OUTSIDE.slice();
    const k = 1 + Math.floor(rng() * 3);
    for (let i = 0; i < k; i++) { const key = outs.splice(Math.floor(rng() * outs.length), 1)[0]; const s = parseSpot(key); pool.push({ kind: s.kind, nums: s.nums, amount: unit * (1 + Math.floor(rng() * 5)) }); }
    const ins = allInsideBets();
    const j = Math.floor(rng() * 4);
    for (let i = 0; i < j; i++) { const b = ins[Math.floor(rng() * ins.length)]; pool.push({ kind: b.kind, nums: b.nums, amount: unit * (1 + Math.floor(rng() * 2)) }); }
    if (rng() < 0.12) pool.push(...expandSeries(rng() < 0.5 ? 'voisins' : 'tiers', unit));
    const v = validateBets(pool, { ...cfg, chips: p.chips });
    return v.ok ? v.bets : [];
  }

  function scheduleGhosts() {
    clearGhosts();
    const total = st.config.bettingMs;
    for (const p of st.players) {
      if (p.id === YOU) continue;
      const at = 1500 + rng() * Math.max(2000, total - 9000);
      ghostTimers.push(T.setTimeout(() => {
        if (dead || st.phase !== 'betting') return;
        const cur = st.players.find((x) => x.id === p.id);
        if (!cur || cur.ready || cur.chips < unit) return;
        const bets = ghostBets(cur);
        if (!bets.length) return;
        const r = engine.applyAction(st, p.id, { type: 'bets', bets, ready: rng() < 0.6 }, rng, now());
        if (r.error) return;
        st = r.state; afterChange(r.events);
      }, at));
    }
  }

  function wake() {
    clear();
    const p = engine.pending(st);
    if (p.handOver) { timer = T.setTimeout(nextRound, Math.max(0, (engine.BETWEEN_MS ?? 5000) - (st.config.spinMs && 0))); return; }
    if (p.wakeAt != null) timer = T.setTimeout(tick, Math.max(0, p.wakeAt - now()) + 5);
  }
  function tick() {
    if (dead) return;
    const r = engine.advance(st, rng, now());
    st = r.state; push(r.events); wake();
  }
  function afterChange(events) { push(events); wake(); }

  function refill() {
    const evs = [];
    for (const p of st.players) {
      if (p.chips >= unit) continue;
      st = engine.removePlayer(st, p.id);
      st = engine.addPlayer(st, { id: p.id, name: p.name, avatarUrl: p.avatarUrl, chips: practice });
      evs.push({ type: 'info', text: p.id === YOU ? 'Tus fichas de práctica se han repuesto.' : `${p.name} vuelve a la mesa con fichas nuevas.` });
    }
    return evs;
  }
  function nextRound() {
    if (dead) return;
    clear();
    let evs = [];
    try { evs = refill(); } catch (e) { console.error(e); }
    const r = engine.startHand(st, rng, now());
    st = r.state;
    scheduleGhosts();
    push([...evs, ...(r.events || [])]);
    wake();
  }

  return {
    start() { if (started) return; started = true; nextRound(); },
    act(action) {
      if (!started || dead) return { error: 'La mesa no ha empezado.' };
      const r = engine.applyAction(st, YOU, action, rng, now());
      if (r.error) return { error: r.error };
      st = r.state; afterChange(r.events);
      return {};
    },
    view: makeView,
    get state() { return st; },
    destroy() { dead = true; clear(); clearGhosts(); },
  };
}
