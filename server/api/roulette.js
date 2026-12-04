// Ruleta «La Rueda del Destino»: historial de una sala y estadísticas propias (docs/diseno-tragaperras-ruleta.md §9.3).
import * as roulette from '../roulette.js';

export const routes = [
  ['GET', '/api/roulette/history', (ctx) => ({ history: roulette.historyOf(ctx.query.room, ctx.query.limit) })],
  ['GET', '/api/roulette/stats', (ctx) => ({ stats: roulette.statsOf(ctx.user.id) })],
];
