import { q, tx } from '../db.js';
import { HttpError } from '../http.js';
import {
  hashPassword, verifyPassword, dummyVerify, createSession, destroySession, sessionCookie, clearCookie,
  authLimiter, PASSWORD_MAX,
} from '../auth.js';
import { toUser, userByName } from '../users.js';
import { grantStarterCards } from '../shop.js';
import { ECONOMY } from '../../shared/packs.js';
import * as ws from '../ws.js';
import * as rooms from '../rooms.js';

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;

function limit(ctx) {
  if (!authLimiter.take(ctx.ip)) throw new HttpError(429, 'Demasiados intentos. Espera unos minutos.');
}

async function register(ctx) {
  limit(ctx);
  const { username, password } = ctx.body;
  if (typeof username !== 'string' || !USERNAME_RE.test(username)) {
    throw new HttpError(400, 'El usuario debe tener 3-20 caracteres: letras, números o _');
  }
  if (typeof password !== 'string' || password.length < 8) throw new HttpError(400, 'La contraseña debe tener al menos 8 caracteres');
  if (password.length > PASSWORD_MAX) throw new HttpError(400, 'La contraseña es demasiado larga');
  if (userByName(username)) throw new HttpError(409, 'Ese nombre de usuario ya está en uso');
  const passHash = await hashPassword(password);
  let userId;
  try {
    userId = tx(() => {
      const r = q(`INSERT INTO users (username, pass_hash, balance, created_at) VALUES (?, ?, ?, ?)`)
        .run(username, passHash, ECONOMY.startBalance, Date.now());
      const id = Number(r.lastInsertRowid);
      q('INSERT INTO stats (user_id) VALUES (?)').run(id);
      grantStarterCards(id);
      return id;
    });
  } catch (e) {
    if (/UNIQUE/i.test(String(e.message))) throw new HttpError(409, 'Ese nombre de usuario ya está en uso');
    throw e;
  }
  const token = createSession(userId);
  ctx.setCookie(sessionCookie(token));
  return { user: toUser(q('SELECT * FROM users WHERE id = ?').get(userId)) };
}

async function login(ctx) {
  limit(ctx);
  const { username, password } = ctx.body;
  const fail = () => new HttpError(401, 'Usuario o contraseña incorrectos');
  if (typeof username !== 'string' || typeof password !== 'string' || password.length > PASSWORD_MAX || !USERNAME_RE.test(username)) {
    await dummyVerify('x');
    throw fail();
  }
  const row = userByName(username);
  if (!row) { await dummyVerify(password); throw fail(); }
  if (!(await verifyPassword(password, row.pass_hash))) throw fail();
  const token = createSession(row.id);
  ctx.setCookie(sessionCookie(token));
  return { user: toUser(row) };
}

function logout(ctx) {
  if (ctx.session) {
    const userId = ctx.user.id;
    destroySession(ctx.session.sid);
    ws.closeSession(ctx.session.sid);
    if (!ws.isOnline(userId)) rooms.leaveUser(userId, 'logout');
  }
  ctx.setCookie(clearCookie());
  return { ok: true };
}

export const routes = [
  ['POST', '/api/auth/register', register, { auth: 'none' }],
  ['POST', '/api/auth/login', login, { auth: 'none' }],
  ['POST', '/api/auth/logout', logout, { auth: 'optional' }],
];
