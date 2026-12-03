// Misma interfaz y mismos mensajes que socket.js (room, state, events, chat, left, error, presence, _open, _close),
// pero sobre Supabase Realtime. Sala host-autoritativa: el creador ejecuta el motor (host-room.js) y el resto
// habla con él por broadcast en el canal `room:<id>`. Presencia global en el canal `lobby`.
import { store } from '../store.js';
import { getClient as defaultGetClient, rpc as sbRpc, toSbError } from './supabase-client.js';
import { createHostRoom, HEARTBEAT_MS } from './host-room.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const defaultLoadEngine = (mode) => import(`../../shared/engine/${mode}.js`);
const defaultLoadArcana = async () => (await import('../../shared/arcana.js')).ARCANA;
const NO_RT = 'No hay conexión en tiempo real con el servidor.';

function subscribe(ch, onStatus, timeout = 10000) {
  return new Promise((resolve, reject) => {
    let done = false;
    const to = setTimeout(() => { if (!done) { done = true; reject(new Error(NO_RT)); } }, timeout);
    ch.subscribe((status, err) => {
      if (status === 'SUBSCRIBED') { if (!done) { done = true; clearTimeout(to); resolve(); } else onStatus?.(status, true); } // las siguientes = reconexión
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        if (!done) { done = true; clearTimeout(to); reject(err instanceof Error ? err : new Error(NO_RT)); }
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
  const gt = { joinRetryMs: 1500, joinTimeoutMs: 7000, leaveWaitMs: 3000, heartbeatMs: HEARTBEAT_MS, ...(opts.guestTiming || {}) };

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
      case 'state': sess.gotState = true; dispatch({ t: 'state', view: p.view }); break;
      case 'events': dispatch({ t: 'events', events: p.events }); break;
      case 'room': sess.gotRoom = true; clearTimeout(sess.retry); dispatch({ t: 'room', room: p.room }); break;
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
    clearTimeout(s.retry); clearTimeout(s.leaveTimer); clearInterval(s.heartbeat);
    let refunded = 0, balance;
    try {
      const r = await sbRpc('room_leave', { p_room: s.roomId }, s.client);
      refunded = Math.max(0, Number(r?.refunded) || 0);
      balance = r?.balance;
    } catch (e) { console.warn('[sala] room_leave', errMsg(e)); }
    try { await s.channel?.unsubscribe?.(); } catch { /* ignore */ }
    try { s.client.removeChannel?.(s.channel); } catch { /* ignore */ }
    if (sess === s) { sess = null; currentRoom = null; trackLobby(); }
    if (!silent) dispatch({ t: 'left', reason, refunded, balance });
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
    try {
      const client = await getClient();
      let roomId = ref;
      if (!UUID_RE.test(ref)) roomId = (await sbRpc('room_by_code', { p_code: ref.toUpperCase() }, client))?.room?.id;
      if (!roomId) throw new Error('La sala no existe');
      const res = await sbRpc('room_join', { p_room: roomId }, client); // buy-in: se descuenta del saldo al sentarse
      const room = res?.room || {};
      room.id = room.id || roomId;
      joined = { client, roomId: room.id };
      const host = isHostOf(room, myId);
      const player = await buildPlayer(client, Math.floor(Number(res?.chips) || 0));
      const channel = client.channel(`room:${room.id}`, { config: { broadcast: { self: false, ack: false }, presence: { key: myId } } });
      sess = { client, channel, roomId: room.id, code: ref.toUpperCase(), isHost: host, room, player, gotRoom: false, gotState: false, leaving: false, finishing: false, hostRoom: null, retry: null, leaveTimer: null, heartbeat: null };
      currentRoom = room.id;
      const bc = (event, fn) => channel.on('broadcast', { event }, ({ payload }) => { try { fn(payload || {}); } catch (e) { console.error(e); } });

      if (host) {
        const [engine, arcana] = await Promise.all([loadEngine(room.mode), loadArcana()]);
        if (room.bots === undefined) {
          // El resumen de sala no lo trae; el anfitrión sí puede leer su fila (RLS) para saber si hay bots de relleno.
          try { room.bots = (await client.from('rooms').select('bots').eq('id', room.id).maybeSingle())?.data?.bots === true; } catch { room.bots = false; }
        }
        const offline = new Set();
        const hostRoom = createHostRoom({
          room, hostId: myId, engine, arcana, timing: hostTiming, rng: opts.rng,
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
        bc('leave', (p) => hostRoom.leave(p.userId, 'leave'));
        channel.on('presence', { event: 'leave' }, ({ key }) => { offline.add(String(key)); hostRoom.presence(key, false); });
        channel.on('presence', { event: 'join' }, ({ key }) => { offline.delete(String(key)); hostRoom.presence(key, true); });
      } else {
        for (const ev of ['state', 'events', 'room', 'chat', 'left', 'closed', 'error']) bc(ev, (p) => inbound(ev, p));
      }

      const onStatus = (st, ok) => { if (ok && sess?.gotRoom && !sess.isHost) sendJoin(); }; // re-suscripción: pedir estado de nuevo
      await subscribe(channel, onStatus);
      channel.track({ userId: myId });
      trackLobby();

      if (host) {
        const beat = () => sbRpc('room_heartbeat', { p_room: room.id }, client).catch((e) => console.warn('[sala] heartbeat', errMsg(e)));
        beat();
        sess.heartbeat = setInterval(beat, gt.heartbeatMs);
        sess.hostRoom.addPlayer(myId, player);
      } else {
        // Si el anfitrión aún no está escuchando, reintentamos; si no aparece, devolvemos el buy-in.
        const started = Date.now();
        const tick = () => {
          if (!sess || sess.gotRoom || sess.finishing) return;
          if (Date.now() - started >= gt.joinTimeoutMs) { fail('El anfitrión de la sala no responde.'); finishLeave('error'); return; }
          sendJoin();
          sess.retry = setTimeout(tick, gt.joinRetryMs);
        };
        tick();
      }
    } catch (e) {
      console.warn('[sala] join', errMsg(e));
      const s = sess;
      if (s) { sess = null; currentRoom = null; clearInterval(s.heartbeat); try { s.client.removeChannel(s.channel); } catch { /* ignore */ } }
      if (joined) { try { await sbRpc('room_leave', { p_room: joined.roomId }, joined.client); } catch { /* ignore */ } }
      fail(errMsg(e));
    } finally { joining = false; }
  }

  const sendJoin = () => sess && !sess.isHost && sess.channel.send({ type: 'broadcast', event: 'join', payload: { userId: myId, player: sess.player } });
  function resend() {
    if (!sess) return;
    if (sess.isHost) sess.hostRoom?.addPlayer(myId, sess.player); else sendJoin();
  }

  function leave() {
    const s = sess;
    if (!s || s.leaving) return;
    s.leaving = true;
    if (s.isHost) { s.hostRoom ? s.hostRoom.close('closed') : finishLeave('leave'); return; }
    s.channel.send({ type: 'broadcast', event: 'leave', payload: { userId: myId } });
    // El anfitrión guarda nuestras fichas y contesta `left`; si no contesta, salimos igualmente.
    s.leaveTimer = setTimeout(() => finishLeave('leave'), gt.leaveWaitMs);
  }

  function act(action) {
    if (!sess) return fail('No estás en una sala');
    if (sess.isHost) sess.hostRoom.act(myId, action);
    else sess.channel.send({ type: 'broadcast', event: 'act', payload: { userId: myId, action } });
  }
  function chat(text) {
    if (!sess) return fail('No estás en una sala');
    if (sess.isHost) sess.hostRoom.chat(myId, text);
    else sess.channel.send({ type: 'broadcast', event: 'chat', payload: { userId: myId, from: getUser()?.username, text } });
  }

  const socket = {
    get status() { return status; },
    get isOpen() { return status === 'open'; },
    get presence() { return presence; },
    get room() { return currentRoom; },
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
        default: return undefined; // ping, etc.
      }
    },
    join(roomId) { this.send({ t: 'join', roomId }); },
    leave() { this.send({ t: 'leave' }); },
    act(action) { this.send({ t: 'act', action }); },
    chat(text) { this.send({ t: 'chat', text }); },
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
  };
  return socket;
}

export const socket = createSupabaseSocket();
store.subscribe((u) => { if (u) socket.connect(); else socket.disconnect(); });
export default socket;
