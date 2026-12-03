import { randomBytes } from 'node:crypto';
import { writeFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { q, tx, AVATAR_DIR } from '../db.js';
import { HttpError } from '../http.js';
import { hashPassword, verifyPassword, destroyOtherSessions, PASSWORD_MAX } from '../auth.js';
import { toUser, cleanText, userById } from '../users.js';
import { ECONOMY } from '../../shared/packs.js';
import * as ws from '../ws.js';

const me = (ctx) => ({ user: toUser(ctx.user) });

function patchMe(ctx) {
  const { displayName, bio } = ctx.body;
  const sets = [];
  const vals = [];
  if (displayName !== undefined) {
    if (typeof displayName !== 'string') throw new HttpError(400, 'Nombre no válido');
    const d = cleanText(displayName);
    if (d.length > 32) throw new HttpError(400, 'El nombre admite hasta 32 caracteres');
    sets.push('display_name = ?'); vals.push(d || null);
  }
  if (bio !== undefined) {
    if (typeof bio !== 'string') throw new HttpError(400, 'Bio no válida');
    const b = cleanText(bio, { multiline: true });
    if (b.length > 280) throw new HttpError(400, 'La bio admite hasta 280 caracteres');
    sets.push('bio = ?'); vals.push(b);
  }
  if (sets.length) q(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...vals, ctx.user.id);
  return { user: toUser(userById(ctx.user.id)) };
}

const AVATAR_MAX = 512 * 1024;
const EXT = { png: 'png', jpeg: 'jpg', webp: 'webp' };

function sniff(buf) {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.length >= 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

function avatar(ctx) {
  const { dataUrl } = ctx.body;
  if (typeof dataUrl !== 'string' || dataUrl.length > 800 * 1024) throw new HttpError(400, 'Imagen no válida');
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!m) throw new HttpError(400, 'Formato no válido (PNG, JPEG o WebP)');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length === 0 || buf.length > AVATAR_MAX) throw new HttpError(400, 'La imagen no puede superar 512 KB');
  const kind = sniff(buf);
  if (!kind || kind !== m[1]) throw new HttpError(400, 'El contenido no coincide con una imagen válida');
  const file = `${randomBytes(16).toString('hex')}.${EXT[kind]}`;
  writeFileSync(path.join(AVATAR_DIR, file), buf, { mode: 0o600 });
  const prev = ctx.user.avatar_file;
  try {
    q('UPDATE users SET avatar_file = ? WHERE id = ?').run(file, ctx.user.id);
  } catch (e) {
    try { unlinkSync(path.join(AVATAR_DIR, file)); } catch { /* nada */ }
    throw e;
  }
  if (prev && /^[a-f0-9]{32}\.(png|jpg|webp)$/.test(prev)) {
    try { unlinkSync(path.join(AVATAR_DIR, prev)); } catch { /* ya no existe */ }
  }
  return { user: toUser(userById(ctx.user.id)) };
}

async function password(ctx) {
  const { oldPassword, newPassword } = ctx.body;
  if (typeof oldPassword !== 'string' || typeof newPassword !== 'string') throw new HttpError(400, 'Datos no válidos');
  if (newPassword.length < 8) throw new HttpError(400, 'La contraseña nueva debe tener al menos 8 caracteres');
  if (newPassword.length > PASSWORD_MAX || oldPassword.length > PASSWORD_MAX) throw new HttpError(400, 'La contraseña es demasiado larga');
  if (!(await verifyPassword(oldPassword, ctx.user.pass_hash))) throw new HttpError(403, 'La contraseña actual no es correcta');
  const h = await hashPassword(newPassword);
  q('UPDATE users SET pass_hash = ? WHERE id = ?').run(h, ctx.user.id);
  destroyOtherSessions(ctx.user.id, ctx.session.sid);
  ws.closeUserSessionsExcept(ctx.user.id, ctx.session.sid);
  return { ok: true };
}

function daily(ctx) {
  const day = new Date().toISOString().slice(0, 10);
  const amount = ECONOMY.dailyAmount;
  return tx(() => {
    const ins = q('INSERT OR IGNORE INTO daily_claims (user_id, day, amount, claimed_at) VALUES (?, ?, ?, ?)')
      .run(ctx.user.id, day, amount, Date.now());
    if (ins.changes !== 1) throw new HttpError(409, 'Ya has cobrado hoy. Vuelve mañana.');
    q('UPDATE users SET balance = balance + ? WHERE id = ?').run(amount, ctx.user.id);
    return { balance: userById(ctx.user.id).balance, amount };
  });
}

export const routes = [
  ['GET', '/api/me', me],
  ['PATCH', '/api/me', patchMe],
  ['POST', '/api/me/avatar', avatar, { maxBody: 800 * 1024 }],
  ['POST', '/api/me/password', password],
  ['POST', '/api/daily', daily],
];
