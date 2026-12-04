// Salas de juego: ciclo de manos, bots, buy-in, chat y presencia. Moneda ficticia (Óbolos).
import { randomBytes, randomInt } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { q, tx, addXp } from './db.js';
import { HttpError } from './http.js';
import * as ws from './ws.js';
import { ARCANA } from '../shared/arcana.js';
import { REVEALS, normReveal } from '../shared/engine/cards.js';
import { loadoutWithLevels, listOwnedDecks, getEquippedDeck } from './shop.js';
import { DECKS } from '../shared/decks.js';
import { toPublic, userById, cleanText } from './users.js';
import { STAKE_UNITS } from '../shared/roulette.js';
import { recordRound } from './roulette.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE_DIR = process.env.ENGINE_DIR ? path.resolve(process.env.ENGINE_DIR) : path.join(ROOT, 'shared', 'engine');

export const TURN_MS = 25_000;
export const BETWEEN_HANDS_MS = 4_000;
export const GRACE_MS = Number(process.env.DISCONNECT_GRACE_MS) || 60_000;
const IDLE_ROOM_MS = 60_000;
const MAX_ROOMS = 300;
const MAX_ROOMS_PER_USER = 3;
const BOT_DELAY = [800, 1600];
const MAX_CHAT = 200;
const MAX_TIMEOUTS = 3;
const IDLE_KICK_ROUNDS = 8; // ruleta: rondas seguidas sin apostar antes de retirar a alguien
/** Sala de espera al entrar el primer humano (TBC_LOBBY_MS=0 la desactiva; se lee en cada uso para las pruebas). */
export const LOBBY_MS = 10_000;
const lobbyMs = () => { const v = process.env.TBC_LOBBY_MS; const n = v === undefined || v === '' ? LOBBY_MS : Number(v); return Number.isFinite(n) ? Math.max(0, n) : LOBBY_MS; };

const STAKES = {
  blackjack: { low: { minBet: 10, maxBet: 100 }, mid: { minBet: 50, maxBet: 500 }, high: { minBet: 250, maxBet: 2500 } },
  holdem: { low: { smallBlind: 5, bigBlind: 10 }, mid: { smallBlind: 25, bigBlind: 50 }, high: { smallBlind: 125, bigBlind: 250 } },
  roulette: { low: { unit: STAKE_UNITS.low }, mid: { unit: STAKE_UNITS.mid }, high: { unit: STAKE_UNITS.high } }, // unit = ficha mínima
};
const LIMITS = { blackjack: [1, 6], holdem: [2, 9], roulette: [1, 8] };
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin I, O, 0, 1
const BOT_NAMES = ['Sibila', 'Cagliostro', 'Hécate', 'Paracelso', 'Morgana', 'Nostradamus', 'Circe', 'Zoroastro', 'Mefisto', 'Selene'];

const DECKS_BY_ID = Object.fromEntries(DECKS.map((d) => [d.id, d]));
const rooms = new Map(); // id -> room
const byCode = new Map();
const userRoom = new Map(); // userId -> room
const chatState = new Map(); // userId -> {times:[], last, lastAt}
let sweeper = null;

export const roomIdOf = (userId) => userRoom.get(userId)?.id ?? null;
ws.setRoomLookup(roomIdOf);

const rng = () => randomInt(0, 2 ** 40) / 2 ** 40;
const rand = (a, b) => a + Math.floor(rng() * (b - a + 1));

// --- motores ---
const engines = new Map();
export async function getEngine(mode) {
  if (mode !== 'blackjack' && mode !== 'holdem' && mode !== 'roulette') throw new HttpError(400, 'Modo de juego no válido');
  if (engines.has(mode)) return engines.get(mode);
  let mod;
  try { mod = await import(pathToFileURL(path.join(ENGINE_DIR, `${mode}.js`)).href); }
  catch (e) { console.error('No se pudo cargar el motor', mode, e.message); throw new HttpError(503, 'Motor de juego no disponible'); }
  for (const fn of ['createGame', 'startHand', 'applyAction', 'timeoutAction', 'botAction', 'view', 'addPlayer', 'removePlayer', 'pending']) {
    if (typeof mod[fn] !== 'function') throw new HttpError(503, 'Motor de juego incompleto');
  }
  engines.set(mode, mod);
  return mod;
}

// --- utilidades de sala ---
function genCode() {
  for (let i = 0; i < 50; i++) {
    let c = '';
    for (let j = 0; j < 6; j++) c += CODE_CHARS[randomInt(CODE_CHARS.length)];
    if (!byCode.has(c)) return c;
  }
  throw new HttpError(503, 'No se pudo generar un código de sala');
}

const buyInOf = (room) => (room.mode === 'roulette' ? room.config.unit : room.mode === 'blackjack' ? room.config.minBet : room.config.bigBlind) * 100;
const minChips = (room) => (room.mode === 'roulette' ? room.config.unit : room.mode === 'blackjack' ? room.config.minBet : 1);
const minPlayers = (room) => (room.mode === 'holdem' ? 2 : 1);
const humanCount = (room) => room.seats.size;
const seatCount = (room) => room.seats.size + room.botIds.size;

export function summary(room, { withCode = false } = {}) {
  const s = {
    id: room.id, name: room.name, mode: room.mode, private: room.private,
    players: seatCount(room), maxPlayers: room.maxPlayers, stakes: room.stakes, reveal: room.reveal, omen: !!room.omen, deck: room.deck,
  };
  if (withCode) s.code = room.code;
  return s;
}

function roomMessage(room) {
  const players = [];
  for (const [uid, seat] of room.seats) players.push({ ...seat.pub, id: String(uid) });
  for (const [id, b] of room.botIds) players.push({ username: b.name, displayName: b.name, bio: '', avatarUrl: null, level: 1, id, bot: true });
  const lobby = room.lobby ? { until: room.lobby.until, serverNow: Date.now(), ready: [...room.lobby.ready].map(String) } : null;
  return { t: 'room', room: { ...summary(room), players, lobby } };
}

export const listPublic = () => [...rooms.values()].filter((r) => !r.private && !r.closed).map((r) => summary(r));
export function summaryByCode(code) {
  if (typeof code !== 'string') return null;
  const r = byCode.get(code.toUpperCase().slice(0, 8));
  return r && !r.closed ? summary(r) : null;
}

/** Baraja de la sala: {id, exotic}. Sin indicar, la equipada del creador; indicada, debe poseerla (la exótica solo si posee la exótica). */
function resolveRoomDeck(userId, given) {
  if (given == null) return getEquippedDeck(userId);
  if (typeof given !== 'object' || typeof given.id !== 'string' || (given.exotic !== undefined && typeof given.exotic !== 'boolean')) throw new HttpError(400, 'Baraja no válida');
  if (!DECKS_BY_ID[given.id]) throw new HttpError(400, 'Baraja desconocida');
  const exotic = given.exotic === true;
  if (!listOwnedDecks(userId).some((d) => d.id === given.id && d.exotic === exotic)) throw new HttpError(403, exotic ? 'No posees esa baraja exótica' : 'No posees esa baraja');
  return { id: given.id, exotic };
}

export async function createRoom(user, opts) {
  const o = opts || {};
  const mode = o.mode;
  await getEngine(mode);
  if (typeof o.stakes !== 'string' || !Object.hasOwn(STAKES[mode], o.stakes)) throw new HttpError(400, 'Apuestas no válidas');
  const [lo, hi] = LIMITS[mode];
  const maxPlayers = o.maxPlayers === undefined ? hi : o.maxPlayers;
  if (!Number.isInteger(maxPlayers) || maxPlayers < lo || maxPlayers > hi) throw new HttpError(400, `Jugadores: entre ${lo} y ${hi}`);
  if (o.private !== undefined && typeof o.private !== 'boolean') throw new HttpError(400, 'Dato "private" no válido');
  if (o.bots !== undefined && typeof o.bots !== 'boolean') throw new HttpError(400, 'Dato "bots" no válido');
  if (o.reveal != null && !REVEALS.includes(o.reveal)) throw new HttpError(400, 'Cartas visibles no válidas (none, one o all)');
  if (o.omen !== undefined && typeof o.omen !== 'boolean') throw new HttpError(400, 'Dato "omen" no válido');
  const reveal = normReveal(mode, o.reveal);
  const omen = o.omen === true;
  const deck = resolveRoomDeck(user.id, o.deck);
  const code = genCode();
  const name = typeof o.name === 'string' ? cleanText(o.name).slice(0, 32) : '';
  if (rooms.size >= MAX_ROOMS) throw new HttpError(503, 'Demasiadas salas abiertas. Inténtalo más tarde.');
  let mine = 0;
  for (const r of rooms.values()) if (r.creatorId === user.id) mine++;
  if (mine >= MAX_ROOMS_PER_USER) throw new HttpError(429, 'Ya tienes demasiadas salas abiertas');
  const room = {
    id: randomBytes(6).toString('hex'), code, name: name || `Mesa ${code}`, mode, private: !!o.private,
    maxPlayers, stakes: o.stakes, bots: o.bots === true && mode !== 'roulette', reveal, omen, deck,
    creatorId: user.id, createdAt: Date.now(), config: { ...STAKES[mode][o.stakes], reveal, omen },
    engine: await getEngine(mode), state: null,
    seats: new Map(), botIds: new Map(), botSeq: 0,
    inHand: false, handEnded: false, waiting: false, lobby: null, timer: null, turn: null, handHumans: new Set(), stuck: 0, closed: false,
  };
  rooms.set(room.id, room);
  byCode.set(room.code, room);
  ensureSweeper();
  return summary(room, { withCode: true });
}

// --- estado/vista ---
function safeView(room, id) {
  try { return room.engine.view(room.state, id); } catch (e) { console.error('view', e.message); return null; }
}

function chipsOf(room, uid) {
  if (!room.state) return 0;
  const v = safeView(room, String(uid));
  const p = v?.players?.find((x) => x.id === String(uid));
  return p && Number.isFinite(p.chips) ? Math.max(0, Math.floor(p.chips)) : null;
}

function sendView(room, uid) {
  const v = safeView(room, String(uid));
  if (!v) return;
  const out = { ...v, deadline: room.turn ? room.turn.deadline : null, serverNow: Date.now() };
  ws.sendToUser(uid, { t: 'state', view: out });
}

function broadcast(room, events) {
  if (!room.state) return;
  for (const uid of room.seats.keys()) {
    if (events && events.length) ws.sendToUser(uid, { t: 'events', events });
    sendView(room, uid);
  }
}

function broadcastRoom(room) {
  const m = roomMessage(room);
  for (const uid of room.seats.keys()) ws.sendToUser(uid, m);
}

function clearTimer(room) { if (room.timer) { clearTimeout(room.timer); room.timer = null; } }

// --- ciclo de la mano ---
function botProfile(room) {
  room.botSeq++;
  const id = `bot${room.botSeq}`;
  const used = new Set([...room.botIds.values()].map((b) => b.name));
  const free = BOT_NAMES.filter((n) => !used.has(n));
  const name = (free.length ? free : BOT_NAMES)[randomInt((free.length ? free : BOT_NAMES).length)];
  const pool = [...ARCANA];
  const arcana = [];
  for (let i = 0; i < 2 && pool.length; i++) arcana.push({ id: pool.splice(randomInt(pool.length), 1)[0].id, level: 1 });
  return { id, name, arcana };
}

function addBot(room) {
  const b = botProfile(room);
  room.botIds.set(b.id, { name: b.name });
  const p = { id: b.id, name: b.name, avatarUrl: null, chips: buyInOf(room), arcana: b.arcana, bot: true };
  if (!room.state) return p; // se incluirá en createGame
  room.state = room.engine.addPlayer(room.state, p);
  return p;
}

function removeBot(room, id) {
  room.botIds.delete(id);
  if (room.state) room.state = room.engine.removePlayer(room.state, id);
}

function syncBots(room) {
  if (!room.bots || !room.state) return;
  // Bots sin fichas se sustituyen por otros nuevos.
  const anyHuman = [...room.seats.keys()][0];
  const v = anyHuman != null ? safeView(room, String(anyHuman)) : null;
  if (v) {
    for (const id of [...room.botIds.keys()]) {
      const p = v.players.find((x) => x.id === id);
      if (!p || p.chips < minChips(room)) removeBot(room, id);
    }
  }
  const target = Math.min(room.maxPlayers, 4);
  while (seatCount(room) < target) addBot(room);
  while (seatCount(room) > room.maxPlayers && room.botIds.size) removeBot(room, room.botIds.keys().next().value);
}

function openLobby(room) {
  const ms = lobbyMs();
  if (ms <= 0 || room.lobby || room.mode === 'roulette') return; // la ruleta gira sin parar: se entra y se apuesta en cualquier momento
  room.lobby = { until: Date.now() + ms, ready: new Set(), timer: setTimeout(() => endLobby(room), ms) };
}

function endLobby(room) {
  const l = room.lobby;
  if (!l) return;
  clearTimeout(l.timer);
  room.lobby = null;
  if (room.closed) return;
  broadcastRoom(room);
  if (!room.inHand) { if (room.state) broadcast(room, []); ensureCycle(room); }
}

/** Todos los humanos sentados están listos: la mano empieza ya. */
function checkLobbyReady(room) {
  if (!room.lobby || !room.seats.size) return;
  for (const uid of room.seats.keys()) if (!room.lobby.ready.has(uid)) return;
  endLobby(room);
}

function ready(conn) {
  const room = userRoom.get(conn.userId);
  if (!room) return conn.send({ t: 'error', error: 'No estás en una sala' });
  if (!room.lobby || room.lobby.ready.has(conn.userId)) return; // sin espera (mano en marcha): se ignora
  room.lobby.ready.add(conn.userId);
  broadcastRoom(room);
  checkLobbyReady(room);
}

function ensureCycle(room) {
  if (room.closed || room.inHand || room.timer || room.lobby || !room.state) return;
  room.waiting = false;
  room.timer = setTimeout(() => startHandNow(room), 1500);
}

function startHandNow(room) {
  room.timer = null;
  if (room.closed || !room.state || room.lobby) return;
  try {
    // Humanos sin fichas suficientes salen de la mesa.
    for (const uid of [...room.seats.keys()]) {
      const c = chipsOf(room, uid);
      if (c !== null && c < minChips(room)) leaveSeat(room, uid, 'busted');
    }
    if (room.closed) return;
    syncBots(room);
    const v = safeView(room, String([...room.seats.keys()][0]));
    const active = v ? v.players.filter((p) => p.chips >= minChips(room)).length : 0;
    if (active < minPlayers(room)) { room.waiting = true; broadcast(room, []); return; }
    room.handHumans = new Set([...room.seats.keys()].filter((uid) => (chipsOf(room, uid) ?? 0) >= minChips(room)));
    const r = room.engine.startHand(room.state, rng);
    if (r?.error) throw new Error(r.error);
    room.state = r.state;
    room.inHand = true;
    room.handEnded = false;
    room.turn = null;
    room.stuck = 0;
    commit(room, r.events || []);
  } catch (e) {
    console.error(`[sala ${room.id}] startHand falló:`, e.message);
    room.failures = (room.failures || 0) + 1;
    if (room.failures >= 3) { closeRoom(room, 'error'); return; }
    room.timer = setTimeout(() => startHandNow(room), BETWEEN_HANDS_MS);
  }
}

function safePending(room) {
  try { return room.engine.pending(room.state); } catch (e) { console.error('pending', e.message); return null; }
}

/** Quién debe actuar ahora: en apuestas de Blackjack pueden ser varios a la vez. */
function actorsOf(p) {
  if (p.phase === 'betting' && Array.isArray(p.waiting) && p.waiting.length) return p.waiting.map(String);
  return p.playerId != null ? [String(p.playerId)] : [];
}

/** Tras cualquier cambio de estado: fija el turno, difunde y arma el siguiente temporizador. */
function commit(room, events) {
  if (room.closed) return;
  clearTimer(room);
  const p = safePending(room);
  if (!p) { closeRoom(room, 'error'); return; }
  if (p.handOver) {
    room.turn = null;
    room.state.deadline = null;
    broadcast(room, events);
    if (!room.handEnded) finishHand(room);
    return;
  }
  const actors = actorsOf(p);
  if (actors.length) {
    // En la fase de apuestas el plazo es común a la fase (no se reinicia por jugador).
    const key = p.phase === 'betting' ? 'betting' : actors[0];
    const t = room.turn;
    if (!t || t.actor !== key || t.phase !== p.phase || t.forceReset) {
      room.turn = { actor: key, phase: p.phase, deadline: Date.now() + (p.turnMs || TURN_MS), forceReset: false };
    }
  } else room.turn = null;
  room.state.deadline = room.turn ? room.turn.deadline : null; // el motor lo expone en la vista
  broadcast(room, events);
  arm(room, actors, p);
}

/** Ruleta: fases sin actor (giro de la bola) que avanzan con reloj: el motor las cierra con advance(). */
function wakeMove(room) {
  room.timer = null;
  if (room.closed || !room.inHand) return;
  let r;
  try { r = room.engine.advance(room.state, rng, Date.now()); } catch (e) { console.error('advance', e.message); r = null; }
  if (!r || r.error || !r.state) { room.timer = setTimeout(() => commit(room, []), 1000); return; }
  room.state = r.state;
  commit(room, r.events || []);
}

function arm(room, actors, p) {
  if (!actors.length && p && p.wakeAt != null && typeof room.engine.advance === 'function') { room.timer = setTimeout(() => wakeMove(room), Math.max(0, p.wakeAt - Date.now())); return; }
  if (!actors.length) { room.timer = setTimeout(() => commit(room, []), 1000); return; }
  const bot = actors.find((id) => room.botIds.has(id));
  if (bot) {
    room.timer = setTimeout(() => botMove(room, bot), rand(BOT_DELAY[0], BOT_DELAY[1]));
    return;
  }
  let wait = Math.max(0, room.turn.deadline - Date.now());
  if (actors.every((id) => !ws.isOnline(Number(id)))) wait = Math.min(wait, 3000); // desconectados: no bloquean la mesa
  room.timer = setTimeout(() => timeoutMove(room, actors), wait);
}

function applyFor(room, actor, action) {
  let r;
  try { r = room.engine.applyAction(room.state, actor, action, rng); }
  catch (e) { console.error('applyAction', e.message); r = { error: 'Acción no válida' }; }
  if (!r || r.error) return { error: (r && r.error) || 'Acción no válida' };
  room.state = r.state;
  if (room.turn && room.turn.actor === actor) room.turn.forceReset = true;
  room.stuck = 0;
  commit(room, r.events || []);
  return {};
}

function stuckKick(room, actor) {
  room.stuck++;
  if (room.stuck < 3) { room.timer = setTimeout(() => commit(room, []), 500); return; }
  room.stuck = 0;
  console.error(`[sala ${room.id}] el jugador ${actor} bloquea la mesa; se retira`);
  if (room.botIds.has(actor)) { removeBot(room, actor); commit(room, []); }
  else leaveSeat(room, Number(actor), 'kicked');
}

function botMove(room, actor) {
  room.timer = null;
  if (room.closed || !room.inHand) return;
  let action = null;
  try { action = room.engine.botAction(room.state, actor, rng); } catch (e) { console.error('botAction', e.message); }
  if (!action) { try { action = room.engine.timeoutAction(room.state, actor); } catch { action = null; } }
  const r = action ? applyFor(room, actor, action) : { error: 'sin acción' };
  if (r.error) stuckKick(room, actor);
}

function timeoutMove(room, actors) {
  room.timer = null;
  if (room.closed || !room.inHand) return;
  for (const actor of actors) {
    if (room.closed || !room.inHand) return;
    const uid = Number(actor);
    const seat = room.seats.get(uid);
    if (!seat) continue;
    let action = null;
    try { action = room.engine.timeoutAction(room.state, actor); } catch (e) { console.error('timeoutAction', e.message); }
    const r = action ? applyFor(room, actor, action) : { error: 'sin acción' };
    if (r.error) { stuckKick(room, actor); return; }
    // Ruleta: quien mira sin apostar no cuenta como inactivo hasta pasar varias rondas seguidas.
    if (room.mode === 'roulette') { if ((room.engine.idleRounds?.(room.state, actor) ?? 0) < IDLE_KICK_ROUNDS) continue; seat.timeouts = MAX_TIMEOUTS; } else seat.timeouts++;
    if (seat.timeouts >= MAX_TIMEOUTS) {
      ws.sendToUser(uid, { t: 'error', error: 'Te has retirado de la mesa por inactividad' });
      leaveSeat(room, uid, 'afk');
    }
  }
}

function finishHand(room) {
  room.handEnded = true;
  room.inHand = false;
  room.failures = 0;
  try { recordStats(room); } catch (e) { console.error('stats', e.message); }
  for (const uid of room.seats.keys()) {
    const c = chipsOf(room, uid);
    if (c !== null) { room.seats.get(uid).lastChips = c; q('UPDATE seats SET chips = ? WHERE user_id = ?').run(c, uid); }
  }
  clearTimer(room);
  room.timer = setTimeout(() => startHandNow(room), room.engine.BETWEEN_MS || BETWEEN_HANDS_MS);
}

function recordStats(room) {
  const first = [...room.seats.keys()][0];
  if (first === undefined) return;
  const v = safeView(room, String(first));
  if (!v) return;
  const won = new Map(); // uid -> importe ganado
  if (room.mode === 'holdem') {
    for (const w of v.winners || []) if (w && Number(w.amount) > 0) won.set(String(w.id), (won.get(String(w.id)) || 0) + Number(w.amount));
  } else if (room.mode === 'roulette') {
    for (const p of v.players || []) if (p.result && Number(p.result.net) > 0) won.set(String(p.id), Number(p.result.payout));
  } else {
    for (const p of v.players || []) if (p.result && Number(p.result.delta) > 0) won.set(String(p.id), Number(p.result.delta));
  }
  const staked = room.mode === 'roulette' ? new Set((v.players || []).filter((p) => p.result && p.result.stake > 0).map((p) => String(p.id))) : null;
  if (room.mode === 'roulette') { try { recordRound(room.id, v, room.handHumans); } catch (e) { console.error('ruleta', e.message); } }
  tx(() => {
    for (const uid of room.handHumans) {
      const id = String(uid);
      if (staked && !staked.has(id)) continue; // en la ruleta solo cuentan quienes apostaron
      const amount = Math.floor(won.get(id) || 0);
      const win = amount > 0;
      q('INSERT OR IGNORE INTO stats (user_id) VALUES (?)').run(uid);
      q('UPDATE stats SET hands = hands + 1, wins = wins + ?, biggest_pot = MAX(biggest_pot, ?) WHERE user_id = ?')
        .run(win ? 1 : 0, amount, uid);
      addXp(uid, 8 + (win ? 12 : 0));
    }
  });
}

// --- entrada / salida ---
function publicSeat(user) {
  return toPublic(user);
}

function joinRoom(conn, ref) {
  const uid = conn.userId;
  if (typeof ref !== 'string' || !ref || ref.length > 32) return conn.send({ t: 'error', error: 'Sala no válida' });
  const existing = userRoom.get(uid);
  let room = rooms.get(ref) || byCode.get(ref.toUpperCase());
  if (!room || room.closed) return conn.send({ t: 'error', error: 'La sala no existe' });
  if (existing) {
    if (existing !== room) return conn.send({ t: 'error', error: 'Ya estás sentado en otra sala. Sal primero.' });
    attach(room, uid);
    return;
  }
  if (humanCount(room) >= room.maxPlayers) return conn.send({ t: 'error', error: 'La sala está llena' });
  const user = userById(uid);
  // Entrada flexible: hasta 100× la apuesta base, mínimo 20× (para no dejar a nadie fuera con saldo justo).
  const minBuyIn = Math.round(buyInOf(room) / 5);
  const buyIn = Math.min(buyInOf(room), user?.balance ?? 0);
  if (buyIn < minBuyIn) return conn.send({ t: 'error', error: `Necesitas al menos ${minBuyIn} Óbolos para sentarte en esta mesa` });
  let ok = false;
  try {
    ok = tx(() => {
      const r = q('UPDATE users SET balance = balance - ? WHERE id = ? AND balance >= ?').run(buyIn, uid, buyIn);
      if (r.changes !== 1) return false;
      q('INSERT INTO seats (user_id, room_id, buyin, chips, joined_at) VALUES (?, ?, ?, ?, ?)').run(uid, room.id, buyIn, buyIn, Date.now());
      return true;
    });
  } catch (e) { console.error('join', e.message); return conn.send({ t: 'error', error: 'No se pudo entrar en la sala' }); }
  if (!ok) return conn.send({ t: 'error', error: `Necesitas ${buyIn} Óbolos para sentarte en esta mesa` });

  const seat = { userId: uid, pub: publicSeat(user), grace: null, timeouts: 0, lastChips: buyIn };
  const player = {
    id: String(uid), name: user.display_name || user.username, avatarUrl: user.avatar_file ? `/avatars/${user.avatar_file}` : null,
    chips: buyIn, arcana: loadoutWithLevels(uid), bot: false,
  };
  const firstHuman = humanCount(room) === 0 && !room.inHand;
  try {
    if (!room.state) {
      room.seats.set(uid, seat);
      userRoom.set(uid, room);
      const players = [player];
      if (room.bots) {
        const target = Math.min(room.maxPlayers, 4);
        while (players.length < target) players.push(addBot(room));
      }
      room.state = room.engine.createGame({ players, config: { ...room.config }, seed: randomInt(1, 2 ** 31 - 1) });
    } else {
      // Mesa llena de bots: uno cede su sitio.
      if (seatCount(room) >= room.maxPlayers && room.botIds.size) removeBot(room, room.botIds.keys().next().value);
      room.seats.set(uid, seat);
      userRoom.set(uid, room);
      room.state = room.engine.addPlayer(room.state, player);
    }
  } catch (e) {
    console.error(`[sala ${room.id}] no se pudo sentar a ${uid}:`, e.message);
    room.seats.delete(uid); userRoom.delete(uid);
    if (humanCount(room) === 0) { room.state = null; room.botIds.clear(); }
    refund(uid, buyIn);
    return conn.send({ t: 'error', error: 'No se pudo entrar en la sala' });
  }
  if (firstHuman) openLobby(room);
  broadcastRoom(room);
  ws.notifyFriendsOf(uid);
  if (room.inHand) commit(room, []); else { broadcast(room, []); ensureCycle(room); }
}

/** (Re)conecta un usuario sentado: envía sala y estado. */
function attach(room, uid) {
  const seat = room.seats.get(uid);
  if (!seat) return;
  if (seat.grace) { clearTimeout(seat.grace); seat.grace = null; }
  ws.sendToUser(uid, roomMessage(room));
  if (room.state) sendView(room, uid);
  ws.notifyFriendsOf(uid);
}

function refund(uid, chips) {
  const amount = Math.max(0, Math.floor(chips));
  tx(() => {
    if (amount > 0) q('UPDATE users SET balance = balance + ? WHERE id = ?').run(amount, uid);
    q('DELETE FROM seats WHERE user_id = ?').run(uid);
  });
}

function leaveSeat(room, uid, reason) {
  const seat = room.seats.get(uid);
  if (!seat) return;
  if (seat.grace) clearTimeout(seat.grace);
  let chips = chipsOf(room, uid);
  if (chips === null) chips = seat.lastChips;
  if (room.state) {
    try { room.state = room.engine.removePlayer(room.state, String(uid)); } catch (e) { console.error('removePlayer', e.message); }
  }
  room.seats.delete(uid);
  userRoom.delete(uid);
  refund(uid, chips);
  ws.sendToUser(uid, { t: 'left', reason, refunded: chips });
  ws.notifyFriendsOf(uid);
  if (humanCount(room) === 0) { closeRoom(room, 'empty'); return; }
  if (room.lobby) room.lobby.ready.delete(uid);
  broadcastRoom(room);
  if (room.inHand) commit(room, []);
  checkLobbyReady(room);
}

export function leaveUser(uid, reason = 'leave') {
  const room = userRoom.get(uid);
  if (room) leaveSeat(room, uid, reason);
}

function closeRoom(room, reason) {
  if (room.closed) return;
  room.closed = true;
  clearTimer(room);
  if (room.lobby) { clearTimeout(room.lobby.timer); room.lobby = null; }
  for (const uid of [...room.seats.keys()]) {
    const seat = room.seats.get(uid);
    if (seat.grace) clearTimeout(seat.grace);
    const chips = chipsOf(room, uid) ?? seat.lastChips;
    room.seats.delete(uid);
    userRoom.delete(uid);
    refund(uid, chips);
    ws.sendToUser(uid, { t: 'left', reason: reason === 'empty' ? 'closed' : reason, refunded: chips });
    ws.notifyFriendsOf(uid);
  }
  rooms.delete(room.id);
  byCode.delete(room.code);
}

// --- chat ---
function chat(conn, text) {
  const room = userRoom.get(conn.userId);
  if (!room) return conn.send({ t: 'error', error: 'No estás en una sala' });
  if (typeof text !== 'string') return conn.send({ t: 'error', error: 'Mensaje no válido' });
  const clean = cleanText(text).replace(/\s+/g, ' ');
  if (!clean) return;
  if (clean.length > MAX_CHAT) return conn.send({ t: 'error', error: `El mensaje admite hasta ${MAX_CHAT} caracteres` });
  const now = Date.now();
  const st = chatState.get(conn.userId) || { times: [], last: '', lastAt: 0, mutedUntil: 0 };
  chatState.set(conn.userId, st);
  if (now < st.mutedUntil) return conn.send({ t: 'error', error: 'Vas demasiado rápido. Espera un momento.' });
  st.times = st.times.filter((t) => now - t < 10_000);
  if (st.times.length >= 5) { st.mutedUntil = now + 10_000; return conn.send({ t: 'error', error: 'Vas demasiado rápido. Espera un momento.' }); }
  if (clean === st.last && now - st.lastAt < 5_000) return conn.send({ t: 'error', error: 'No repitas el mensaje' });
  st.times.push(now); st.last = clean; st.lastAt = now;
  const msg = { t: 'chat', from: conn.user.username, text: clean, at: now };
  for (const uid of room.seats.keys()) ws.sendToUser(uid, msg);
}

// --- acciones de jugador ---
const ACTION_TYPES = new Set(['bet', 'hit', 'stand', 'double', 'fold', 'check', 'call', 'raise', 'allin', 'arcana', 'bets', 'confirm']);

function sanitizeAction(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a) || typeof a.type !== 'string' || !ACTION_TYPES.has(a.type)) return null;
  const out = { type: a.type };
  if (a.amount !== undefined) {
    if (!Number.isSafeInteger(a.amount) || a.amount < 0 || a.amount > 1e12) return null;
    out.amount = a.amount;
  }
  if (a.type === 'bets') { // ruleta: lista completa de apuestas del jugador (el motor valida casillas, múltiplos y límites)
    if (!Array.isArray(a.bets) || a.bets.length > 160) return null;
    out.bets = [];
    for (const b of a.bets) {
      if (!b || typeof b !== 'object' || typeof b.kind !== 'string' || b.kind.length > 12 || !Number.isSafeInteger(b.amount) || b.amount <= 0 || b.amount > 1e12) return null;
      if (b.nums !== undefined && (!Array.isArray(b.nums) || b.nums.length > 6 || !b.nums.every(Number.isSafeInteger))) return null;
      out.bets.push({ kind: b.kind, nums: b.nums || [], amount: b.amount });
    }
    if (a.ready === true) out.ready = true;
  }
  if (a.type === 'arcana') {
    if (typeof a.id !== 'string' || a.id.length > 40) return null;
    if (a.orientation !== 'upright' && a.orientation !== 'reversed') return null;
    out.id = a.id; out.orientation = a.orientation;
    if (a.target !== undefined && a.target !== null) {
      if (typeof a.target !== 'string' || a.target.length > 40) return null;
      out.target = a.target;
    }
  }
  return out;
}

function act(conn, raw) {
  const room = userRoom.get(conn.userId);
  if (!room || !room.state) return conn.send({ t: 'error', error: 'No estás en una sala' });
  if (!room.inHand) return conn.send({ t: 'error', error: 'No hay mano en curso' });
  const action = sanitizeAction(raw);
  if (!action) return conn.send({ t: 'error', error: 'Acción no válida' });
  const seat = room.seats.get(conn.userId);
  const r = applyFor(room, String(conn.userId), action);
  if (r.error) conn.send({ t: 'error', error: String(r.error).slice(0, 200) });
  else if (seat) seat.timeouts = 0;
}

// --- mensajes WS ---
function onMessage(conn, msg) {
  switch (msg.t) {
    case 'join': return joinRoom(conn, msg.roomId);
    case 'leave': { if (!userRoom.has(conn.userId)) return conn.send({ t: 'error', error: 'No estás en una sala' }); return leaveUser(conn.userId, 'leave'); }
    case 'act': return act(conn, msg.action);
    case 'chat': return chat(conn, msg.text);
    case 'ready': { // ruleta: {t:'ready', ready:true} = «Listo» de la ronda; sin `ready`, el «Estoy listo» de la sala de espera
      if (msg.ready === true && userRoom.get(conn.userId)?.mode === 'roulette') return act(conn, { type: 'confirm' });
      return ready(conn);
    }
    case 'bets': return act(conn, { type: 'bets', bets: msg.bets, ready: msg.ready === true }); // ruleta: reemplaza TODAS tus apuestas
    case 'clear': return act(conn, { type: 'bets', bets: [] });
    default: return conn.send({ t: 'error', error: 'Mensaje desconocido' });
  }
}

function onConnect(conn) {
  conn.send({ t: 'presence', friends: ws.presenceFor(conn.userId) });
  const room = userRoom.get(conn.userId);
  if (room) attach(room, conn.userId);
  else ws.notifyFriendsOf(conn.userId);
}

function onDisconnect(conn) {
  const uid = conn.userId;
  if (ws.isOnline(uid)) return;
  ws.notifyFriendsOf(uid);
  const room = userRoom.get(uid);
  if (!room) return;
  const seat = room.seats.get(uid);
  if (!seat || seat.grace) return;
  seat.grace = setTimeout(() => { seat.grace = null; if (!ws.isOnline(uid)) leaveSeat(room, uid, 'disconnected'); }, GRACE_MS);
  seat.grace.unref?.();
}

ws.setHandlers({ onMessage, onConnect, onDisconnect });

// --- mantenimiento ---
function ensureSweeper() {
  if (sweeper) return;
  sweeper = setInterval(() => {
    const now = Date.now();
    for (const r of [...rooms.values()]) {
      if (humanCount(r) === 0 && now - r.createdAt > IDLE_ROOM_MS) closeRoom(r, 'empty');
    }
    for (const [uid, st] of chatState) if (now - st.lastAt > 60_000 && !userRoom.has(uid)) chatState.delete(uid);
  }, 15_000);
  sweeper.unref();
}

/** Al arrancar: devuelve las fichas de asientos huérfanos (caída del servidor). */
export function recoverSeats() {
  const rows = q('SELECT user_id, chips FROM seats').all();
  tx(() => {
    for (const r of rows) q('UPDATE users SET balance = balance + ? WHERE id = ?').run(Math.max(0, r.chips), r.user_id);
    q('DELETE FROM seats').run();
  });
  return rows.length;
}

/** Apagado ordenado: devuelve las fichas de todas las mesas. */
export function shutdown() {
  for (const r of [...rooms.values()]) closeRoom(r, 'shutdown');
  if (sweeper) { clearInterval(sweeper); sweeper = null; }
}
