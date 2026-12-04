// Misma interfaz y mismos mensajes que socket.js (room, state, events, chat, left, error, presence, _open, _close),
// pero sobre Supabase Realtime. Sala host-autoritativa: el creador ejecuta el motor (host-room.js) y el resto
// habla con él por broadcast en el canal `room:<id>`. Presencia global en el canal `lobby`.
import { store } from '../store.js';
import { getClient as defaultGetClient, rpc as sbRpc, toSbError, SbError } from './supabase-client.js';
import { createHostRoom, HEARTBEAT_MS, HOST_RETURN_MS } from './host-room.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const defaultLoadEngine = (mode) => import(`../../shared/engine/${mode}.js`);
const defaultLoadArcana = async () => (await import('../../shared/arcana.js')).ARCANA;
const NO_RT = 'No hay conexión en tiempo real con el servidor.';
const sbErr = (message, status = 400) => new SbError(message, { status });
const RPC_TIMEOUT_MS = 15_000;
const withTimeout = (p, ms, msg) => new Promise((res, rej) => { const t = setTimeout(() => rej(sbErr(msg, 0)), ms); p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); }); });

// ---------- copia de la partida del anfitrión y marca de asiento (sobreviven a F5) ----------
export const hostSnapKey = (roomId) => `tbc.host.${roomId}`;
export const seatMarkKey = (userId) => `tbc.seat.${userId}`;
export const SEAT_MARK_MS = 5_000;          // cada cuánto se renueva la marca de «estoy sentado en esta pestaña»
export const SEAT_MARK_TTL_MS = 20_000;     // pasado esto sin renovarse, la pestaña se da por muerta
const SNAP_TOUCH_MS = 5_000;                // la copia se refresca aunque no cambie nada (marca de tiempo fiable)

/** sessionStorage (sobrevive al F5 de la pestaña) y localStorage (respaldo). Cualquiera puede faltar o fallar. */
export function defaultStorage() {
  const get = (n) => { try { return globalThis[n] || null; } catch { return null; } };
  return { session: get('sessionStorage'), local: get('localStorage') };
}
const areas = (st) => [st?.session, st?.local].filter(Boolean);
export function writeHostSnap(st, roomId, snap) {
  const key = hostSnapKey(roomId);
  let json = null;
  if (snap) { try { json = JSON.stringify(snap); } catch { return; } }
  for (const a of areas(st)) { try { if (json === null) a.removeItem(key); else a.setItem(key, json); } catch { /* cuota o modo privado */ } }
}
/** La copia más reciente de las dos (con roomId y anfitrión coincidentes), o null. */
export function readHostSnap(st, roomId, userId) {
  let best = null;
  for (const a of areas(st)) {
    try {
      const raw = a.getItem(hostSnapKey(roomId));
      if (!raw) continue;
      const snap = JSON.parse(raw);
      if (snap && snap.roomId === roomId && String(snap.hostId) === String(userId) && Number.isFinite(snap.savedAt) && (!best || snap.savedAt > best.savedAt)) best = snap;
    } catch { /* copia corrupta: se ignora */ }
  }
  return best;
}
export function writeSeatMark(st, userId, roomId) { try { st?.local?.setItem(seatMarkKey(userId), JSON.stringify({ roomId, at: Date.now() })); } catch { /* ignore */ } }
export function clearSeatMark(st, userId) { try { st?.local?.removeItem(seatMarkKey(userId)); } catch { /* ignore */ } }
function readSeatMark(st, userId) { try { const m = JSON.parse(st?.local?.getItem(seatMarkKey(userId)) || 'null'); return m && typeof m.roomId === 'string' ? m : null; } catch { return null; } }
/** ¿Otra pestaña viva de este navegador tiene ahora ese asiento? */
export function isSeatMarkLive(st, userId, roomId) {
  const m = readSeatMark(st, userId);
  return !!m && m.roomId === roomId && Date.now() - Number(m.at) < SEAT_MARK_TTL_MS;
}
/** ¿Es un asiento que ESTE navegador dejó colgado (marca de esa sala ya caducada, sin salir)? Un asiento de otro dispositivo no se toca. */
export function isSeatMarkDead(st, userId, roomId) {
  const m = readSeatMark(st, userId);
  return !!m && m.roomId === roomId && !(Date.now() - Number(m.at) < SEAT_MARK_TTL_MS);
}
/**
 * Asientos colgados (la pestaña de ESTE navegador murió sin salir): room_leave devuelve las fichas sincronizadas (idempotente).
 * Solo si hay marca caducada de esa sala en este navegador: no se toca el asiento de una pestaña viva ni el de otro dispositivo.
 * Nunca lanza; devuelve cuántos liquidó.
 */
export async function reapSeats(client, userId, st = defaultStorage()) {
  let n = 0;
  try {
    const res = await client.from('room_seats').select('room_id');
    const rows = Array.isArray(res?.data) ? res.data : [];
    for (const row of rows) {
      if (!row?.room_id || !isSeatMarkDead(st, userId, row.room_id)) continue;
      try { await sbRpc('room_leave', { p_room: row.room_id }, client); writeHostSnap(st, row.room_id, null); clearSeatMark(st, userId); n++; } catch (e) { console.warn('[sala] asiento colgado', toSbError(e).message); }
    }
  } catch (e) { console.warn('[sala] comprobación de asientos', e?.message || e); }
  return n;
}

function subscribe(ch, onStatus, timeout = 10000) {
  return new Promise((resolve, reject) => {
    let done = false;
    const to = setTimeout(() => { if (!done) { done = true; reject(sbErr(NO_RT, 0)); } }, timeout);
    ch.subscribe((status, err) => {
      if (status === 'SUBSCRIBED') { if (!done) { done = true; clearTimeout(to); resolve(); } else onStatus?.(status, true); } // las siguientes = reconexión
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        if (!done) { done = true; clearTimeout(to); reject(sbErr(NO_RT, 0)); }
        else onStatus?.(status, false);
      }
    });
  });
}

/** ¿El usuario es el anfitrión de esta sala? (el schema puede exponerlo de varias formas; el código solo lo ve el creador) */
export function isHostOf(room, userId) {
  if (!room) return false;
  for (const k of ['hostId', 'host_id', 'host', 'creatorId', 'creator_id']) if (room[k] != null && String(room[k]) === String(userId)) return true;
  return room.isHost === true || room.is_host === true || (typeof room.code === 'string' && room.code.length > 0);
}

export function createSupabaseSocket(opts = {}) {
  const getClient = opts.getClient || defaultGetClient;
  const getUser = opts.getUser || (() => store.user);
  const loadEngine = opts.loadEngine || defaultLoadEngine;
  const loadArcana = opts.loadArcana || defaultLoadArcana;
  const hostTiming = opts.timing;
  const gt = { joinRetryMs: 1500, joinTimeoutMs: 7000, leaveWaitMs: 3000, heartbeatMs: HEARTBEAT_MS, hostReturnMs: HOST_RETURN_MS, presenceSettleMs: 1500, ...(opts.guestTiming || {}) };
  const storage = () => opts.storage || defaultStorage();

  const handlers = new Map();
  const presence = new Map();           // username → { online, roomId } (solo amigos, como el servidor Node)
  const presenceSubs = new Set();
  const statusSubs = new Set();
  const friendSet = new Set();
  let allOnline = new Map();            // username → { roomId } (todos los del lobby)
  let friendsLoaded = false;
  let status = 'closed';
  let want = false;
  let connecting = false;
  let lobby = null;
  let currentRoom = null;
  let sess = null;                      // sala actual
  let joining = false;
  let pageHideBound = false;
  let openWaiters = [];
  let myId = null;

  const setStatus = (s) => { status = s; for (const f of [...statusSubs]) try { f(s); } catch (e) { console.error(e); } };
  function dispatch(msg) {
    for (const fn of [...(handlers.get(msg.t) || [])]) try { fn(msg); } catch (e) { console.error(e); }
    for (const fn of [...(handlers.get('*') || [])]) try { fn(msg); } catch (e) { console.error(e); }
  }
  const fail = (error) => dispatch({ t: 'error', error });
  const errMsg = (e) => toSbError(e).message;

  // ---------- lobby: presencia global ----------
  function recomputePresence({ notify = true } = {}) {
    allOnline = new Map();
    const state = lobby?.presenceState?.() || {};
    for (const metas of Object.values(state)) {
      const m = Array.isArray(metas) ? metas[metas.length - 1] : metas;
      if (m?.username) allOnline.set(m.username, { roomId: m.roomId ?? null });
    }
    presence.clear();
    for (const u of friendSet) presence.set(u, { online: allOnline.has(u), roomId: allOnline.get(u)?.roomId ?? null });
    if (!notify || !friendsLoaded) return;
    for (const fn of [...presenceSubs]) try { fn(presence); } catch (e) { console.error(e); }
    dispatch({ t: 'presence', friends: [...presence].map(([username, p]) => ({ username, ...p })) });
  }
  const trackLobby = () => {
    const u = getUser();
    if (lobby && u) try { lobby.track({ username: u.username, roomId: currentRoom ? (sess?.roomId ?? currentRoom) : null }); } catch { /* ignore */ }
  };
  async function refreshFriends(client) {
    try {
      const f = await sbRpc('get_friends', {}, client);
      friendSet.clear();
      for (const x of f?.friends || []) friendSet.add(x.username);
    } catch { /* sin amigos todavía */ }
    friendsLoaded = true;
  }

  async function startLobby() {
    if (connecting || status === 'open') return;
    connecting = true;
    setStatus('connecting');
    try {
      const user = getUser();
      if (!user) throw new Error('Debes iniciar sesión');
      myId = String(user.id);
      const client = await getClient();
      lobby = client.channel('lobby', { config: { presence: { key: myId }, broadcast: { self: false } } });
      lobby.on('presence', { event: 'sync' }, () => recomputePresence());
      await subscribe(lobby, (st, ok) => {
        if (!want) return;
        if (ok) { if (status !== 'open') { setStatus('open'); dispatch({ t: '_open' }); } trackLobby(); }
        else { setStatus('closed'); dispatch({ t: '_close' }); }
      });
      if (!want) { try { client.removeChannel(lobby); } catch { /* ignore */ } lobby = null; setStatus('closed'); return; }
      trackLobby();
      await refreshFriends(client);
      setStatus('open');
      for (const w of openWaiters) w();
      openWaiters = [];
      dispatch({ t: '_open' });
      recomputePresence();
    } catch (e) {
      console.warn('[realtime]', e?.message || e);
      lobby = null;
      setStatus('closed');
      dispatch({ t: '_close' });
    } finally { connecting = false; }
  }

  // ---------- sala ----------
  async function buildPlayer(client, chips) {
    const u = getUser() || {};
    let arcana = [];
    try {
      const col = await sbRpc('get_collection', {}, client);
      const lv = new Map((col?.cards || []).map((c) => [c.id, c.level]));
      arcana = (col?.loadout || []).slice(0, 3).map((id) => ({ id, level: Math.min(3, Math.max(1, Number(lv.get(id)) || 1)) }));
    } catch { /* la mesa usa la Tirada por defecto del motor si viene vacía */ }
    return { username: u.username, displayName: u.displayName || u.username, bio: u.bio || '', avatarUrl: u.avatarUrl || null, level: u.level || 1, chips, arcana };
  }

  /** Mensajes que llegan al cliente (del canal o, si somos host, locales) → mensajes que consume la mesa. */
  function inbound(type, p) {
    if (!sess) return;
    if (p && p.to != null && String(p.to) !== myId) return;
    switch (type) {
      case 'state': sess.gotState = true; hostBack(sess, { rejoin: false }); dispatch({ t: 'state', view: p.view }); break;
      case 'events': dispatch({ t: 'events', events: p.events }); break;
      case 'room': sess.gotRoom = true; clearTimeout(sess.retry); hostBack(sess, { rejoin: false }); dispatch({ t: 'room', room: p.room }); break;
      case 'chat': dispatch({ t: 'chat', from: p.from, text: p.text, at: p.at }); break;
      case 'error': dispatch({ t: 'error', error: p.error }); break;
      case 'left': finishLeave(sess.leaving ? 'leave' : p.reason || 'leave'); break;
      case 'closed': finishLeave(sess.leaving ? 'leave' : 'closed'); break;
      default: break;
    }
  }

  async function finishLeave(reason, { silent = false } = {}) {
    const s = sess;
    if (!s || s.finishing) return;
    s.finishing = true;
    clearTimeout(s.retry); clearTimeout(s.leaveTimer); clearInterval(s.heartbeat); stopTimers(s); s.rl?.destroy();
    let refunded = 0, balance;
    try {
      const r = await sbRpc('room_leave', { p_room: s.roomId }, s.client);
      refunded = Math.max(0, Number(r?.refunded) || 0);
      balance = r?.balance;
    } catch (e) { console.warn('[sala] room_leave', errMsg(e)); }
    try { await s.channel?.unsubscribe?.(); } catch { /* ignore */ }
    try { s.client.removeChannel?.(s.channel); } catch { /* ignore */ }
    clearSeatMark(storage(), myId);
    if (sess === s) { sess = null; currentRoom = null; trackLobby(); }
    if (!silent) dispatch({ t: 'left', reason, refunded, balance });
  }

  /** Temporizadores propios de la sala (marca de asiento, refresco de la copia, espera del anfitrión, asentamiento de presencia). */
  function stopTimers(s) {
    clearInterval(s.mark); clearInterval(s.touch); clearTimeout(s.settle);
    if (s.hostWait) { clearTimeout(s.hostWait.timer); s.hostWait = null; }
  }

  // ---------- el anfitrión recarga (F5): espera con cuenta atrás ----------
  const hostPresent = (s) => { try { return (s.channel.presenceState?.()[s.hostId] || []).length > 0; } catch { return false; } };
  function hostGone(s) {
    if (sess !== s || s.isHost || !s.hostId || s.hostWait || s.leaving || s.finishing) return;
    const ms = gt.hostReturnMs;
    s.hostWait = { until: Date.now() + ms, timer: setTimeout(() => giveUpOnHost(s), ms) };
    dispatch({ t: 'host', state: 'reconnecting', ms, until: s.hostWait.until });
  }
  function hostBack(s, { rejoin }) {
    if (!s || !s.hostWait) return;
    clearTimeout(s.hostWait.timer); s.hostWait = null;
    dispatch({ t: 'host', state: 'back' });
    if (rejoin) rejoinHost(s);
  }
  function giveUpOnHost(s) {
    if (sess !== s || s.finishing || !s.hostWait) return;
    if (hostPresent(s)) { hostBack(s, { rejoin: true }); return; }
    s.hostWait = null;
    dispatch({ t: 'host', state: 'gone' });
    if (!s.gotRoom) fail('El anfitrión de la sala no responde.');
    finishLeave(s.gotRoom ? 'closed' : 'error'); // room_leave: cada uno cobra sus fichas sincronizadas
  }
  /** El anfitrión ha vuelto: pide sala y estado de nuevo (con las fichas al día; si perdió la copia, nos sienta de nuevo). */
  async function rejoinHost(s) {
    try {
      const r = await sbRpc('room_join', { p_room: s.roomId }, s.client);
      const c = Math.floor(Number(r?.chips));
      if (c > 0) s.player = { ...s.player, chips: c };
    } catch (e) { console.warn('[sala] rejoin', errMsg(e)); }
    if (sess === s && !s.finishing && !s.leaving) sendJoin();
  }

  // ---------- F5: la copia se guarda al ocultar/cerrar la página ----------
  function onPageHide() {
    const s = sess;
    if (!s) return;
    if (s.isHost) s.hostRoom?.save();
    writeSeatMark(storage(), myId, s.roomId);
  }
  function bindPageHide() {
    if (pageHideBound || typeof globalThis.addEventListener !== 'function') return;
    pageHideBound = true;
    globalThis.addEventListener('pagehide', onPageHide);
    globalThis.document?.addEventListener?.('visibilitychange', () => { if (globalThis.document.visibilityState === 'hidden') onPageHide(); });
  }

  /** Ruleta: sin anfitrión. La BD sortea y paga; este cliente consulta, pide el giro al vencer el plazo y chatea por el canal de la sala. */
  async function startRoulette(client, room, res, ref) {
    const u = getUser() || {};
    let channel = null;
    const s = sess = { client, channel: null, roomId: room.id, code: String(ref).toUpperCase(), isHost: false, room, player: null, hostId: null, hostWait: null,
      gotRoom: true, gotState: true, leaving: false, finishing: false, hostRoom: null, rl: null, retry: null, leaveTimer: null, heartbeat: null, mark: null, touch: null, settle: null };
    currentRoom = room.id;
    writeSeatMark(storage(), myId, room.id);
    s.mark = setInterval(() => writeSeatMark(storage(), myId, room.id), SEAT_MARK_MS);
    // Carga diferida (usa shared/, que en Pages cuelga de /shared/): las pruebas de Node cargan este módulo sin esa carpeta.
    const { createRouletteRoom } = await (opts.loadRoulette ? opts.loadRoulette() : import('./roulette-room.js'));
    const rl = s.rl = createRouletteRoom({
      rpc: (name, args) => sbRpc(name, args, client), roomId: room.id, myId, username: u.username, room, errMsg,
      emit: (msg) => { if (sess === s) dispatch(msg); },
      broadcast: (event, payload) => { try { channel?.send({ type: 'broadcast', event, payload }); } catch { /* sin Realtime sigue funcionando por sondeo */ } },
      onFatal: (why) => { if (sess === s && !s.leaving) { console.warn('[ruleta]', why); finishLeave(/cerrada|no existe/i.test(why) ? 'closed' : 'leave'); } },
      rng: opts.rng, ...(opts.rouletteTiming || {}),
    });
    // El chat y los avisos de «alguien apostó» viajan por el canal de la sala; si no hay Realtime, la mesa sigue por sondeo.
    try {
      channel = client.channel(`room:${room.id}`, { config: { broadcast: { self: false, ack: false }, presence: { key: myId } } });
      channel.on('broadcast', { event: 'chat' }, ({ payload }) => rl.onChat(payload));
      channel.on('broadcast', { event: 'poke' }, () => rl.poke());
      s.channel = channel;
      await subscribe(channel, null, 6000);
      channel.track({ userId: myId, host: false });
      trackLobby();
    } catch (e) { try { client.removeChannel?.(channel); } catch { /* ignore */ } channel = null; s.channel = null; }
    await rl.start();
  }

  async function joinRoom(ref) {
    const user = getUser();
    if (!user) return fail('Debes iniciar sesión');
    myId = String(user.id);
    if (typeof ref !== 'string' || !ref || ref.length > 64) return fail('Sala no válida');
    if (sess) {
      if (sess.roomId === ref || sess.code === ref.toUpperCase()) { resend(); return; }
      return fail('Ya estás sentado en otra sala. Sal primero.');
    }
    if (joining) return;
    joining = true;
    let joined = null;
    bindPageHide();
    try {
      const client = await withTimeout(getClient(), RPC_TIMEOUT_MS, 'No hay conexión con el servidor. Inténtalo de nuevo.');
      let roomId = ref;
      if (!UUID_RE.test(ref)) roomId = (await withTimeout(sbRpc('room_by_code', { p_code: ref.toUpperCase() }, client), RPC_TIMEOUT_MS, 'No hay conexión con el servidor. Inténtalo de nuevo.'))?.room?.id;
      if (!roomId) throw sbErr('La sala no existe', 404);
      // Idempotente: si ya estamos sentados en esta sala (F5, reconexión) devuelve el asiento sin cobrar otra vez.
      const doJoin = () => withTimeout(sbRpc('room_join', { p_room: roomId }, client), RPC_TIMEOUT_MS, 'El servidor no responde. Inténtalo de nuevo.');
      let res;
      try { res = await doJoin(); } catch (e) {
        // Asiento colgado en otra sala (pestaña muerta): se liquida y se reintenta una vez.
        if (/otra sala/i.test(errMsg(e)) && await reapSeats(client, myId, storage()) > 0) res = await doJoin(); else throw e;
      }
      const room = res?.room || {};
      room.id = room.id || roomId;
      joined = { client, roomId: room.id };
      if (room.mode === 'roulette') { await startRoulette(client, room, res, ref); return; } // la BD manda: sin anfitrión
      const host = isHostOf(room, myId);
      let restore = null;
      if (host) {
        // F5 del anfitrión: la partida está en el almacenamiento del navegador. Si pasó más de la espera de los invitados,
        // ellos ya se habrán ido y cobrado: no se resucita nada viejo, la sala se cierra (el catch hace room_leave) y se borra la copia.
        const snap = readHostSnap(storage(), room.id, myId);
        if (snap) {
          if (Date.now() - snap.savedAt <= gt.hostReturnMs) restore = snap;
          else { writeHostSnap(storage(), room.id, null); throw sbErr('La sala se cerró mientras estabas fuera.', 410); }
        }
      }
      const player = await buildPlayer(client, Math.floor(Number(res?.chips) || 0));
      const channel = client.channel(`room:${room.id}`, { config: { broadcast: { self: false, ack: false }, presence: { key: myId } } });
      sess = { client, channel, roomId: room.id, code: ref.toUpperCase(), isHost: host, room, player, hostId: room.hostId != null ? String(room.hostId) : null, hostWait: null,
        gotRoom: false, gotState: false, leaving: false, finishing: false, hostRoom: null, retry: null, leaveTimer: null, heartbeat: null, mark: null, touch: null, settle: null };
      currentRoom = room.id;
      writeSeatMark(storage(), myId, room.id);
      sess.mark = setInterval(() => writeSeatMark(storage(), myId, room.id), SEAT_MARK_MS);
      const bc = (event, fn) => channel.on('broadcast', { event }, ({ payload }) => { try { fn(payload || {}); } catch (e) { console.error(e); } });

      if (host) {
        const [engine, arcana] = await Promise.all([loadEngine(room.mode), loadArcana()]);
        if (room.bots === undefined) {
          // El resumen de sala no lo trae; el anfitrión sí puede leer su fila (RLS) para saber si hay bots de relleno.
          try { room.bots = (await client.from('rooms').select('bots').eq('id', room.id).maybeSingle())?.data?.bots === true; } catch { room.bots = false; }
        }
        const offline = new Set();
        const hostRoom = createHostRoom({
          room, hostId: myId, engine, arcana, timing: hostTiming, rng: opts.rng, restore,
          persist: (snap) => writeHostSnap(storage(), room.id, snap),
          rpc: (name, args) => sbRpc(name, args, client),
          isOnline: (uid) => !offline.has(String(uid)),
          send: (msg) => {
            // Entrega local diferida: si un manejador de la mesa actuara en el acto, no debe reentrar en el bucle de sala.
            if (msg.to == null || String(msg.to) === myId) queueMicrotask(() => inbound(msg.t, msg));
            if (msg.to == null || String(msg.to) !== myId) channel.send({ type: 'broadcast', event: msg.t, payload: msg });
          },
          onClosed: () => clearInterval(sess?.heartbeat),
        });
        sess.hostRoom = hostRoom;
        bc('join', (p) => hostRoom.addPlayer(p.userId, p.player));
        bc('act', (p) => hostRoom.act(p.userId, p.action));
        bc('chat', (p) => hostRoom.chat(p.userId, p.text));
        bc('ready', (p) => hostRoom.ready(p.userId));
        bc('leave', (p) => hostRoom.leave(p.userId, 'leave'));
        // Un F5 abre la conexión nueva antes de que llegue el `leave` de la vieja: si la clave sigue presente, no está desconectado.
        const present = (key) => { try { return (channel.presenceState?.()[String(key)] || []).length > 0; } catch { return false; } };
        channel.on('presence', { event: 'leave' }, ({ key }) => { if (present(key)) return; offline.add(String(key)); hostRoom.presence(key, false); });
        channel.on('presence', { event: 'join' }, ({ key }) => { offline.delete(String(key)); hostRoom.presence(key, true); });
      } else {
        const s0 = sess;
        for (const ev of ['state', 'events', 'room', 'chat', 'left', 'closed', 'error']) bc(ev, (p) => inbound(ev, p));
        // El anfitrión se va de la presencia (F5, cierre o corte): mesa congelada y cuenta atrás; si vuelve, se sigue; si no, room_leave.
        channel.on('presence', { event: 'leave' }, ({ key }) => { if (s0.hostId && String(key) === s0.hostId && !hostPresent(s0)) hostGone(s0); });
        channel.on('presence', { event: 'join' }, ({ key }) => { if (s0.hostId && String(key) === s0.hostId) hostBack(s0, { rejoin: true }); });
        channel.on('presence', { event: 'sync' }, () => { if (s0.hostWait && hostPresent(s0)) hostBack(s0, { rejoin: true }); });
      }

      const onStatus = (st, ok) => { if (ok && sess?.gotRoom && !sess.isHost) sendJoin(); }; // re-suscripción: pedir estado de nuevo
      await subscribe(channel, onStatus);
      channel.track({ userId: myId, host });
      trackLobby();

      if (host) {
        const beat = () => sbRpc('room_heartbeat', { p_room: room.id }, client).catch((e) => console.warn('[sala] heartbeat', errMsg(e)));
        beat();
        sess.heartbeat = setInterval(beat, gt.heartbeatMs);
        const hr = sess.hostRoom;
        if (hr.restored) {
          // Partida restaurada: los invitados siguen sentados en ella. Pasado un momento (la presencia tarda en sincronizar),
          // los que no estén en el canal quedan «desconectados» y se les aplica la gracia normal.
          const s1 = sess;
          s1.settle = setTimeout(() => {
            const here = new Set(Object.keys(channel.presenceState?.() || {}));
            for (const uid of hr.humanIds()) if (uid !== myId && !here.has(uid)) { offline.add(uid); hr.presence(uid, false); }
          }, gt.presenceSettleMs);
          hr.resume();
        } else hr.addPlayer(myId, player);
        sess.touch = setInterval(() => hr.save(), SNAP_TOUCH_MS);
      } else {
        // Si el anfitrión aún no está escuchando, reintentamos; si no aparece, devolvemos el buy-in.
        const started = Date.now();
        const tick = () => {
          if (!sess || sess.gotRoom || sess.finishing) return;
          // Si el anfitrión acaba de irse (F5) hay una cuenta atrás en marcha (hostWait) y se sigue esperando; si no, se abandona.
          if (Date.now() - started >= gt.joinTimeoutMs && !sess.hostWait) { fail('El anfitrión de la sala no responde.'); finishLeave('error'); return; }
          sendJoin();
          sess.retry = setTimeout(tick, gt.joinRetryMs);
        };
        tick();
      }
    } catch (e) {
      console.warn('[sala] join', errMsg(e));
      const s = sess;
      if (s) { sess = null; currentRoom = null; clearInterval(s.heartbeat); stopTimers(s); s.hostRoom?.halt(); s.rl?.destroy(); try { s.client.removeChannel(s.channel); } catch { /* ignore */ } }
      if (joined) { try { await sbRpc('room_leave', { p_room: joined.roomId }, joined.client); } catch { /* ignore */ } }
      fail(errMsg(e));
    } finally { joining = false; }
  }

  const sendJoin = () => sess && !sess.isHost && sess.channel.send({ type: 'broadcast', event: 'join', payload: { userId: myId, player: sess.player } });
  function resend() {
    if (!sess) return;
    if (sess.rl) { sess.rl.resend(); return; }
    if (sess.isHost) sess.hostRoom?.addPlayer(myId, sess.player); else sendJoin();
  }

  function leave() {
    const s = sess;
    if (!s || s.leaving) return;
    s.leaving = true;
    if (s.rl) { s.rl.destroy(); finishLeave('leave'); return; }
    if (s.isHost) { s.hostRoom ? s.hostRoom.close('closed') : finishLeave('leave'); return; }
    s.channel.send({ type: 'broadcast', event: 'leave', payload: { userId: myId } });
    // El anfitrión guarda nuestras fichas y contesta `left`; si no contesta, salimos igualmente.
    s.leaveTimer = setTimeout(() => finishLeave('leave'), gt.leaveWaitMs);
  }

  function act(action) {
    if (!sess) return fail('No estás en una sala');
    if (sess.hostWait) return; // mesa congelada: el anfitrión no está
    if (sess.isHost) sess.hostRoom.act(myId, action);
    else sess.channel.send({ type: 'broadcast', event: 'act', payload: { userId: myId, action } });
  }
  function ready(msg) {
    if (!sess) return fail('No estás en una sala');
    if (sess.rl) return sess.rl.send({ t: 'ready', ready: msg?.ready });
    if (sess.hostWait) return;
    if (sess.isHost) sess.hostRoom.ready(myId);
    else sess.channel.send({ type: 'broadcast', event: 'ready', payload: { userId: myId } });
  }
  function chat(text) {
    if (!sess) return fail('No estás en una sala');
    if (sess.rl) return sess.rl.chat(text);
    if (sess.isHost) sess.hostRoom.chat(myId, text);
    else sess.channel.send({ type: 'broadcast', event: 'chat', payload: { userId: myId, from: getUser()?.username, text } });
  }

  const socket = {
    get status() { return status; },
    get isOpen() { return status === 'open'; },
    get presence() { return presence; },
    get room() { return currentRoom; },
    /** ¿Hay una sala (o un intento de entrar) en esta pestaña? */
    get busy() { return !!sess || joining; },
    connect() { want = true; if (status === 'closed') startLobby(); },
    disconnect() {
      want = false;
      const s = sess;
      const done = async () => {
        if (s) { s.leaving = true; try { s.isHost ? await s.hostRoom?.close('closed') : s.channel.send({ type: 'broadcast', event: 'leave', payload: { userId: myId } }); } catch { /* ignore */ } await finishLeave('leave', { silent: true }); }
        try { const c = await getClient(); if (lobby) await c.removeChannel(lobby); } catch { /* ignore */ }
        lobby = null; presence.clear(); allOnline = new Map(); friendSet.clear(); friendsLoaded = false;
      };
      const p = done();
      currentRoom = null; openWaiters = [];
      setStatus('closed');
      return p;
    },
    /** Sale de la sala actual (cobrando lo sincronizado) sin cerrar el lobby; útil antes de cerrar sesión. */
    async leaveAll() { const s = sess; if (!s) return; leave(); const t0 = Date.now(); while (sess === s && Date.now() - t0 < gt.leaveWaitMs + 2000) await new Promise((r) => setTimeout(r, 50)); },
    ready(timeout = 8000) {
      if (status === 'open') return Promise.resolve(true);
      this.connect();
      return new Promise((res) => { const t = setTimeout(() => res(false), timeout); openWaiters.push(() => { clearTimeout(t); res(true); }); });
    },
    send(obj, { queue = true } = {}) {
      void queue;
      switch (obj?.t) {
        case 'join': return void joinRoom(obj.roomId);
        case 'leave': return leave();
        case 'act': return act(obj.action);
        case 'chat': return chat(obj.text);
        case 'ready': return ready(obj);
        case 'bets': case 'clear': return sess?.rl ? sess.rl.send(obj) : fail('No estás en una sala de ruleta');
        default: return undefined; // ping, etc.
      }
    },
    join(roomId) { this.send({ t: 'join', roomId }); },
    leave() { this.send({ t: 'leave' }); },
    act(action) { this.send({ t: 'act', action }); },
    chat(text) { this.send({ t: 'chat', text }); },
    ready() { this.send({ t: 'ready' }); },
    on(type, fn) {
      if (!handlers.has(type)) handlers.set(type, new Set());
      handlers.get(type).add(fn);
      return () => this.off(type, fn);
    },
    off(type, fn) { handlers.get(type)?.delete(fn); },
    onPresence(fn) { presenceSubs.add(fn); return () => presenceSubs.delete(fn); },
    onStatus(fn) { statusSubs.add(fn); return () => statusSubs.delete(fn); },
    /** Nombres de mis amigos (los usa supabase-api al listar amigos) para filtrar la presencia global. */
    setFriends(names) { friendSet.clear(); for (const n of names || []) friendSet.add(n); friendsLoaded = true; recomputePresence({ notify: false }); },
    /** Solo pruebas. */
    _hostRoom: () => sess?.hostRoom || null,
    /** Lo que hace la página al ocultarse/cerrarse (pruebas: F5 simulado). */
    _pagehide: onPageHide,
    /** Pruebas: la pestaña muere sin cerrar la sala ni cobrar a nadie (se paran los temporizadores y se conserva la copia). */
    _halt() {
      const s = sess;
      want = false; sess = null; currentRoom = null; openWaiters = [];
      if (!s) return;
      clearTimeout(s.retry); clearTimeout(s.leaveTimer); clearInterval(s.heartbeat); stopTimers(s);
      s.hostRoom?.halt(); s.rl?.destroy();
    },
  };
  return socket;
}

export const socket = createSupabaseSocket();
store.subscribe((u) => { if (u) socket.connect(); else socket.disconnect(); });
export default socket;
