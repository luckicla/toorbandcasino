// Cartas, baraja, valores de blackjack y evaluador de manos de póker (5 a 7 cartas).
// Cartas: { r:'A'|'2'..'10'|'J'|'Q'|'K', s:'S'|'H'|'D'|'C' }

export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const SUITS = ['S', 'H', 'D', 'C'];
export const SUIT_SYMBOL = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const SUIT_NAME = { S: 'picas', H: 'corazones', D: 'diamantes', C: 'tréboles' };
export const RANK_VALUE = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14 };
const VALUE_RANK = Object.fromEntries(Object.entries(RANK_VALUE).map(([r, v]) => [v, r]));
export const rankOfValue = (v) => VALUE_RANK[v];
export const rankValue = (r) => RANK_VALUE[r];

const RANK_SING = { 2: 'dos', 3: 'tres', 4: 'cuatro', 5: 'cinco', 6: 'seis', 7: 'siete', 8: 'ocho', 9: 'nueve', 10: 'diez', 11: 'jota', 12: 'reina', 13: 'rey', 14: 'as' };
const RANK_PLUR = { 2: 'doses', 3: 'treses', 4: 'cuatros', 5: 'cincos', 6: 'seises', 7: 'sietes', 8: 'ochos', 9: 'nueves', 10: 'dieces', 11: 'jotas', 12: 'reinas', 13: 'reyes', 14: 'ases' };

export const HAND_NAMES = ['Carta alta', 'Pareja', 'Doble pareja', 'Trío', 'Escalera', 'Color', 'Full', 'Póker', 'Escalera de color'];

export const cardKey = (c) => c.r + c.s;
export const sameCard = (a, b) => !!a && !!b && a.r === b.r && a.s === b.s;
export const cardStr = (c) => (c ? c.r + SUIT_SYMBOL[c.s] : '??');

/** Regla de visibilidad de las cartas de los rivales: 'none' (tapadas), 'one' (la primera repartida) o 'all'. */
export const REVEALS = ['none', 'one', 'all'];
export const DEFAULT_REVEAL = { blackjack: 'all', holdem: 'none' };
export const normReveal = (mode, v) => (REVEALS.includes(v) ? v : DEFAULT_REVEAL[mode] || 'none');

export function newDeck(decks = 1) {
  const out = [];
  for (let d = 0; d < decks; d++) for (const s of SUITS) for (const r of RANKS) out.push({ r, s });
  return out;
}

// ───────────── Blackjack ─────────────

/** Valor base de una carta en blackjack (el as cuenta 11; bjTotal ya lo rebaja). */
export function bjCardValue(r, faceVal = 10) {
  if (r === 'A') return 11;
  if (r === 'J' || r === 'Q' || r === 'K') return faceVal;
  return r === '10' ? 10 : Number(r);
}

/**
 * Suma de blackjack. opts: { faceVal=10, limit=21, noSoft=false, adj=0 }
 * Devuelve { total, soft, hard }.
 */
export function bjTotal(cards, opts = {}) {
  const faceVal = opts.faceVal ?? 10;
  const limit = opts.limit ?? 21;
  const adj = opts.adj || 0;
  let base = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.r === 'A') { aces++; base += 1; } else base += bjCardValue(c.r, faceVal);
  }
  const hard = base + adj;
  if (aces > 0 && !opts.noSoft && base + 10 + adj <= limit) return { total: base + 10 + adj, soft: true, hard };
  return { total: hard, soft: false, hard };
}

// ───────────── Póker ─────────────

const SUIT_IDX = { S: 0, H: 1, D: 2, C: 3 };

function straightHigh(mask) {
  const m = mask | (mask & (1 << 14) ? 2 : 0); // el as también hace de 1
  for (let hi = 14; hi >= 5; hi--) {
    const need = 31 << (hi - 4);
    if ((m & need) === need) return hi;
  }
  return 0;
}

function describe(cat, rk) {
  const P = (v) => RANK_PLUR[v];
  const S = (v) => RANK_SING[v];
  switch (cat) {
    case 0: return `Carta alta: ${S(rk[0])}`;
    case 1: return `Pareja de ${P(rk[0])}`;
    case 2: return `Doble pareja de ${P(rk[0])} y ${P(rk[1])}`;
    case 3: return `Trío de ${P(rk[0])}`;
    case 4: return `Escalera al ${S(rk[0])}`;
    case 5: return `Color al ${S(rk[0])}`;
    case 6: return `Full de ${P(rk[0])} y ${P(rk[1])}`;
    case 7: return `Póker de ${P(rk[0])}`;
    default: return rk[0] === 14 ? 'Escalera real' : `Escalera de color al ${S(rk[0])}`;
  }
}

function mk(cat, ranks) {
  const rk = ranks.slice(0, 5);
  while (rk.length < 5) rk.push(0);
  let score = cat * 759375;
  for (let i = 0; i < 5; i++) score += rk[i] * Math.pow(15, 4 - i);
  const name = cat === 8 && rk[0] === 14 ? 'Escalera real' : HAND_NAMES[cat];
  return { cat, ranks: rk, score, name, desc: describe(cat, rk) };
}

/**
 * Evalúa la mejor mano de póker con 5-7 cartas (admite menos para estimaciones).
 * Devuelve { cat 0..8, ranks[5], score (número comparable), name, desc }.
 */
export function evaluate(cards) {
  const rc = new Array(15).fill(0);
  const sm = [0, 0, 0, 0];
  const sn = [0, 0, 0, 0];
  let mask = 0;
  for (const c of cards) {
    const v = RANK_VALUE[c.r];
    const si = SUIT_IDX[c.s];
    rc[v]++;
    sm[si] |= 1 << v;
    sn[si]++;
    mask |= 1 << v;
  }
  let fs = -1;
  for (let i = 0; i < 4; i++) if (sn[i] >= 5) fs = i;
  if (fs >= 0) {
    const sf = straightHigh(sm[fs]);
    if (sf) return mk(8, [sf]);
  }
  let quad = 0;
  const trips = [];
  const pairs = [];
  for (let v = 14; v >= 2; v--) {
    if (rc[v] === 4) quad = v;
    else if (rc[v] === 3) trips.push(v);
    else if (rc[v] === 2) pairs.push(v);
  }
  const kickers = (exclude, n) => {
    const k = [];
    for (let v = 14; v >= 2 && k.length < n; v--) if (rc[v] > 0 && !exclude.includes(v)) k.push(v);
    return k;
  };
  if (quad) return mk(7, [quad, ...kickers([quad], 1)]);
  if (trips.length && (trips.length > 1 || pairs.length)) {
    const cand = trips.length > 1 ? [trips[1], ...pairs] : pairs;
    return mk(6, [trips[0], Math.max(...cand)]);
  }
  if (fs >= 0) {
    const r = [];
    for (let v = 14; v >= 2; v--) if (sm[fs] & (1 << v)) r.push(v);
    return mk(5, r.slice(0, 5));
  }
  const sh = straightHigh(mask);
  if (sh) return mk(4, [sh]);
  if (trips.length) return mk(3, [trips[0], ...kickers([trips[0]], 2)]);
  if (pairs.length >= 2) return mk(2, [pairs[0], pairs[1], ...kickers([pairs[0], pairs[1]], 1)]);
  if (pairs.length === 1) return mk(1, [pairs[0], ...kickers([pairs[0]], 3)]);
  return mk(0, kickers([], 5));
}

/**
 * Cartas de la mejor mano de `evaluate(cards)` (ev = su resultado). Devuelve
 * { cat, used: [{r,s}] (las 5 de la mano, o menos si hay menos cartas), core: [{r,s}] (las de la combinación; kickers aparte) }.
 * Con carta alta, core es solo la carta más alta. Función aparte para no encarecer evaluate().
 */
export function bestCards(cards, ev) {
  const e = ev || evaluate(cards);
  const val = (c) => RANK_VALUE[c.r];
  const byRank = (v, suit) => cards.filter((c) => val(c) === v && (!suit || c.s === suit));
  const take = (v, n, suit) => byRank(v, suit).slice(0, n);
  const kick = (exclude, n) => {
    const out = [];
    const ord = cards.slice().sort((a, b) => val(b) - val(a));
    const seen = new Set(exclude);
    for (const c of ord) { if (out.length >= n) break; if (!seen.has(val(c))) { out.push(c); seen.add(val(c)); } }
    return out;
  };
  const rk = e.ranks;
  let core = [];
  let rest = [];
  switch (e.cat) {
    case 8: case 4: {
      let suit = null;
      if (e.cat === 8) for (const s of SUITS) if (cards.filter((c) => c.s === s).length >= 5) suit = s;
      for (let v = rk[0]; v > rk[0] - 5; v--) core.push(...take(v === 1 ? 14 : v, 1, suit));
      break;
    }
    case 7: core = take(rk[0], 4); rest = kick([rk[0]], 1); break;
    case 6: core = [...take(rk[0], 3), ...take(rk[1], 2)]; break;
    case 5: {
      const suit = SUITS.find((s) => cards.filter((c) => c.s === s).length >= 5);
      core = cards.filter((c) => c.s === suit).sort((a, b) => val(b) - val(a)).slice(0, 5);
      break;
    }
    case 3: core = take(rk[0], 3); rest = kick([rk[0]], 2); break;
    case 2: core = [...take(rk[0], 2), ...take(rk[1], 2)]; rest = kick([rk[0], rk[1]], 1); break;
    case 1: core = take(rk[0], 2); rest = kick([rk[0]], 3); break;
    default: core = kick([], 1); rest = kick([val(core[0] || { r: '2' })], 4);
  }
  return { cat: e.cat, used: core.concat(rest).map((c) => ({ r: c.r, s: c.s })), core: core.map((c) => ({ r: c.r, s: c.s })) };
}

export const compareHands = (a, b) => a.score - b.score;

/** Puntuación orientativa de dos cartas ocultas (fórmula de Chen), de -1 a 20. */
export function preflopScore(c1, c2) {
  const pts = (r) => {
    if (r === 'A') return 10;
    if (r === 'K') return 8;
    if (r === 'Q') return 7;
    if (r === 'J') return 6;
    return Number(r) / 2;
  };
  const v1 = RANK_VALUE[c1.r];
  const v2 = RANK_VALUE[c2.r];
  const hi = Math.max(v1, v2);
  const lo = Math.min(v1, v2);
  let s = Math.max(pts(c1.r), pts(c2.r));
  if (v1 === v2) return Math.max(5, Math.ceil(s * 2));
  if (c1.s === c2.s) s += 2;
  const gap = hi - lo - 1;
  s -= gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5;
  if (gap <= 1 && hi < 12) s += 1;
  return Math.ceil(s);
}
