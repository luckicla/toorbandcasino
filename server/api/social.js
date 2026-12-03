// Usuarios y amigos.
import { q, tx } from '../db.js';
import { HttpError } from '../http.js';
import { toPublic, userByName, userById } from '../users.js';
import * as ws from '../ws.js';
import * as rooms from '../rooms.js';

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const MAX_FRIENDS = 200;
const MAX_OUTGOING = 50;

const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => '\\' + c);

function searchUsers(ctx) {
  const raw = String(ctx.query.q ?? '').trim().slice(0, 32);
  if (!raw) return { users: [] };
  const like = `%${escapeLike(raw)}%`;
  const rows = q(`SELECT * FROM users WHERE (username LIKE ? ESCAPE '\\' OR display_name LIKE ? ESCAPE '\\')
                  ORDER BY (username LIKE ? ESCAPE '\\') DESC, username LIMIT 20`)
    .all(like, like, `${escapeLike(raw)}%`);
  return { users: rows.map(toPublic) };
}

function relation(meId, otherId) {
  if (meId === otherId) return 'self';
  const out = q('SELECT status FROM friendships WHERE requester_id = ? AND addressee_id = ?').get(meId, otherId);
  const inc = q('SELECT status FROM friendships WHERE requester_id = ? AND addressee_id = ?').get(otherId, meId);
  if (out?.status === 'accepted' || inc?.status === 'accepted') return 'friends';
  if (out) return 'outgoing';
  if (inc) return 'incoming';
  return 'none';
}

function userProfile(ctx) {
  const name = ctx.params.username;
  if (!USERNAME_RE.test(name)) throw new HttpError(404, 'Usuario no encontrado');
  const u = userByName(name);
  if (!u) throw new HttpError(404, 'Usuario no encontrado');
  const s = q('SELECT hands, wins, biggest_pot FROM stats WHERE user_id = ?').get(u.id) || { hands: 0, wins: 0, biggest_pot: 0 };
  return {
    user: {
      ...toPublic(u),
      stats: { hands: s.hands, wins: s.wins, biggestPot: s.biggest_pot },
      friendship: relation(ctx.user.id, u.id),
    },
  };
}

function withPresence(u) {
  return { ...toPublic(u), online: ws.isOnline(u.id), roomId: rooms.roomIdOf(u.id) };
}

function listFriends(ctx) {
  const id = ctx.user.id;
  const friends = q(`SELECT u.* FROM friendships f JOIN users u
                       ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
                     WHERE f.status = 'accepted' AND (f.requester_id = ? OR f.addressee_id = ?) ORDER BY u.username`).all(id, id, id);
  const incoming = q(`SELECT u.* FROM friendships f JOIN users u ON u.id = f.requester_id
                      WHERE f.addressee_id = ? AND f.status = 'pending' ORDER BY f.created_at`).all(id);
  const outgoing = q(`SELECT u.* FROM friendships f JOIN users u ON u.id = f.addressee_id
                      WHERE f.requester_id = ? AND f.status = 'pending' ORDER BY f.created_at`).all(id);
  return { friends: friends.map(withPresence), incoming: incoming.map(toPublic), outgoing: outgoing.map(toPublic) };
}

function targetUser(username) {
  if (typeof username !== 'string' || !USERNAME_RE.test(username)) throw new HttpError(404, 'Usuario no encontrado');
  const u = userByName(username);
  if (!u) throw new HttpError(404, 'Usuario no encontrado');
  return u;
}

const countFriends = (id) => q(`SELECT COUNT(*) AS n FROM friendships WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)`).get(id, id).n;

function notify(...ids) { for (const id of ids) ws.sendPresence(id); }

function request(ctx) {
  const t = targetUser(ctx.body.username);
  const me = ctx.user.id;
  if (t.id === me) throw new HttpError(400, 'No puedes añadirte a ti mismo');
  const rel = relation(me, t.id);
  if (rel === 'friends') throw new HttpError(409, 'Ya sois amigos');
  if (rel === 'outgoing') throw new HttpError(409, 'Ya enviaste una petición a este usuario');
  tx(() => {
    if (rel === 'incoming') {
      if (countFriends(me) >= MAX_FRIENDS || countFriends(t.id) >= MAX_FRIENDS) throw new HttpError(409, 'Lista de amigos llena');
      q(`UPDATE friendships SET status = 'accepted' WHERE requester_id = ? AND addressee_id = ?`).run(t.id, me);
      return;
    }
    const pend = q(`SELECT COUNT(*) AS n FROM friendships WHERE requester_id = ? AND status = 'pending'`).get(me).n;
    if (pend >= MAX_OUTGOING) throw new HttpError(429, 'Demasiadas peticiones pendientes');
    q(`INSERT INTO friendships (requester_id, addressee_id, status, created_at) VALUES (?, ?, 'pending', ?)`).run(me, t.id, Date.now());
  });
  notify(me, t.id);
  return { ok: true, friendship: relation(me, t.id) };
}

function accept(ctx) {
  const t = targetUser(ctx.params.username);
  const me = ctx.user.id;
  const ok = tx(() => {
    if (countFriends(me) >= MAX_FRIENDS || countFriends(t.id) >= MAX_FRIENDS) throw new HttpError(409, 'Lista de amigos llena');
    return q(`UPDATE friendships SET status = 'accepted' WHERE requester_id = ? AND addressee_id = ? AND status = 'pending'`).run(t.id, me).changes;
  });
  if (!ok) throw new HttpError(404, 'No hay ninguna petición de ese usuario');
  notify(me, t.id);
  return { ok: true };
}

function decline(ctx) {
  const t = targetUser(ctx.params.username);
  const ok = q(`DELETE FROM friendships WHERE requester_id = ? AND addressee_id = ? AND status = 'pending'`).run(t.id, ctx.user.id).changes;
  if (!ok) throw new HttpError(404, 'No hay ninguna petición de ese usuario');
  return { ok: true };
}

function remove(ctx) {
  const t = targetUser(ctx.params.username);
  const me = ctx.user.id;
  const n = q(`DELETE FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)`)
    .run(me, t.id, t.id, me).changes;
  if (!n) throw new HttpError(404, 'No hay relación con ese usuario');
  notify(me, t.id);
  return { ok: true };
}

export const routes = [
  ['GET', '/api/users', searchUsers],
  ['GET', '/api/users/:username', userProfile],
  ['GET', '/api/friends', listFriends],
  ['POST', '/api/friends/request', request],
  ['POST', '/api/friends/:username/accept', accept],
  ['POST', '/api/friends/:username/decline', decline],
  ['DELETE', '/api/friends/:username', remove],
];
