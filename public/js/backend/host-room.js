// Bucle de sala que corre en el navegador del anfitrión (port fiel de server/rooms.js).
// Sin DOM ni red propia: todo entra por `deps` (motor, canal, RPC, temporizadores), así se prueba en Node.
//
//   const room = createHostRoom({ room, hostId, engine, arcana, send, rpc, isOnline?, timing?, rng?, onClosed? })
//   room.addPlayer(uid, playerInfo) · room.ready(uid) · room.act(uid, action) · room.chat(uid, text) · room.leave(uid, reason)
//   room.presence(uid, online) · room.close(reason)
//   room.snapshot() / deps.restore / deps.persist(snap|null) / room.resume(): copia de la partida para sobrevivir a un F5 del anfitrión
//
// `send(msg)` recibe los mensajes host→clientes ({t:'state'|'events'|'room'|'chat'|'left'|'closed'|'error', to?, …});
// sin `to` van para todos. Cada mano se guarda con RPC `room_sync` (fichas por usuario + resultados).

export const TURN_MS = 25_000;
export const BETWEEN_HANDS_MS = 4_000;
export const HEARTBEAT_MS = 30_000;
export const GRACE_MS = 60_000;
/** Sala de espera al entrar el primer humano (igual que LOBBY_MS de server/rooms.js). */
export const LOBBY_MS = 10_000;
/** Tiempo que los invitados esperan a un anfitrión que ha perdido la conexión (F5) antes de cerrar la sala. */
export const HOST_RETURN_MS = 30_000;
const START_DELAY_MS = 1_500;
const BOT_DELAY = [800, 1600];
const MAX_CHAT = 200;
const MAX_TIMEOUTS = 3;

export const STAKES = {
  blackjack: { low: { minBet: 10, maxBet: 100 }, mid: { minBet: 50, maxBet: 500 }, high: { minBet: 250, maxBet: 2500 } },
  holdem: { low: { smallBlind: 5, bigBlind: 10 }, mid: { smallBlind: 25, bigBlind: 50 }, high: { smallBlind: 125, bigBlind: 250 } },
};
const BOT_NAMES = ['Sibila', 'Cagliostro', 'Hécate', 'Paracelso', 'Morgana', 'Nostradamus', 'Circe', 'Zoroastro', 'Mefisto', 'Selene'];
const ACTION_TYPES = new Set(['bet', 'hit', 'stand', 'double', 'fold', 'check', 'call', 'raise', 'allin', 'arcana']);
const SNAP_VERSION = 1;
const ENGINE_FNS = ['createGame', 'startHand', 'applyAction', 'timeoutAction', 'botAction', 'view', 'addPlayer', 'removePlayer', 'pending'];

/** Aleatoriedad del navegador (y de Node 20+): [0,1). */
export function defaultRng() {
  const a = new Uint32Array(2);
  globalThis.crypto.getRandomValues(a);
  return (a[0] * 2 ** 21 + (a[1] >>> 11)) / 2 ** 53;
}

const clean = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

export function createHostRoom(deps) {
  const { send: sendRaw, rpc, engine, hostId: hostIdRaw } = deps;
  const hostId = String(hostIdRaw);
  for (const fn of ENGINE_FNS) if (typeof engine?.[fn] !== 'function') throw new Error('Motor de juego incompleto');
  const t = { turnMs: TURN_MS, betweenHandsMs: BETWEEN_HANDS_MS, botDelay: BOT_DELAY, startDelayMs: START_DELAY_MS, graceMs: GRACE_MS, lobbyMs: LOBBY_MS, ...(deps.timing || {}) };
  const rng = deps.rng || defaultRng;
  const rand = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const randInt = (n) => Math.floor(rng() * n);
  const isOnline = deps.isOnline || (() => true);
  const ARCANA = deps.arcana || [];
  const arcanaIds = new Set(ARCANA.map((a) => a.id));
  const info = deps.room;
  const mode = info.mode;
  if (!STAKES[mode]?.[info.stakes]) throw new Error('Apuestas no válidas');
  // Cartas visibles de los rivales (igual que normReveal de shared/engine/cards.js; sin import para poder cargarlo en Node sin /shared/).
  const reveal = ['none', 'one', 'all'].includes(info.reveal) ? info.reveal : (mode === 'holdem' ? 'none' : 'all');

  // Baraja de la sala ({id, exotic}): todos ven las cartas con ella; una sala antigua sin ella usa la de la casa.
  const deck = { id: typeof info.deck?.id === 'string' ? info.deck.id : 'grabado', exotic: info.deck?.exotic === true };

  const room = {
    id: info.id, name: info.name, mode, private: !!info.private, maxPlayers: info.maxPlayers, stakes: info.stakes,
    bots: info.bots === true, reveal, deck, omen: info.omen === true, config: { ...STAKES[mode][info.stakes], reveal, omen: info.omen === true },
    state: null, seats: new Map(), botIds: new Map(), botSeq: 0,
    inHand: false, handEnded: false, waiting: false, lobby: null, timer: null, turn: null, handHumans: new Set(), stuck: 0, closed: false, failures: 0,
  };
  let syncChain = Promise.resolve();
  let restored = false;
  let halted = false;

  const log = (...a) => { try { (deps.log || console.error)('[sala]', ...a); } catch { /* ignore */ } };
  const send = (msg) => { if (halted) return; if (!room.closed || msg.t === 'closed' || msg.t === 'left') try { sendRaw(msg); } catch (e) { log('send', e?.message); } };
  const sendTo = (uid, msg) => { if (!halted) sendRaw({ ...msg, to: String(uid) }); };

  const buyInOf = () => (mode === 'blackjack' ? room.config.minBet : room.config.bigBlind) * 100;
  const minChips = () => (mode === 'blackjack' ? room.config.minBet : 1);
  const minPlayers = () => (mode === 'blackjack' ? 1 : 2);
  const humanCount = () => room.seats.size;
  const seatCount = () => room.seats.size + room.botIds.size;

  function summary() {
    return { id: room.id, name: room.name, mode, private: room.private, players: seatCount(), maxPlayers: room.maxPlayers, stakes: room.stakes, reveal: room.reveal, omen: room.omen, deck: room.deck };
  }
  function roomMessage() {
    const players = [];
    for (const [uid, seat] of room.seats) players.push({ ...seat.pub, id: uid });
    for (const [id, b] of room.botIds) players.push({ username: b.name, displayName: b.name, bio: '', avatarUrl: null, level: 1, id, bot: true });
    const lobby = room.lobby ? { until: room.lobby.until, serverNow: Date.now(), ready: [...room.lobby.ready] } : null;
    return { t: 'room', room: { ...summary(), players, lobby } };
  }

  // --- estado/vista ---
  function safeView(id) {
    try { return engine.view(room.state, id); } catch (e) { log('view', e.message); return null; }
  }
  function chipsOf(uid) {
    if (!room.state) return 0;
    const v = safeView(String(uid));
    const p = v?.players?.find((x) => x.id === String(uid));
    return p && Number.isFinite(p.chips) ? Math.max(0, Math.floor(p.chips)) : null;
  }
  function sendView(uid) {
    const v = safeView(String(uid));
    if (!v) return;
    sendTo(uid, { t: 'state', view: { ...v, deadline: room.turn ? room.turn.deadline : null, serverNow: Date.now() } });
  }
  function broadcast(events) {
    if (!room.state) return;
    if (events && events.length) send({ t: 'events', events });
    for (const uid of room.seats.keys()) sendView(uid);
  }
  const broadcastRoom = () => send(roomMessage());
  function clearTimer() { if (room.timer) { clearTimeout(room.timer); room.timer = null; } }

  // --- copia local de la partida (sobrevive a un F5 del anfitrión; ver supabase-socket.js) ---
  function snapshot() {
    const now = Date.now();
    return {
      v: SNAP_VERSION, roomId: room.id, hostId, mode, stakes: room.stakes, savedAt: now,
      state: room.state, botSeq: room.botSeq, bots: [...room.botIds].map(([id, b]) => [id, b.name]),
      seats: [...room.seats].map(([uid, s]) => ({ uid, pub: s.pub, timeouts: s.timeouts, lastChips: s.lastChips })),
      inHand: room.inHand, handEnded: room.handEnded, waiting: room.waiting, failures: room.failures, handHumans: [...room.handHumans],
      // el plazo del turno se guarda como tiempo restante: mientras el anfitrión no está, el reloj está parado
      turn: room.turn ? { actor: room.turn.actor, phase: room.turn.phase, remainingMs: Math.max(0, room.turn.deadline - now) } : null,
    };
  }
  /** Guarda la copia (deps.persist la escribe en sessionStorage/localStorage). Nunca rompe la sala. */
  function save() {
    if (!deps.persist || room.closed || halted || !room.state) return;
    try { deps.persist(snapshot()); } catch (e) { log('persist', e?.message || e); }
  }
  function applySnapshot(snap) {
    const okShape = snap && typeof snap === 'object' && snap.v === SNAP_VERSION && snap.roomId === room.id && snap.hostId === hostId
      && snap.mode === mode && snap.stakes === room.stakes && snap.state && typeof snap.state === 'object' && Array.isArray(snap.state.players)
      && Array.isArray(snap.seats) && snap.seats.some((x) => x && String(x.uid) === hostId) && Array.isArray(snap.bots);
    if (!okShape) return false;
    try {
      room.state = snap.state;
      room.botSeq = Number(snap.botSeq) || 0;
      for (const [id, name] of snap.bots) room.botIds.set(String(id), { name: String(name) });
      for (const x of snap.seats) {
        const uid = String(x.uid);
        room.seats.set(uid, { userId: uid, grace: null, timeouts: Math.max(0, Number(x.timeouts) || 0), lastChips: Math.max(0, Math.floor(Number(x.lastChips) || 0)), pub: x.pub || {} });
      }
      room.inHand = snap.inHand === true;
      room.handEnded = snap.handEnded === true;
      room.waiting = snap.waiting === true;
      room.failures = Math.max(0, Number(snap.failures) || 0);
      room.handHumans = new Set((snap.handHumans || []).map(String).filter((u) => room.seats.has(u)));
      room.turn = snap.turn ? { actor: String(snap.turn.actor), phase: snap.turn.phase, deadline: Date.now() + Math.max(3000, Number(snap.turn.remainingMs) || 0), forceReset: false } : null;
      return true;
    } catch (e) {
      log('restore', e?.message || e);
      room.state = null; room.botIds.clear(); room.seats.clear(); room.turn = null; room.inHand = false; room.handHumans = new Set();
      return false;
    }
  }
  if (deps.restore) restored = applySnapshot(deps.restore);
  /** Tras restaurar: avisa a todos y rearma turno/ciclo (el reloj del turno había estado parado). */
  function resume() {
    if (room.closed || halted || !room.state) return;
    broadcastRoom();
    if (room.inHand) commit([]); else { broadcast([]); ensureCycle(); }
  }
  /** Para el bucle SIN cerrar la sala ni borrar la copia: la pestaña muere (F5/cierre) o se hacen pruebas. */
  function halt() {
    halted = true;
    clearTimer();
    if (room.lobby) { clearTimeout(room.lobby.timer); room.lobby = null; }
    for (const seat of room.seats.values()) if (seat.grace) { clearTimeout(seat.grace); seat.grace = null; }
  }

  // --- guardado en Supabase (room_sync): siempre en orden ---
  function seatsSnapshot(extra = []) {
    const out = [];
    for (const [uid, seat] of room.seats) {
      const c = chipsOf(uid);
      out.push({ user_id: uid, chips: c !== null ? c : seat.lastChips });
    }
    return out.concat(extra);
  }
  function sync(seats, results = []) {
    const p = syncChain.then(() => rpc('room_sync', { p_room: room.id, p_seats: seats, p_results: results }))
      .catch((e) => { log('room_sync falló:', e?.message || e); });
    syncChain = p;
    return p;
  }

  // --- bots ---
  function botProfile() {
    room.botSeq++;
    const id = `bot${room.botSeq}`;
    const used = new Set([...room.botIds.values()].map((b) => b.name));
    const free = BOT_NAMES.filter((n) => !used.has(n));
    const names = free.length ? free : BOT_NAMES;
    const name = names[randInt(names.length)];
    const pool = [...ARCANA];
    const arcana = [];
    for (let i = 0; i < 2 && pool.length; i++) arcana.push({ id: pool.splice(randInt(pool.length), 1)[0].id, level: 1 });
    return { id, name, arcana };
  }
  function addBot() {
    const b = botProfile();
    room.botIds.set(b.id, { name: b.name });
    const p = { id: b.id, name: b.name, avatarUrl: null, chips: buyInOf(), arcana: b.arcana, bot: true };
    if (!room.state) return p; // se incluirá en createGame
    room.state = engine.addPlayer(room.state, p);
    return p;
  }
  function removeBot(id) {
    room.botIds.delete(id);
    if (room.state) room.state = engine.removePlayer(room.state, id);
  }
  function syncBots() {
    if (!room.bots || !room.state) return;
    // Bots sin fichas se sustituyen por otros nuevos.
    const anyHuman = [...room.seats.keys()][0];
    const v = anyHuman != null ? safeView(anyHuman) : null;
    if (v) {
      for (const id of [...room.botIds.keys()]) {
        const p = v.players.find((x) => x.id === id);
        if (!p || p.chips < minChips()) removeBot(id);
      }
    }
    const target = Math.min(room.maxPlayers, 4);
    while (seatCount() < target) addBot();
    while (seatCount() > room.maxPlayers && room.botIds.size) removeBot(room.botIds.keys().next().value);
  }

  // --- ciclo de la mano ---
  function openLobby() {
    if (!(t.lobbyMs > 0) || room.lobby) return;
    room.lobby = { until: Date.now() + t.lobbyMs, ready: new Set(), timer: setTimeout(endLobby, t.lobbyMs) };
  }
  function endLobby() {
    const l = room.lobby;
    if (!l) return;
    clearTimeout(l.timer);
    room.lobby = null;
    if (room.closed || halted) return;
    broadcastRoom();
    if (!room.inHand) { if (room.state) broadcast([]); ensureCycle(); }
  }
  /** Todos los humanos sentados están listos: la mano empieza ya. */
  function checkLobbyReady() {
    if (!room.lobby || !room.seats.size) return;
    for (const uid of room.seats.keys()) if (!room.lobby.ready.has(uid)) return;
    endLobby();
  }
  /** «Estoy listo» (como {t:'ready'} del servidor Node). */
  function ready(uidRaw) {
    const uid = String(uidRaw);
    if (!room.seats.has(uid)) return sendTo(uid, { t: 'error', error: 'No estás en una sala' });
    if (!room.lobby || room.lobby.ready.has(uid)) return; // sin espera (mano en marcha): se ignora
    room.lobby.ready.add(uid);
    broadcastRoom();
    checkLobbyReady();
  }

  function ensureCycle() {
    if (room.closed || halted || room.inHand || room.timer || room.lobby || !room.state) return;
    room.waiting = false;
    room.timer = setTimeout(startHandNow, t.startDelayMs);
  }

  function startHandNow() {
    room.timer = null;
    if (room.closed || halted || !room.state || room.lobby) return;
    try {
      // Humanos sin fichas suficientes salen de la mesa.
      for (const uid of [...room.seats.keys()]) {
        const c = chipsOf(uid);
        if (c !== null && c < minChips()) leaveSeat(uid, 'busted');
      }
      if (room.closed) return;
      syncBots();
      const first = [...room.seats.keys()][0];
      const v = first !== undefined ? safeView(first) : null;
      const active = v ? v.players.filter((p) => p.chips >= minChips()).length : 0;
      if (active < minPlayers()) { room.waiting = true; broadcast([]); return; }
      room.handHumans = new Set([...room.seats.keys()].filter((uid) => (chipsOf(uid) ?? 0) >= minChips()));
      const r = engine.startHand(room.state, rng);
      if (r?.error) throw new Error(r.error);
      room.state = r.state;
      room.inHand = true;
      room.handEnded = false;
      room.turn = null;
      room.stuck = 0;
      commit(r.events || []);
    } catch (e) {
      log(`startHand falló:`, e.message);
      room.failures++;
      if (room.failures >= 3) { closeRoom('error'); return; }
      room.timer = setTimeout(startHandNow, t.betweenHandsMs);
    }
  }

  function safePending() {
    try { return engine.pending(room.state); } catch (e) { log('pending', e.message); return null; }
  }
  /** Quién debe actuar ahora: en apuestas de Blackjack pueden ser varios a la vez. */
  function actorsOf(p) {
    if (p.phase === 'betting' && Array.isArray(p.waiting) && p.waiting.length) return p.waiting.map(String);
    return p.playerId != null ? [String(p.playerId)] : [];
  }

  /** Tras cualquier cambio de estado: fija el turno, difunde y arma el siguiente temporizador. */
  function commit(events) {
    if (room.closed || halted) return;
    clearTimer();
    const p = safePending();
    if (!p) { closeRoom('error'); return; }
    if (p.handOver) {
      room.turn = null;
      room.state.deadline = null;
      save();
      broadcast(events);
      if (!room.handEnded) finishHand();
      return;
    }
    const actors = actorsOf(p);
    if (actors.length) {
      // En la fase de apuestas el plazo es común a la fase (no se reinicia por jugador).
      const key = p.phase === 'betting' ? 'betting' : actors[0];
      const tn = room.turn;
      if (!tn || tn.actor !== key || tn.phase !== p.phase || tn.forceReset) {
        room.turn = { actor: key, phase: p.phase, deadline: Date.now() + t.turnMs, forceReset: false };
      }
    } else room.turn = null;
    room.state.deadline = room.turn ? room.turn.deadline : null; // el motor lo expone en la vista
    save();
    broadcast(events);
    arm(actors);
  }

  function arm(actors) {
    if (!actors.length) { room.timer = setTimeout(() => commit([]), 1000); return; }
    const bot = actors.find((id) => room.botIds.has(id));
    if (bot) {
      room.timer = setTimeout(() => botMove(bot), rand(t.botDelay[0], t.botDelay[1]));
      return;
    }
    let wait = Math.max(0, room.turn.deadline - Date.now());
    if (actors.every((id) => !isOnline(id))) wait = Math.min(wait, 3000); // desconectados: no bloquean la mesa
    room.timer = setTimeout(() => timeoutMove(actors), wait);
  }

  function applyFor(actor, action) {
    if (halted) return { error: 'Sala detenida' };
    let r;
    try { r = engine.applyAction(room.state, actor, action, rng); }
    catch (e) { log('applyAction', e.message); r = { error: 'Acción no válida' }; }
    if (!r || r.error) return { error: (r && r.error) || 'Acción no válida' };
    room.state = r.state;
    if (room.turn && room.turn.actor === actor) room.turn.forceReset = true;
    room.stuck = 0;
    commit(r.events || []);
    return {};
  }

  function stuckKick(actor) {
    room.stuck++;
    if (room.stuck < 3) { room.timer = setTimeout(() => commit([]), 500); return; }
    room.stuck = 0;
    log(`el jugador ${actor} bloquea la mesa; se retira`);
    if (room.botIds.has(actor)) { removeBot(actor); commit([]); }
    else leaveSeat(actor, 'kicked');
  }

  function botMove(actor) {
    room.timer = null;
    if (room.closed || !room.inHand) return;
    let action = null;
    try { action = engine.botAction(room.state, actor, rng); } catch (e) { log('botAction', e.message); }
    if (!action) { try { action = engine.timeoutAction(room.state, actor); } catch { action = null; } }
    const r = action ? applyFor(actor, action) : { error: 'sin acción' };
    if (r.error) stuckKick(actor);
  }

  function timeoutMove(actors) {
    room.timer = null;
    if (room.closed || !room.inHand) return;
    for (const actor of actors) {
      if (room.closed || !room.inHand) return;
      const seat = room.seats.get(actor);
      if (!seat) continue;
      let action = null;
      try { action = engine.timeoutAction(room.state, actor); } catch (e) { log('timeoutAction', e.message); }
      const r = action ? applyFor(actor, action) : { error: 'sin acción' };
      if (r.error) { stuckKick(actor); return; }
      seat.timeouts++;
      // El anfitrión no se expulsa por inactividad: cerraría la sala de todos.
      if (actor !== hostId && seat.timeouts >= MAX_TIMEOUTS) {
        sendTo(actor, { t: 'error', error: 'Te has retirado de la mesa por inactividad' });
        leaveSeat(actor, 'afk');
      }
    }
  }

  function finishHand() {
    room.handEnded = true;
    room.inHand = false;
    room.failures = 0;
    let results = [];
    try { results = handResults(); } catch (e) { log('stats', e.message); }
    for (const [uid, seat] of room.seats) {
      const c = chipsOf(uid);
      if (c !== null) seat.lastChips = c;
    }
    sync(seatsSnapshot(), results);
    save();
    clearTimer();
    room.timer = setTimeout(startHandNow, t.betweenHandsMs);
  }

  /** [{user_id, won, pot}] de los humanos que jugaron la mano (alimenta stats/xp en room_sync). */
  function handResults() {
    const first = [...room.seats.keys()][0];
    if (first === undefined) return [];
    const v = safeView(first);
    if (!v) return [];
    const won = new Map();
    if (mode === 'holdem') {
      for (const w of v.winners || []) if (w && Number(w.amount) > 0) won.set(String(w.id), (won.get(String(w.id)) || 0) + Number(w.amount));
    } else {
      for (const p of v.players || []) if (p.result && Number(p.result.delta) > 0) won.set(String(p.id), Number(p.result.delta));
    }
    const out = [];
    for (const uid of room.handHumans) {
      if (!room.seats.has(uid)) continue;
      const amount = Math.floor(won.get(uid) || 0);
      out.push({ user_id: uid, won: amount > 0, pot: amount });
    }
    return out;
  }

  // --- entrada / salida ---
  function sanitizePlayer(p) {
    if (!p || typeof p !== 'object') return null;
    const username = clean(p.username, 32);
    const displayName = clean(p.displayName, 32);
    if (!username && !displayName) return null;
    const chips = Math.floor(Number(p.chips));
    if (!Number.isFinite(chips) || chips < 1 || chips > buyInOf() * 20) return null;
    const avatarUrl = typeof p.avatarUrl === 'string' && /^https:\/\//i.test(p.avatarUrl) && p.avatarUrl.length <= 400 ? p.avatarUrl : null;
    const level = Math.min(99, Math.max(1, Math.floor(Number(p.level)) || 1));
    const arcana = [];
    for (const a of Array.isArray(p.arcana) ? p.arcana : []) {
      if (!a || typeof a.id !== 'string' || !arcanaIds.has(a.id) || arcana.some((x) => x.id === a.id) || arcana.length >= 3) continue;
      arcana.push({ id: a.id, level: Math.min(3, Math.max(1, Math.floor(Number(a.level)) || 1)) });
    }
    return { username: username || displayName, displayName: displayName || username, bio: clean(p.bio, 280), avatarUrl, level, chips, arcana };
  }

  function addPlayer(uidRaw, raw) {
    const uid = String(uidRaw);
    if (room.closed) { sendTo(uid, { t: 'left', reason: 'closed' }); return; }
    if (room.seats.has(uid)) { attach(uid); return; }
    if (humanCount() >= room.maxPlayers) { sendTo(uid, { t: 'error', error: 'La sala está llena' }); sendTo(uid, { t: 'left', reason: 'full' }); return; }
    const pl = sanitizePlayer(raw);
    if (!pl) { sendTo(uid, { t: 'error', error: 'No se pudo entrar en la sala' }); sendTo(uid, { t: 'left', reason: 'error' }); return; }
    const seat = {
      userId: uid, grace: null, timeouts: 0, lastChips: pl.chips,
      pub: { username: pl.username, displayName: pl.displayName, bio: pl.bio, avatarUrl: pl.avatarUrl, level: pl.level },
    };
    const firstHuman = humanCount() === 0 && !room.inHand;
    const player = { id: uid, name: pl.displayName || pl.username, avatarUrl: pl.avatarUrl, chips: pl.chips, arcana: pl.arcana, bot: false };
    try {
      if (!room.state) {
        room.seats.set(uid, seat);
        const players = [player];
        if (room.bots) {
          const target = Math.min(room.maxPlayers, 4);
          while (players.length < target) players.push(addBot());
        }
        room.state = engine.createGame({ players, config: { ...room.config }, seed: randInt(2 ** 31 - 1) + 1 });
      } else {
        // Mesa llena de bots: uno cede su sitio.
        if (seatCount() >= room.maxPlayers && room.botIds.size) removeBot(room.botIds.keys().next().value);
        room.seats.set(uid, seat);
        room.state = engine.addPlayer(room.state, player);
      }
    } catch (e) {
      log(`no se pudo sentar a ${uid}:`, e.message);
      room.seats.delete(uid);
      if (humanCount() === 0) { room.state = null; room.botIds.clear(); }
      sendTo(uid, { t: 'error', error: 'No se pudo entrar en la sala' });
      sendTo(uid, { t: 'left', reason: 'error' });
      return;
    }
    if (firstHuman) openLobby();
    broadcastRoom();
    if (room.inHand) commit([]); else { broadcast([]); ensureCycle(); }
    save();
  }

  /** (Re)conecta un usuario sentado: envía sala y estado. */
  function attach(uid) {
    const seat = room.seats.get(uid);
    if (!seat) return;
    if (seat.grace) { clearTimeout(seat.grace); seat.grace = null; }
    sendTo(uid, roomMessage());
    if (room.state) sendView(uid);
  }

  function leaveSeat(uid, reason) {
    const seat = room.seats.get(uid);
    if (!seat) return;
    if (seat.grace) clearTimeout(seat.grace);
    // El anfitrión es quien ejecuta la sala: si se va, la sala se cierra para todos.
    if (uid === hostId) { closeRoom(reason === 'leave' ? 'closed' : reason); return; }
    const snap = seatsSnapshot(); // fichas actuales de todos, también las del que se va
    const chips = snap.find((x) => x.user_id === uid)?.chips ?? seat.lastChips;
    if (room.state) {
      try { room.state = engine.removePlayer(room.state, uid); } catch (e) { log('removePlayer', e.message); }
    }
    room.seats.delete(uid);
    // Primero se guardan sus fichas; solo después se le avisa (él llama a room_leave y cobra lo sincronizado).
    const synced = sync(snap);
    // Si se fue sin avisar (pestaña cerrada) no puede cobrar él mismo: el anfitrión liquida su asiento (room_settle).
    // Si la RPC no existe aún (schema.sql sin actualizar) o falla, cobrará al volver (room_leave al cargar `me`) o al cerrarse la sala.
    const settled = reason === 'disconnected'
      ? synced.then(() => rpc('room_settle', { p_room: room.id, p_user: uid })).catch((e) => { log('room_settle falló:', e?.message || e); })
      : synced;
    settled.then(() => sendTo(uid, { t: 'left', reason, refunded: chips }));
    if (room.lobby) room.lobby.ready.delete(uid);
    broadcastRoom();
    if (room.inHand) commit([]);
    checkLobbyReady();
    save();
  }

  function closeRoom(reason) {
    if (room.closed) return Promise.resolve();
    clearTimer();
    if (room.lobby) { clearTimeout(room.lobby.timer); room.lobby = null; }
    const seats = seatsSnapshot();
    for (const seat of room.seats.values()) if (seat.grace) clearTimeout(seat.grace);
    room.closed = true;
    room.seats.clear();
    try { deps.persist?.(null); } catch { /* ignore */ }
    return sync(seats)
      .then(() => rpc('room_close', { p_room: room.id }))
      .catch((e) => { log('room_close falló:', e?.message || e); })
      .then(() => {
        sendRaw({ t: 'closed', reason });
        try { deps.onClosed?.(reason); } catch (e) { log('onClosed', e?.message); }
      });
  }

  // --- chat ---
  const chatState = new Map();
  function chat(uidRaw, text) {
    const uid = String(uidRaw);
    const seat = room.seats.get(uid);
    if (!seat) return sendTo(uid, { t: 'error', error: 'No estás en una sala' });
    if (typeof text !== 'string') return sendTo(uid, { t: 'error', error: 'Mensaje no válido' });
    const msg = text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!msg) return;
    if (msg.length > MAX_CHAT) return sendTo(uid, { t: 'error', error: `El mensaje admite hasta ${MAX_CHAT} caracteres` });
    const now = Date.now();
    const st = chatState.get(uid) || { times: [], last: '', lastAt: 0, mutedUntil: 0 };
    chatState.set(uid, st);
    if (now < st.mutedUntil) return sendTo(uid, { t: 'error', error: 'Vas demasiado rápido. Espera un momento.' });
    st.times = st.times.filter((x) => now - x < 10_000);
    if (st.times.length >= 5) { st.mutedUntil = now + 10_000; return sendTo(uid, { t: 'error', error: 'Vas demasiado rápido. Espera un momento.' }); }
    if (msg === st.last && now - st.lastAt < 5_000) return sendTo(uid, { t: 'error', error: 'No repitas el mensaje' });
    st.times.push(now); st.last = msg; st.lastAt = now;
    send({ t: 'chat', from: seat.pub.username, text: msg, at: now });
  }

  // --- acciones ---
  function sanitizeAction(a) {
    if (!a || typeof a !== 'object' || Array.isArray(a) || typeof a.type !== 'string' || !ACTION_TYPES.has(a.type)) return null;
    const out = { type: a.type };
    if (a.amount !== undefined) {
      if (!Number.isSafeInteger(a.amount) || a.amount < 0 || a.amount > 1e12) return null;
      out.amount = a.amount;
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

  function act(uidRaw, raw) {
    const uid = String(uidRaw);
    const seat = room.seats.get(uid);
    if (!seat || !room.state) return sendTo(uid, { t: 'error', error: 'No estás en una sala' });
    if (!room.inHand) return sendTo(uid, { t: 'error', error: 'No hay mano en curso' });
    const action = sanitizeAction(raw);
    if (!action) return sendTo(uid, { t: 'error', error: 'Acción no válida' });
    const r = applyFor(uid, action);
    if (r.error) sendTo(uid, { t: 'error', error: String(r.error).slice(0, 200) });
    else seat.timeouts = 0;
  }

  /** Presencia en el canal de la sala: tras GRACE_MS desconectado, se le retira (como el WS del servidor Node). */
  function presence(uidRaw, online) {
    const uid = String(uidRaw);
    const seat = room.seats.get(uid);
    if (!seat || uid === hostId) return;
    if (online) { if (seat.grace) { clearTimeout(seat.grace); seat.grace = null; } return; }
    if (seat.grace) return;
    seat.grace = setTimeout(() => { seat.grace = null; if (!isOnline(uid)) leaveSeat(uid, 'disconnected'); }, t.graceMs);
    seat.grace.unref?.();
  }

  return {
    get closed() { return room.closed; },
    get restored() { return restored; },
    get inHand() { return room.inHand; },
    get state() { return room.state; },
    humanIds: () => [...room.seats.keys()],
    summary, roomMessage,
    addPlayer, act, chat, ready, presence, snapshot, save, resume, halt,
    leave: (uid, reason = 'leave') => leaveSeat(String(uid), reason),
    close: (reason = 'closed') => closeRoom(reason),
    /** Espera a que terminen los room_sync pendientes (pruebas y cierre ordenado). */
    flush: () => syncChain,
  };
}
