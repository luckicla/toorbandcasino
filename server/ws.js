// WebSocket RFC 6455 a mano (sin dependencias).
import { createHash } from 'node:crypto';
import { q } from './db.js';
import { authenticate } from './auth.js';
import { parseCookies, clientIp } from './http.js';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
export const MAX_FRAME = 64 * 1024;
const MAX_CONNS_PER_USER = 5;
const MAX_CONNS_PER_IP = 30;
const MAX_CONNS_TOTAL = 2000;
const PING_EVERY = 25_000;
const DEAD_AFTER = 70_000;
const MAX_BACKLOG = 1024 * 1024;

/** conns por usuario */
const byUser = new Map(); // userId -> Set<Conn>
const byIp = new Map();
const all = new Set();
let total = 0;

let onMessage = () => {};
let onConnect = () => {};
let onDisconnect = () => {};
export function setHandlers(h) {
  if (h.onMessage) onMessage = h.onMessage;
  if (h.onConnect) onConnect = h.onConnect;
  if (h.onDisconnect) onDisconnect = h.onDisconnect;
}

function allowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  const env = (process.env.ORIGIN || '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
  if (env.length) return env.includes(origin.replace(/\/+$/, ''));
  let u;
  try { u = new URL(origin); } catch { return false; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  return u.host.toLowerCase() === String(req.headers.host || '').toLowerCase();
}

function reject(socket, code, text) {
  try { socket.write(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); } catch { /* nada */ }
  socket.destroy();
}

export function handleUpgrade(req, socket) {
  socket.on('error', () => {});
  let pathname;
  try { pathname = new URL(req.url, 'http://x').pathname; } catch { return reject(socket, 400, 'Bad Request'); }
  if (pathname !== '/ws') return reject(socket, 404, 'Not Found');
  if (req.method !== 'GET') return reject(socket, 405, 'Method Not Allowed');
  const up = String(req.headers.upgrade || '').toLowerCase();
  const conn = String(req.headers.connection || '').toLowerCase();
  const key = req.headers['sec-websocket-key'];
  if (up !== 'websocket' || !conn.includes('upgrade') || req.headers['sec-websocket-version'] !== '13'
    || typeof key !== 'string' || Buffer.from(key, 'base64').length !== 16) return reject(socket, 400, 'Bad Request');
  if (!allowedOrigin(req)) return reject(socket, 403, 'Forbidden');
  const auth = authenticate(req);
  if (!auth) return reject(socket, 401, 'Unauthorized');
  const ip = clientIp(req);
  if (total >= MAX_CONNS_TOTAL || (byIp.get(ip) || 0) >= MAX_CONNS_PER_IP
    || (byUser.get(auth.user.id)?.size || 0) >= MAX_CONNS_PER_USER) return reject(socket, 429, 'Too Many Requests');

  const accept = createHash('sha1').update(key + GUID).digest('base64');
  socket.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`, '', ''].join('\r\n'));
  socket.setNoDelay(true);
  socket.setTimeout(0);
  new Conn(socket, auth, ip);
}

class Conn {
  constructor(socket, auth, ip) {
    this.socket = socket;
    this.user = auth.user;
    this.userId = auth.user.id;
    this.sid = auth.sid;
    this.ip = ip;
    this.buf = Buffer.alloc(0);
    this.frags = [];
    this.fragBytes = 0;
    this.fragOp = 0;
    this.closed = false;
    this.lastSeen = Date.now();
    this.tokens = 40; // cubo de mensajes: ráfaga 40, 20/s
    this.tokenAt = Date.now();
    all.add(this);
    total++;
    byIp.set(ip, (byIp.get(ip) || 0) + 1);
    if (!byUser.has(this.userId)) byUser.set(this.userId, new Set());
    byUser.get(this.userId).add(this);
    socket.on('data', (d) => this.onData(d));
    socket.on('end', () => { this.cleanup(); socket.end(); });
    socket.on('close', () => this.cleanup());
    socket.on('error', () => this.cleanup());
    this.pinger = setInterval(() => {
      if (Date.now() - this.lastSeen > DEAD_AFTER) { this.terminate(); return; }
      this.sendFrame(0x9, Buffer.alloc(0));
    }, PING_EVERY);
    this.pinger.unref();
    try { onConnect(this); } catch (e) { console.error('ws onConnect', e.message); }
  }

  cleanup() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.pinger);
    all.delete(this);
    total--;
    const n = (byIp.get(this.ip) || 1) - 1;
    if (n <= 0) byIp.delete(this.ip); else byIp.set(this.ip, n);
    const set = byUser.get(this.userId);
    if (set) { set.delete(this); if (!set.size) byUser.delete(this.userId); }
    try { onDisconnect(this); } catch (e) { console.error('ws onDisconnect', e.message); }
  }

  terminate() { this.socket.destroy(); this.cleanup(); }

  onData(chunk) {
    this.lastSeen = Date.now();
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    try {
      for (;;) {
        const r = this.parseFrame();
        if (r === 'more') break;
        if (this.closed) return;
      }
    } catch (e) {
      this.close(e.wsCode || 1002, e.wsReason || 'Protocol error');
    }
  }

  /** Procesa un frame del buffer. Devuelve 'more' si faltan bytes. */
  parseFrame() {
    const b = this.buf;
    if (b.length < 2) return 'more';
    const b0 = b[0], b1 = b[1];
    const fin = (b0 & 0x80) !== 0;
    if (b0 & 0x70) throw wsErr(1002, 'RSV bits');
    const op = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    if (!masked) throw wsErr(1002, 'Unmasked client frame');
    let len = b1 & 0x7f;
    let off = 2;
    if (len === 126) {
      if (b.length < 4) return 'more';
      len = b.readUInt16BE(2); off = 4;
    } else if (len === 127) {
      if (b.length < 10) return 'more';
      const big = b.readBigUInt64BE(2);
      if (big > BigInt(MAX_FRAME)) throw wsErr(1009, 'Frame too large');
      len = Number(big); off = 10;
    }
    if (len > MAX_FRAME) throw wsErr(1009, 'Frame too large');
    const isControl = op >= 0x8;
    if (isControl && (!fin || len > 125)) throw wsErr(1002, 'Bad control frame');
    if (b.length < off + 4 + len) return 'more';
    const mask = b.subarray(off, off + 4);
    const payload = Buffer.from(b.subarray(off + 4, off + 4 + len));
    for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
    this.buf = b.subarray(off + 4 + len);

    switch (op) {
      case 0x0: // continuación
        if (!this.fragOp) throw wsErr(1002, 'Unexpected continuation');
        this.fragBytes += payload.length;
        if (this.fragBytes > MAX_FRAME) throw wsErr(1009, 'Message too large');
        this.frags.push(payload);
        if (fin) { const m = Buffer.concat(this.frags); this.frags = []; this.fragBytes = 0; const o = this.fragOp; this.fragOp = 0; this.deliver(o, m); }
        break;
      case 0x1:
      case 0x2:
        if (this.fragOp) throw wsErr(1002, 'Expected continuation');
        if (fin) this.deliver(op, payload);
        else { this.fragOp = op; this.frags = [payload]; this.fragBytes = payload.length; }
        break;
      case 0x8: {
        let code = 1005;
        if (payload.length >= 2) code = payload.readUInt16BE(0);
        if (payload.length === 1) throw wsErr(1002, 'Bad close');
        this.close(code === 1005 || code < 1000 || code === 1004 || code === 1006 || code > 4999 ? 1000 : code);
        break;
      }
      case 0x9: this.sendFrame(0xa, payload); break;
      case 0xa: break;
      default: throw wsErr(1002, 'Bad opcode');
    }
    return 'ok';
  }

  deliver(op, payload) {
    if (op !== 0x1) throw wsErr(1003, 'Binary not supported');
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(payload); } catch { throw wsErr(1007, 'Invalid UTF-8'); }
    // Límite de mensajes por segundo
    const now = Date.now();
    this.tokens = Math.min(40, this.tokens + ((now - this.tokenAt) / 1000) * 20);
    this.tokenAt = now;
    if (this.tokens < 1) throw wsErr(1008, 'Rate limit');
    this.tokens -= 1;
    let msg;
    try { msg = JSON.parse(text); } catch { this.send({ t: 'error', error: 'Mensaje no válido' }); return; }
    if (!msg || typeof msg !== 'object' || Array.isArray(msg) || typeof msg.t !== 'string') {
      this.send({ t: 'error', error: 'Mensaje no válido' });
      return;
    }
    if (msg.t === 'ping') { this.send({ t: 'pong' }); return; }
    // Revalida la sesión (logout/caducidad)
    const s = q('SELECT 1 AS ok FROM sessions WHERE id = ? AND expires_at > ?').get(this.sid, Date.now());
    if (!s) { this.close(1008, 'Session ended'); return; }
    try { onMessage(this, msg); } catch (e) {
      console.error('ws handler', e);
      this.send({ t: 'error', error: 'Error interno' });
    }
  }

  send(obj) {
    if (this.closed) return false;
    return this.sendFrame(0x1, Buffer.from(JSON.stringify(obj)));
  }

  sendFrame(op, payload) {
    if (this.closed || this.socket.destroyed) return false;
    if (this.socket.writableLength > MAX_BACKLOG) { this.terminate(); return false; }
    const len = payload.length;
    let head;
    if (len < 126) head = Buffer.from([0x80 | op, len]);
    else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(len, 2); }
    else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
    try { this.socket.write(Buffer.concat([head, payload])); } catch { return false; }
    return true;
  }

  close(code = 1000, reason = '') {
    if (this.closed) return;
    const r = Buffer.from(reason).subarray(0, 100);
    const p = Buffer.alloc(2 + r.length);
    p.writeUInt16BE(code, 0);
    r.copy(p, 2);
    this.sendFrame(0x8, p);
    this.cleanup();
    this.socket.end();
    setTimeout(() => this.socket.destroy(), 2000).unref();
  }
}

function wsErr(code, reason) {
  const e = new Error(reason);
  e.wsCode = code; e.wsReason = reason;
  return e;
}

// --- API para el resto del servidor ---
export const isOnline = (userId) => (byUser.get(userId)?.size || 0) > 0;
export const connCount = (userId) => byUser.get(userId)?.size || 0;

export function sendToUser(userId, obj) {
  const set = byUser.get(userId);
  if (!set) return;
  for (const c of set) c.send(obj);
}

export function closeSession(sid) {
  for (const c of [...all]) if (c.sid === sid) c.close(1008, 'Session ended');
}

export function closeUserSessionsExcept(userId, keepSid) {
  for (const c of [...(byUser.get(userId) || [])]) if (c.sid !== keepSid) c.close(1008, 'Session ended');
}

export function closeAll() {
  for (const c of [...all]) c.close(1001, 'Server shutting down');
}

// Presencia de amigos: lista [{username,online,roomId}] para un usuario.
let roomIdOf = () => null;
export function setRoomLookup(fn) { roomIdOf = fn; }

export function presenceFor(userId) {
  const rows = q(`SELECT u.id, u.username FROM friendships f JOIN users u
                    ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
                  WHERE f.status = 'accepted' AND (f.requester_id = ? OR f.addressee_id = ?)`).all(userId, userId, userId);
  return rows.map((r) => ({ username: r.username, online: isOnline(r.id), roomId: isOnline(r.id) ? roomIdOf(r.id) : null }));
}

export function sendPresence(userId) {
  if (!isOnline(userId)) return;
  sendToUser(userId, { t: 'presence', friends: presenceFor(userId) });
}

/** Avisa a los amigos conectados de userId de que ha cambiado su estado. */
export function notifyFriendsOf(userId) {
  const rows = q(`SELECT CASE WHEN requester_id = ? THEN addressee_id ELSE requester_id END AS fid
                  FROM friendships WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)`).all(userId, userId, userId);
  for (const r of rows) sendPresence(r.fid);
}
