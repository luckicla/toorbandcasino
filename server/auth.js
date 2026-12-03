// Autenticación: scrypt, sesiones con token hasheado, cookies, rate-limit.
import { scrypt, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { q } from './db.js';
import { parseCookies } from './http.js';

const scryptAsync = promisify(scrypt);

export const COOKIE_NAME = 'tbc_session';
export const SESSION_MS = 30 * 24 * 3600 * 1000;
const ROTATE_MS = 24 * 3600 * 1000;
const PREV_GRACE_MS = 60 * 1000;
const MAX_SESSIONS_PER_USER = 10;

const N = 16384, R = 8, P = 1, KEYLEN = 64;
export const PASSWORD_MAX = 128;

export const sha256 = (s) => createHash('sha256').update(s).digest('hex');

async function derive(password, salt, n = N, r = R, p = P) {
  return scryptAsync(String(password).normalize('NFKC'), salt, KEYLEN, { N: n, r, p, maxmem: 128 * n * r + 1024 * 1024 });
}

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await derive(password, salt);
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export async function verifyPassword(password, stored) {
  const parts = String(stored).split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltB, hashB] = parts;
  const nn = Number(n), rr = Number(r), pp = Number(p);
  if (![nn, rr, pp].every(Number.isInteger) || nn > 1 << 17 || nn < 1024) return false;
  const salt = Buffer.from(saltB, 'base64');
  const expected = Buffer.from(hashB, 'base64');
  const got = await derive(password, salt, nn, rr, pp);
  return got.length === expected.length && timingSafeEqual(got, expected);
}

let dummyPromise = null;
/** Verificación contra un hash falso para igualar tiempos cuando el usuario no existe. */
export async function dummyVerify(password) {
  dummyPromise ??= hashPassword('tbc-dummy-password');
  await verifyPassword(password, await dummyPromise);
  return false;
}

// --- Cookies ---
export function sessionCookie(token, maxAgeMs = SESSION_MS) {
  let c = `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(maxAgeMs / 1000)}`;
  if (process.env.COOKIE_SECURE === '1') c += '; Secure';
  return c;
}
export const clearCookie = () => sessionCookie('', 0);

// --- Sesiones ---
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export function createSession(userId) {
  const now = Date.now();
  const token = randomBytes(32).toString('base64url');
  q(`INSERT INTO sessions (user_id, token_hash, created_at, rotated_at, expires_at) VALUES (?, ?, ?, ?, ?)`)
    .run(userId, sha256(token), now, now, now + SESSION_MS);
  // Limita sesiones por usuario: borra las más antiguas.
  q(`DELETE FROM sessions WHERE user_id = ? AND id NOT IN
       (SELECT id FROM sessions WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?)`)
    .run(userId, userId, MAX_SESSIONS_PER_USER);
  return token;
}

/** Devuelve { user (fila), sid, setCookie|null } o null. Rota el token cada 24 h. */
export function authenticate(req) {
  const tok = parseCookies(req.headers.cookie)[COOKIE_NAME];
  if (!tok || !TOKEN_RE.test(tok)) return null;
  const h = sha256(tok);
  const now = Date.now();
  const s = q(`SELECT id, user_id, token_hash, rotated_at FROM sessions
               WHERE expires_at > ? AND (token_hash = ? OR (prev_hash = ? AND prev_until > ?))`).get(now, h, h, now);
  if (!s) return null;
  const user = q('SELECT * FROM users WHERE id = ?').get(s.user_id);
  if (!user) return null;
  let setCookie = null;
  if (s.token_hash === h && now - s.rotated_at > ROTATE_MS) {
    const nt = randomBytes(32).toString('base64url');
    q(`UPDATE sessions SET prev_hash = token_hash, prev_until = ?, token_hash = ?, rotated_at = ?, expires_at = ? WHERE id = ?`)
      .run(now + PREV_GRACE_MS, sha256(nt), now, now + SESSION_MS, s.id);
    setCookie = sessionCookie(nt);
  }
  return { user, sid: s.id, setCookie };
}

export const destroySession = (sid) => q('DELETE FROM sessions WHERE id = ?').run(sid);
export const destroyOtherSessions = (userId, keepSid) =>
  q('DELETE FROM sessions WHERE user_id = ? AND id <> ?').run(userId, keepSid);
export const purgeExpiredSessions = () => q('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());

// --- Rate limit (ventana deslizante en memoria) ---
export function createRateLimiter({ max, windowMs }) {
  const hits = new Map();
  const timer = setInterval(() => {
    const cut = Date.now() - windowMs;
    for (const [k, arr] of hits) {
      const f = arr.filter((t) => t > cut);
      if (f.length) hits.set(k, f); else hits.delete(k);
    }
  }, Math.min(windowMs, 60000));
  timer.unref();
  return {
    /** true si se permite (y cuenta el intento). */
    take(key) {
      const now = Date.now();
      const arr = (hits.get(key) || []).filter((t) => t > now - windowMs);
      if (arr.length >= max) { hits.set(key, arr); return false; }
      arr.push(now);
      hits.set(key, arr);
      return true;
    },
    reset() { hits.clear(); },
    stop() { clearInterval(timer); },
  };
}

const envInt = (k, d) => { const v = Number(process.env[k]); return Number.isFinite(v) && v > 0 ? v : d; };
export const authLimiter = createRateLimiter({ max: envInt('RL_AUTH_MAX', 10), windowMs: 5 * 60 * 1000 });
export const apiLimiter = createRateLimiter({ max: envInt('RL_API_MAX', 600), windowMs: 60 * 1000 });
