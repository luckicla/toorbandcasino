// WebSocket singleton: reconexión con backoff, suscripción por tipo y presencia de amigos.
// Con Supabase configurado (js/config.js) se exporta en su lugar el adaptador Realtime (backend/supabase-socket.js),
// con la misma interfaz y los mismos mensajes.
import { store } from './store.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const handlers = new Map();         // tipo → Set<fn>
const presence = new Map();         // username → { online, roomId }
const presenceSubs = new Set();
const statusSubs = new Set();
const outbox = [];
let ws = null;
let want = false;
let attempts = 0;
let retryTimer = 0;
let pingTimer = 0;
let status = 'closed';              // 'connecting' | 'open' | 'closed'
let currentRoom = null;
let openWaiters = [];

function setStatus(s) { status = s; for (const f of [...statusSubs]) try { f(s); } catch (e) { console.error(e); } }
function dispatch(msg) {
  for (const fn of [...(handlers.get(msg.t) || [])]) try { fn(msg); } catch (e) { console.error(e); }
  for (const fn of [...(handlers.get('*') || [])]) try { fn(msg); } catch (e) { console.error(e); }
}

function open() {
  if (!want || ws) return;
  setStatus('connecting');
  const u = new URL('../ws', import.meta.url);   // relativo a la carpeta del sitio
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
  try { ws = new WebSocket(u.href); } catch { schedule(); return; }
  ws.addEventListener('open', () => {
    attempts = 0;
    setStatus('open');
    for (const w of openWaiters) w();
    openWaiters = [];
    while (outbox.length) ws.send(outbox.shift());
    clearInterval(pingTimer);
    pingTimer = setInterval(() => nodeSocket.send({ t: 'ping' }, { queue: false }), 25000);
    // Tras reconectar, volvemos a la sala en la que estábamos.
    if (currentRoom) rawSend({ t: 'join', roomId: currentRoom });
    dispatch({ t: '_open' });
  });
  ws.addEventListener('message', (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    if (!msg || typeof msg.t !== 'string') return;
    if (msg.t === 'presence') {
      presence.clear();
      for (const f of msg.friends || []) presence.set(f.username, { online: !!f.online, roomId: f.roomId ?? null });
      for (const fn of [...presenceSubs]) try { fn(presence); } catch (e) { console.error(e); }
    }
    dispatch(msg);
  });
  ws.addEventListener('close', () => {
    ws = null;
    clearInterval(pingTimer);
    setStatus('closed');
    dispatch({ t: '_close' });
    if (want) schedule();
  });
  ws.addEventListener('error', () => { try { ws?.close(); } catch {} });
}

function schedule() {
  clearTimeout(retryTimer);
  const delay = Math.min(15000, 600 * 2 ** attempts) + Math.random() * 400;
  attempts++;
  retryTimer = setTimeout(open, delay);
}

function rawSend(obj) {
  const s = JSON.stringify(obj);
  if (ws && ws.readyState === 1) ws.send(s); else outbox.push(s);
}

const nodeSocket = {
  get status() { return status; },
  get isOpen() { return status === 'open'; },
  get presence() { return presence; },
  get room() { return currentRoom; },
  connect() { want = true; if (!ws) open(); },
  disconnect() {
    want = false; clearTimeout(retryTimer); clearInterval(pingTimer);
    currentRoom = null; outbox.length = 0; presence.clear();
    try { ws?.close(); } catch {}
    ws = null; setStatus('closed');
  },
  /** Promesa que se resuelve cuando el socket está abierto. */
  ready(timeout = 8000) {
    if (status === 'open') return Promise.resolve(true);
    this.connect();
    return new Promise((res) => { const t = setTimeout(() => res(false), timeout); openWaiters.push(() => { clearTimeout(t); res(true); }); });
  },
  /** Envía {t:...}. Si no está abierto, lo encola (salvo queue:false). */
  send(obj, { queue = true } = {}) {
    if (!queue && !(ws && ws.readyState === 1)) return;
    if (obj?.t === 'join') currentRoom = obj.roomId;
    if (obj?.t === 'leave') currentRoom = null;
    rawSend(obj);
  },
  join(roomId) { this.send({ t: 'join', roomId }); },
  leave() { this.send({ t: 'leave' }); },
  act(action) { this.send({ t: 'act', action }); },
  chat(text) { this.send({ t: 'chat', text }); },
  /** Suscribe a un tipo de mensaje ('room','state','events','chat','error','presence','pong','_open','_close' o '*'). Devuelve función para desuscribir. */
  on(type, fn) {
    if (!handlers.has(type)) handlers.set(type, new Set());
    handlers.get(type).add(fn);
    return () => this.off(type, fn);
  },
  off(type, fn) { handlers.get(type)?.delete(fn); },
  onPresence(fn) { presenceSubs.add(fn); return () => presenceSubs.delete(fn); },
  onStatus(fn) { statusSubs.add(fn); return () => statusSubs.delete(fn); },
};

const useSupabase = !!(SUPABASE_URL && SUPABASE_ANON_KEY);
if (!useSupabase) store.subscribe((u) => { if (u) nodeSocket.connect(); else nodeSocket.disconnect(); });
export const socket = useSupabase ? (await import('./backend/supabase-socket.js')).socket : nodeSocket;
export default socket;
