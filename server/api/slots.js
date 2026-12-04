// Tragaperras «El Oráculo» (docs/diseno-tragaperras-ruleta.md §9.2) + límites de juego y bestiario.
import * as slots from '../slots.js';
import * as ws from '../ws.js';
import { q } from '../db.js';

// Aviso a los amigos conectados (bote y grandes premios): {t:'jackpot'|'bigwin', ...}
slots.setNotifier((uid, msg) => {
  const rows = q(`SELECT CASE WHEN requester_id = ? THEN addressee_id ELSE requester_id END AS fid
                  FROM friendships WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)`).all(uid, uid, uid);
  for (const r of rows) ws.sendToUser(r.fid, msg);
});

export const routes = [
  ['GET', '/api/slots', (ctx) => slots.slotsState(ctx.user.id)],
  ['POST', '/api/slots/spin', (ctx) => slots.spin(ctx.user.id, ctx.body)],
  ['POST', '/api/slots/bonus/pick', (ctx) => slots.bonusPick(ctx.user.id, ctx.body)],
  ['GET', '/api/slots/history', (ctx) => ({ spins: slots.historyOf(ctx.user.id, ctx.query.limit) })],
  ['GET', '/api/slots/stats', (ctx) => ({ stats: slots.statsOf(ctx.user.id) })],
  ['GET', '/api/slots/jackpot', () => { const j = slots.slotsJackpot(); return j; }],
  ['POST', '/api/slots/mission/claim', (ctx) => slots.claimMission(ctx.user.id, String(ctx.body.id || ''))],
  ['GET', '/api/bestiary', (ctx) => slots.bestiaryOf(ctx.user.id)],
  ['GET', '/api/play-limits', (ctx) => ({ limits: slots.limitsOf(ctx.user.id) })],
  ['PUT', '/api/play-limits', (ctx) => slots.setLimits(ctx.user.id, ctx.body)],
];
