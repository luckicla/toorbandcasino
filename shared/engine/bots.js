// Ayudas comunes para los bots (blackjack y hold'em).
import { RANKS, SUITS, evaluate, cardKey } from './cards.js';
import { hashSeed, mulberry32 } from './rng.js';

export const chance = (rng, p) => rng() < p;

/** Personalidad estable por id: loose (juega más manos) y aggro (sube más), en [0,1]. */
export function personality(id) {
  const h = hashSeed('p:' + id);
  return { loose: ((h >>> 3) % 100) / 100, aggro: ((h >>> 11) % 100) / 100 };
}

/** Probabilidad por mano y bot candidato de que se plantee invocar un arcano. */
export const BOT_ARCANA_P = 0.2;

/**
 * ¿Puede este bot plantearse invocar un arcano ahora? Como mucho UN bot invoca por mano en toda la
 * mesa (S.botInvoked, que cuentan los motores al aplicar la invocación): cada mano solo hay un bot
 * candidato (el de menor hash entre los que llevan >= 2 manos sentados, nunca la primera mano tras
 * sentarse) y este se lo plantea con probabilidad BOT_ARCANA_P, con una tirada fija por mano.
 */
export function botMayInvoke(S, p) {
  if (!S || !p || (S.botInvoked | 0) > 0) return false;
  const eligible = (q) => q.bot && !q.out && (S.handNo | 0) >= (q.since | 0) + 2;
  if (!eligible(p)) return false;
  const key = (q) => hashSeed(`arc-pick:${S.seed}:${S.handNo}:${q.id}`);
  const mine = key(p);
  for (const q of S.players) if (q.id !== p.id && eligible(q) && key(q) < mine) return false;
  return mulberry32(hashSeed(`arc:${S.seed}:${S.handNo}:${p.id}`))() < BOT_ARCANA_P;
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
