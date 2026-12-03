// Representación genérica de `stats` (el contrato no fija sus claves): números, porcentajes y grupos anidados.
import { h, fmt } from './ui.js';

const LABELS = {
  handsPlayed: 'Manos jugadas', hands: 'Manos jugadas', handsWon: 'Manos ganadas', gamesPlayed: 'Partidas jugadas', games: 'Partidas jugadas', played: 'Jugadas',
  wins: 'Victorias', won: 'Ganadas', losses: 'Derrotas', lost: 'Perdidas', ties: 'Empates', pushes: 'Empates', winRate: 'Victorias (%)',
  biggestWin: 'Mayor ganancia', bestWin: 'Mayor ganancia', biggestPot: 'Mayor bote', totalWon: 'Total ganado', totalLost: 'Total perdido', net: 'Balance neto',
  blackjacks: 'Blackjacks', busts: 'Pasadas de 21', bj: 'Blackjack', blackjack: 'Blackjack', holdem: "Texas Hold'em", poker: "Texas Hold'em",
  arcanaUsed: 'Arcanos invocados', arcana: 'Arcanos', packsOpened: 'Sobres abiertos', cards: 'Cartas', collection: 'Colección', friends: 'Amigos',
  level: 'Nivel', xp: 'Experiencia', streak: 'Racha', bestStreak: 'Mejor racha', foldedHands: 'Manos retiradas', showdowns: 'Duelos finales', allIns: 'All-in',
};

export function humanize(k) {
  if (LABELS[k]) return LABELS[k];
  const s = String(k).replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function value(k, v) {
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return /rate|pct|percent/i.test(k) ? `${(v <= 1 ? v * 100 : v).toFixed(v <= 1 ? 0 : 1)}%` : fmt(v);
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  if (v == null) return '–';
  return String(v);
}

export function statsBlock(stats, { title = 'Estadísticas' } = {}) {
  const wrap = h('div.stats-block');
  const entries = Object.entries(stats || {});
  if (!entries.length) return h('p.dim.center', 'Aún no hay estadísticas. Siéntate a una mesa y deja tu huella.');
  const flat = entries.filter(([, v]) => typeof v !== 'object' || v === null);
  if (typeof stats.hands === 'number' && typeof stats.wins === 'number' && stats.hands > 0) flat.push(['winRate', Math.round((stats.wins / stats.hands) * 100) + '%']);
  const groups = entries.filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v));
  const card = (k, v) => h('div.stat-card', h('b', value(k, v)), h('small', humanize(k)));
  if (flat.length) wrap.append(h('div.stat-grid', flat.map(([k, v]) => card(k, v))));
  for (const [gk, gv] of groups) {
    const inner = Object.entries(gv).filter(([, v]) => typeof v !== 'object');
    if (inner.length) wrap.append(h('h4.stat-group', humanize(gk)), h('div.stat-grid', inner.map(([k, v]) => card(k, v))));
  }
  return wrap;
}
