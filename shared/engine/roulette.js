// Motor de la Ruleta europea multijugador «La Rueda del Destino». Misma API que blackjack.js / holdem.js, así que sirve
// tal cual a server/rooms.js y al modo offline. (En Supabase la base de datos es la autoridad: ver schema.sql §12;
// el adaptador del navegador construye vistas con esta MISMA forma.) Estado 100% serializable. Sin dependencias de Node.
//
// Ronda: 'betting' (plazo común; cada jugador pone fichas y confirma «Listo»; si todos confirman el plazo se acorta a READY_MS)
//   → el motor sortea el número con el `rng` de la sala (CSPRNG) y liquida → 'spin' («No va más» + giro, solo animación)
//   → 'payout' (fin de ronda; la sala espera PAYOUT_MS antes de abrir la siguiente).
// Los pagos se aplican al sortear (así quien se levanta durante el giro cobra lo suyo): la vista lleva `result` por jugador
// para que el cliente enseñe el saldo «de antes» hasta que la bola caiga.
//
// Extensiones respecto a los otros motores (la sala las usa si existen):
//   pending().wakeAt / .turnMs · advance(state, rng, now) · idleRounds(state, id) · BETWEEN_MS
import { POCKETS, WHEEL_ORDER, colorOf, COLOR_ES, tableConfig, validateBets, settleSummary, HISTORY_MAX, READY_MS, PAYOUT_MS, SPIN_MS } from '../roulette.js';

export const MODE = 'roulette';
export const IDLE_KICK_ROUNDS = 8;
/** Espera entre el fin de la ronda y la apertura de la siguiente (la usa server/rooms.js en vez de BETWEEN_HANDS_MS). */
export const BETWEEN_MS = PAYOUT_MS;

const clone = (s) => structuredClone(s);
const byId = (S, id) => S.players.find((p) => p.id === id);
const nm = (p) => (p ? p.name || p.id : '?');
const total = (p) => p.bets.reduce((t, b) => t + b.amount, 0);
const fmtN = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

function emitter(S) {
  const events = [];
  const E = (type, text, extra) => {
    events.push({ type, text: text || '', ...(extra || {}) });
    if (text) { S.log.push(text); if (S.log.length > 40) S.log.splice(0, S.log.length - 40); }
  };
  return { events, E };
}

const mkPlayer = (p) => ({
  id: String(p.id), name: p.name || String(p.id), avatarUrl: p.avatarUrl || null, chips: Math.max(0, Math.floor(Number(p.chips) || 0)),
  bot: false, bets: [], ready: false, last: [], result: null, idle: 0,
});

export function createGame({ players = [], config = {}, seed = 1 } = {}) {
  return {
    mode: MODE, config: tableConfig(config.unit ?? config.base, config), seed, handNo: 0, phase: 'idle',
    players: players.map(mkPlayer), history: [], number: null, spin: null, until: null, skipped: false, log: [], deadline: null,
  };
}

export function addPlayer(state, p) {
  const S = clone(state);
  if (!byId(S, String(p.id))) S.players.push(mkPlayer(p));
  return S;
}

export function removePlayer(state, id) {
  const S = clone(state);
  S.players = S.players.filter((p) => p.id !== String(id));
  return S;
}

export function startHand(state, rng, now = Date.now()) {
  const S = clone(state);
  const { events, E } = emitter(S);
  S.handNo += 1;
  S.phase = 'betting';
  S.number = null; S.spin = null; S.skipped = false;
  S.until = now + S.config.bettingMs;
  for (const p of S.players) { p.bets = []; p.ready = false; p.result = null; }
  E('round', `Ronda ${S.handNo}: hagan sus apuestas.`, { round: S.handNo });
  return { state: S, events };
}

/** Cierra las apuestas: sortea, liquida y pasa a 'spin' (o salta la ronda si nadie apostó). */
function lock(S, rng, now, E) {
  const bettors = S.players.filter((p) => p.bets.length);
  for (const p of S.players) p.idle = p.bets.length ? 0 : p.idle + 1;
  if (!bettors.length) {
    S.phase = 'payout'; S.skipped = true; S.until = null;
    E('idle', 'Nadie ha apostado: se salta la ronda.');
    return;
  }
  const r = typeof rng === 'function' ? rng : Math.random;
  const number = Math.min(POCKETS - 1, Math.floor(r() * POCKETS));
  S.number = number;
  S.spin = { seed: Math.floor(r() * 2 ** 31), ms: S.config.spinMs, number, startedAt: now };
  S.phase = 'spin';
  S.until = now + S.config.spinMs;
  S.history.unshift(number);
  if (S.history.length > (S.config.history || HISTORY_MAX)) S.history.length = S.config.history || HISTORY_MAX;
  for (const p of S.players) {
    if (!p.bets.length) continue;
    const res = settleSummary(p.bets, number);
    p.chips = p.chips - res.stake + res.payout;
    p.result = res;
    p.last = p.bets.map((b) => ({ kind: b.kind, nums: b.nums.slice(), amount: b.amount }));
  }
  E('nomore', 'No va más.');
  E('spin', `La bola cae en el ${number} ${COLOR_ES[colorOf(number)]}.`, { number, color: colorOf(number), round: S.handNo, seed: S.spin.seed });
}

export function applyAction(state, playerId, action, rng, now = Date.now()) {
  if (!action || typeof action !== 'object') return { error: 'Acción no válida' };
  const S = clone(state);
  const p = byId(S, String(playerId));
  if (!p) return { error: 'No estás en la mesa' };
  if (S.phase !== 'betting') return { error: 'Las apuestas están cerradas' };
  const { events, E } = emitter(S);
  if (p.ready) return { error: 'Ya has confirmado tus apuestas' };
  if (action.type === 'bets') {
    const v = validateBets(action.bets, { ...S.config, chips: p.chips });
    if (!v.ok) return { error: v.error };
    p.bets = v.bets;
    E('bets', '', { player: p.id, total: v.total });
    if (action.ready === true) p.ready = true;
  } else if (action.type === 'confirm') {
    p.ready = true;
  } else return { error: 'Acción no válida' };
  if (p.ready) E('ready', '', { player: p.id });
  // Todos listos: el plazo se acorta (no se cierra en seco, para que se vea la cuenta atrás y el «No va más»).
  if (p.ready && S.players.every((x) => x.ready)) S.until = Math.min(S.until, now + (S.config.readyMs ?? READY_MS));
  return { state: S, events };
}

/** Fases con reloj: vence el plazo de apuestas (→ sorteo) o termina el giro (→ payout). */
export function advance(state, rng, now = Date.now()) {
  const S = clone(state);
  const { events, E } = emitter(S);
  if (S.phase === 'betting' && S.until != null && now >= S.until - 5) {
    for (const p of S.players) p.ready = true;
    lock(S, rng, now, E);
  } else if (S.phase === 'spin' && now >= S.until - 5) {
    S.phase = 'payout'; S.until = null;
    const wins = S.players.filter((p) => p.result && p.result.net > 0).sort((a, b) => b.result.net - a.result.net);
    for (const p of wins) E('win', `${nm(p)} gana ${fmtN(p.result.net)} Óbolos.`, { player: p.id, amount: p.result.net, payout: p.result.payout, stake: p.result.stake, number: S.number });
    if (!wins.length && S.players.some((p) => p.result)) E('house', 'La casa se lleva la ronda.');
  }
  return { state: S, events };
}

export function pending(state) {
  const S = state;
  if (S.phase === 'betting') {
    const all = S.players.length > 0 && S.players.every((p) => p.ready);
    // Con todos listos ya no hay actores: la sala duerme hasta `wakeAt` y llama a advance().
    return { playerId: null, phase: 'betting', handOver: false, waiting: all ? [] : S.players.filter((p) => !p.ready).map((p) => p.id), turnMs: S.config.bettingMs, wakeAt: S.until };
  }
  if (S.phase === 'spin') return { playerId: null, phase: 'spin', handOver: false, waiting: [], wakeAt: S.until };
  return { playerId: null, phase: S.phase, handOver: true, waiting: [] };
}

export const timeoutAction = () => ({ type: 'confirm' });
export const botAction = () => null;
export const idleRounds = (state, id) => byId(state, String(id))?.idle ?? 0;

export function legal(state, playerId) {
  const p = byId(state, String(playerId));
  const open = !!p && state.phase === 'betting' && !p.ready;
  return { bet: open, confirm: open, clear: open };
}

/** Frecuencia de cada número en el historial (solo para el panel informativo, con su aviso). */
export function frequencies(history) {
  const counts = new Array(POCKETS).fill(0);
  for (const n of history || []) if (n >= 0 && n < POCKETS) counts[n]++;
  return counts;
}

export function view(state, playerId) {
  const S = state;
  const me = byId(S, String(playerId));
  const revealed = S.phase === 'spin' || S.phase === 'payout';
  const players = S.players.map((p) => ({
    id: p.id, name: p.name, avatarUrl: p.avatarUrl, chips: p.chips, bet: total(p), bets: p.bets.map((b) => ({ kind: b.kind, nums: b.nums.slice(), amount: b.amount })), ready: p.ready,
    bot: false, ether: 0, arcanaUsed: [], lastAction: null, idle: p.idle, result: revealed && p.result ? p.result : null,
  }));
  return {
    mode: MODE, phase: S.phase, handNo: S.handNo, omen: null, turn: null, deadline: S.phase === 'betting' ? S.until : null,
    until: S.until, config: S.config, log: S.log.slice(-30), history: S.history.slice(), skipped: !!S.skipped,
    number: revealed ? S.number : null, spin: revealed ? S.spin : null, wheel: WHEEL_ORDER,
    players,
    winners: S.phase === 'payout' ? players.filter((p) => p.result && p.result.net > 0).map((p) => ({ id: p.id, amount: p.result.net, payout: p.result.payout })) : null,
    you: me ? {
      id: me.id, ether: 0, arcana: [], chips: me.chips, bets: me.bets.map((b) => ({ kind: b.kind, nums: b.nums.slice(), amount: b.amount })),
      last: me.last.map((b) => ({ kind: b.kind, nums: b.nums.slice(), amount: b.amount })), ready: me.ready, legal: legal(S, me.id),
    } : null,
  };
}

export { SPIN_MS };
