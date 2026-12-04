// «La Rueda del Destino» (ruleta): historial de rondas y estadísticas por jugador (Node/SQLite).
// El motor de la ronda vive en shared/engine/roulette.js (lo ejecuta server/rooms.js); aquí solo se persiste lo ya resuelto.
// Tablas propias y creadas de forma idempotente (como server/slots.js): no dependen de MIGRATIONS.
import { db, q, tx } from './db.js';
import { colorOf } from '../shared/roulette.js';

db.exec(`
  CREATE TABLE IF NOT EXISTS roulette_rounds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id TEXT NOT NULL,
    round_no INTEGER NOT NULL,
    number INTEGER NOT NULL,
    at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_roulette_rounds_room ON roulette_rounds(room_id, id DESC);
  CREATE TABLE IF NOT EXISTS user_roulette_stats (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    rounds INTEGER NOT NULL DEFAULT 0,
    wagered INTEGER NOT NULL DEFAULT 0,
    returned INTEGER NOT NULL DEFAULT 0,
    best_net INTEGER NOT NULL DEFAULT 0,
    straight_hits INTEGER NOT NULL DEFAULT 0
  );
`);

const KEEP_ROUNDS = 400; // rondas conservadas por sala

/** Guarda una ronda resuelta. `view` es la vista del motor (fase spin/payout) y `humans` los ids de usuario que jugaron. */
export function recordRound(roomId, view, humans) {
  if (!view || view.number == null) return;
  tx(() => {
    q('INSERT INTO roulette_rounds (room_id, round_no, number, at) VALUES (?, ?, ?, ?)').run(roomId, view.handNo, view.number, Date.now());
    q('DELETE FROM roulette_rounds WHERE room_id = ? AND id NOT IN (SELECT id FROM roulette_rounds WHERE room_id = ? ORDER BY id DESC LIMIT ?)').run(roomId, roomId, KEEP_ROUNDS);
    for (const p of view.players || []) {
      const uid = Number(p.id);
      if (!humans.has(uid) || !p.result || !(p.result.stake > 0)) continue;
      const hit = (p.result.wins || []).some((w) => w.kind === 'straight') ? 1 : 0;
      q('INSERT OR IGNORE INTO user_roulette_stats (user_id) VALUES (?)').run(uid);
      q(`UPDATE user_roulette_stats SET rounds = rounds + 1, wagered = wagered + ?, returned = returned + ?,
         best_net = MAX(best_net, ?), straight_hits = straight_hits + ? WHERE user_id = ?`).run(p.result.stake, p.result.payout, p.result.net, hit, uid);
    }
  });
}

export function historyOf(roomId, limit = 20) {
  const n = Math.min(100, Math.max(1, Math.floor(Number(limit)) || 20));
  const rows = roomId
    ? q('SELECT round_no, number, at FROM roulette_rounds WHERE room_id = ? ORDER BY id DESC LIMIT ?').all(String(roomId).slice(0, 40), n)
    : [];
  return rows.map((r) => ({ round: r.round_no, number: r.number, color: colorOf(r.number), at: r.at }));
}

export function statsOf(userId) {
  const r = q('SELECT rounds, wagered, returned, best_net, straight_hits FROM user_roulette_stats WHERE user_id = ?').get(userId);
  return { rounds: r?.rounds ?? 0, wagered: r?.wagered ?? 0, returned: r?.returned ?? 0, bestNet: r?.best_net ?? 0, straightHits: r?.straight_hits ?? 0 };
}
