// Ayudas comunes para los bots (blackjack y hold'em).
import { RANKS, SUITS, evaluate, cardKey } from './cards.js';
import { hashSeed } from './rng.js';

export const chance = (rng, p) => rng() < p;

/** Personalidad estable por id: loose (juega más manos) y aggro (sube más), en [0,1]. */
export function personality(id) {
  const h = hashSeed('p:' + id);
  return { loose: ((h >>> 3) % 100) / 100, aggro: ((h >>> 11) % 100) / 100 };
}

/**
 * Estrategia básica de blackjack sin split.
 * @param {number} total suma actual
 * @param {boolean} soft mano blanda (as contado como 11)
 * @param {number} up valor de la carta visible de la banca (2..11)
 * @param {boolean} canDouble
 * @returns {'hit'|'stand'|'double'}
 */
export function basicBlackjack(total, soft, up, canDouble) {
  if (soft) {
    if (total >= 19) return 'stand';
    if (total === 18) {
      if (up >= 3 && up <= 6) return canDouble ? 'double' : 'stand';
      if (up === 2 || up === 7 || up === 8) return 'stand';
      return 'hit';
    }
    if (total >= 15 && up >= 4 && up <= 6) return canDouble ? 'double' : 'hit';
    if (total >= 13 && up >= 5 && up <= 6) return canDouble ? 'double' : 'hit';
    return 'hit';
  }
  if (total >= 17) return 'stand';
  if (total >= 13) return up <= 6 ? 'stand' : 'hit';
  if (total === 12) return up >= 4 && up <= 6 ? 'stand' : 'hit';
  if (total === 11) return canDouble ? 'double' : 'hit';
  if (total === 10) return canDouble && up <= 9 ? 'double' : 'hit';
  if (total === 9) return canDouble && up >= 3 && up <= 6 ? 'double' : 'hit';
  return 'hit';
}

/**
 * Equidad aproximada (Monte Carlo) de unas cartas ocultas frente a nOpp rivales al azar.
 * Devuelve un número en [0,1] (empates reparten).
 */
export function equity(hole, board, nOpp, rng, iters = 100, dead = []) {
  const used = new Set([...hole, ...board, ...dead].map(cardKey));
  const rest = [];
  for (const s of SUITS) for (const r of RANKS) if (!used.has(r + s)) rest.push({ r, s });
  const need = Math.max(0, 5 - board.length);
  const opps = Math.max(1, nOpp);
  const m = need + 2 * opps;
  if (rest.length < m) return 0.5;
  let acc = 0;
  for (let it = 0; it < iters; it++) {
    for (let j = 0; j < m; j++) {
      const k = j + Math.floor(rng() * (rest.length - j));
      const t = rest[j];
      rest[j] = rest[k];
      rest[k] = t;
    }
    const full = need ? board.concat(rest.slice(0, need)) : board;
    const mine = evaluate(hole.concat(full)).score;
    let best = -1;
    let ties = 0;
    for (let o = 0; o < opps; o++) {
      const sc = evaluate([rest[need + 2 * o], rest[need + 2 * o + 1]].concat(full)).score;
      if (sc > best) { best = sc; ties = 1; } else if (sc === best) ties++;
    }
    if (mine > best) acc += 1;
    else if (mine === best) acc += 1 / (ties + 1);
  }
  return acc / iters;
}
