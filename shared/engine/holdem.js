// Motor de Texas Hold'em No-Limit (2-8 jugadores) con los 22 arcanos (1 por mano, la carta usada descansa) y Presagio opcional.
// Estado 100% serializable (JSON). Sin dependencias de Node. Sin Date.now(): el servidor pone state.deadline.
import { ARCANA, BY_ID, MAX_PER_HAND, arcanaParam, arcanaRest, omenText } from '../arcana.js';
import { newDeck, evaluate, preflopScore, bestCards, cardStr, RANK_VALUE, rankOfValue, SUITS, normReveal } from './cards.js';
import { mulberry32, shuffle } from './rng.js';
import { botMayInvoke, equity, personality } from './bots.js';

export const MODE = 'holdem';
const STREETS = ['preflop', 'flop', 'turn', 'river'];
const NEXT_STREET = { preflop: 'flop', flop: 'turn', turn: 'river' };

// ───────────────────────── utilidades ─────────────────────────

const clone = (s) => structuredClone(s);
const byId = (S, id) => S.players.find((p) => p.id === id);
const nm = (p) => (p ? p.name || p.id : '?');
const clampLevel = (l) => Math.max(1, Math.min(3, Number(l) || 1));
const rv = (c) => RANK_VALUE[c.r];
const inStreet = (S) => STREETS.includes(S.phase);

function rngOf(S, rng) {
  if (typeof rng === 'function') return rng;
  S.ctr = (S.ctr || 0) + 1;
  return mulberry32(((S.seed >>> 0) + Math.imul(S.ctr, 0x9e3779b1)) >>> 0);
}

function emitter(S) {
  const events = [];
  const E = (type, text, extra) => {
    const ev = { type, text: text || '', ...(extra || {}) };
    events.push(ev);
    if (text) {
      S.log.push(text);
      if (S.log.length > 60) S.log.splice(0, S.log.length - 60);
    }
    return ev;
  };
  return { events, E };
}

const blankFxHand = () => ({
  raiseLock: null, noRaise: {}, noCheck: {}, noFold: {}, foldTax: [], foldRefund: {}, loseRefund: {},
  exposed: {}, seen: {}, foresight: {}, notes: {}, publicHand: {}, force: false,
});
const defaultMods = () => ({
  blindMult: 1, blindSwap: false, anteSB: false, anteBB: false, buttonAnte: false, richPays: false,
  pairBonus: false, suitedBonus: false, winnerBonus: false, maxArcana: MAX_PER_HAND, restReset: false, restLess: 0, leftPeek: false, exposeHigh: false, flopPeek: false, flopHidden: false,
  runTwice: false, capRaiseBB: 0, foldRefund: 0, deathBurn: false, towerFlop: false, flopLift: false,
});

function makePlayer(p, seat) {
  return {
    id: p.id,
    name: p.name || p.id,
    avatarUrl: p.avatarUrl || null,
    chips: Math.max(0, Math.floor(p.chips || 0)),
    bot: !!p.bot,
    since: 0,
    arcana: (p.arcana || []).slice(0, 3).map((a) => ({ id: a.id, level: clampLevel(a.level) })).filter((a) => BY_ID[a.id]),
    rest: {},
    used: [],
    seat,
    cards: [],
    folded: false,
    allIn: false,
    bet: 0,
    total: 0,
    acted: false,
    noReraise: false,
    lastAction: null,
    out: false,
    left: false,
  };
}

// ───────────────────────── mazo y cartas ─────────────────────────

const drawD = (S) => (S.deck.length ? S.deck.pop() : S.burned.length ? S.burned.pop() : newDeck(1)[0]);
const putBackD = (S, cards, rng) => {
  if (cards.length) S.deck = shuffle(S.deck.concat(cards), rng);
};
function takeSpecific(S, r, s) {
  const i = S.deck.findIndex((c) => c.r === r && c.s === s);
  return i < 0 ? null : S.deck.splice(i, 1)[0];
}
/** Una carta cambió de manos: se olvida lo que se sabía de esa posición. */
function cardChanged(S, p, idx) {
  const ex = S.fx.exposed[p.id];
  if (ex) S.fx.exposed[p.id] = ex.filter((i) => i !== idx);
  for (const viewer of Object.keys(S.fx.seen)) {
    const m = S.fx.seen[viewer];
    if (m && m[p.id]) m[p.id] = m[p.id].filter((i) => i !== idx);
  }
}
const handScore = (cards, board) => (!board.length ? preflopScore(cards[0], cards[1]) : evaluate(cards.concat(board)).score);
const lowIdx = (cards) => (rv(cards[0]) <= rv(cards[1]) ? 0 : 1);
const highIdx = (cards) => (rv(cards[0]) >= rv(cards[1]) ? 0 : 1);

/** Al empezar una mano: los arcanos usados la mano anterior empiezan a descansar; el resto avanza un paso. */
function tickRest(p, mods) {
  for (const id of Object.keys(p.rest)) {
    if (!p.used.includes(id)) p.rest[id] = Math.max(0, p.rest[id] - 1);
    if (mods.restLess) p.rest[id] = Math.max(0, p.rest[id] - mods.restLess);
    if (mods.restReset) p.rest[id] = 0;
    if (!p.rest[id]) delete p.rest[id];
  }
  p.used = [];
}

// ───────────────────────── presagios ─────────────────────────

const OMEN_H = {
  fool: (m) => { m.blindSwap = true; },
  magician: (m) => { m.flopLift = true; },
  high_priestess: (m) => { m.leftPeek = true; },
  empress: (m) => { m.anteSB = true; },
  emperor: (m) => { m.capRaiseBB = 4; },
  hierophant: (m) => { m.pairBonus = true; },
  lovers: (m) => { m.suitedBonus = true; },
  chariot: (m) => { m.blindMult = 2; },
  strength: (m) => { m.foldRefund = 25; },
  hermit: (m) => { m.flopPeek = true; },
  wheel: (m) => { m.runTwice = true; },
  justice: (m) => { m.richPays = true; },
  hanged_man: (m) => { m.buttonAnte = true; },
  death: (m) => { m.deathBurn = true; },
  temperance: (m) => { m.restLess = 1; },
  devil: (m) => { m.anteBB = true; },
  tower: (m) => { m.towerFlop = true; },
  star: (m) => { m.restReset = true; },
  moon: (m) => { m.flopHidden = true; },
  sun: (m) => { m.exposeHigh = true; },
  judgement: (m) => { m.winnerBonus = true; },
  world: (m) => { m.maxArcana = 2; },
};

// ───────────────────────── dinero ─────────────────────────

const potOf = (S) => S.players.reduce((a, p) => a + p.total, 0);

/** Dinero muerto: va al bote sin contar para la apuesta de la ronda. */
function payDead(S, q, amt, E, why) {
  const a = Math.max(0, Math.min(Math.floor(amt), q.chips));
  if (a <= 0) return 0;
  q.chips -= a;
  q.total += a;
  if (q.chips === 0) q.allIn = true;
  E('bet', `${nm(q)} aporta ${a} al bote${why ? ' (' + why + ')' : ''}.`, { playerId: q.id, amount: a, dead: true });
  return a;
}
function transfer(S, from, to, amt) {
  const a = Math.max(0, Math.min(Math.floor(amt), from.chips));
  from.chips -= a;
  to.chips += a;
  if (from.chips === 0 && !from.folded) {
    if (from.total > 0) from.allIn = true;
    else from.folded = true; // sin fichas ni aportación: no tiene nada en juego
  }
  return a;
}

/** Estrella: recupera `pct`% de lo aportado a la mano (sale del bote). */
function foldRefundTotal(S, p, pct, E) {
  const r = Math.floor((p.total * Math.min(100, pct)) / 100);
  if (r <= 0) return;
  p.total -= r;
  p.bet = Math.max(0, p.bet - r);
  p.chips += r;
  p.allIn = false;
  E('effect', `${nm(p)} recupera ${r} del bote.`, { playerId: p.id });
}

// ───────────────────────── efectos de los arcanos ─────────────────────────
// Cada efecto: { tgt:'rival'|null, ok(x), run(x) } con x = { S, p, q, n, L, rng, E }.
// ok() solo puede mirar información pública o propia (no debe filtrar cartas ocultas).

const rivalOk = (p, q) => q.id !== p.id && !q.out && !q.folded && !q.left;
const hasHole = (p) => p.cards.length === 2;

function shiftRank(S, owner, idx, delta, rng) {
  const old = owner.cards[idx];
  const sign = delta > 0 ? 1 : -1;
  for (let d = Math.abs(delta); d >= 1; d--) {
    const target = Math.max(2, Math.min(14, rv(old) + sign * d));
    if (target === rv(old)) continue;
    const suits = [old.s, ...SUITS.filter((s) => s !== old.s)];
    for (const s of suits) {
      const nc = takeSpecific(S, rankOfValue(target), s);
      if (nc) {
        owner.cards[idx] = nc;
        putBackD(S, [old], rng);
        cardChanged(S, owner, idx);
        return nc;
      }
    }
  }
  return null;
}

function replaceBoardCard(S, idx, who, mode, k, rng) {
  // Candidatas: la carta actual y k-1 nuevas. Elige la mejor (max) o peor (min) para `who`.
  const cands = [S.board[idx]];
  for (let i = 1; i < k; i++) cands.push(drawD(S));
  const base = S.board.slice();
  let bi = 0;
  let bs = null;
  cands.forEach((c, i) => {
    base[idx] = c;
    const sc = handScore(who.cards, base);
    if (bs === null || (mode === 'max' ? sc > bs : sc < bs)) { bs = sc; bi = i; }
  });
  const chosen = cands.splice(bi, 1)[0];
  S.board[idx] = chosen;
  putBackD(S, cands, rng);
}
function replaceRunout(S, who, mode, k, rng) {
  const cands = [S.runout[0]];
  for (let i = 1; i < k; i++) cands.push(drawD(S));
  let bi = 0;
  let bs = null;
  cands.forEach((c, i) => {
    const sc = handScore(who.cards, S.board.concat([c]));
    if (bs === null || (mode === 'max' ? sc > bs : sc < bs)) { bs = sc; bi = i; }
  });
  const chosen = cands.splice(bi, 1)[0];
  S.runout[0] = chosen;
  putBackD(S, cands, rng);
}

function burnBoardCards(S, who, mode, n, rng, E) {
  for (let i = 0; i < n; i++) {
    let bi = -1;
    let bv = -Infinity;
    for (let j = 0; j < S.board.length; j++) {
      const without = S.board.filter((_, k) => k !== j);
      // mode 'self': quemar la carta que menos necesito yo. mode 'help': la que más ayuda a `who`.
      const v = mode === 'self' ? handScore(who.cards, without) * 1 + rv(S.board[j]) * 0.001 : handScore(who.cards, S.board) - handScore(who.cards, without) + rv(S.board[j]) * 0.001;
      if (v > bv) { bv = v; bi = j; }
    }
    if (bi < 0) return;
    const old = S.board[bi];
    S.burned.push(old);
    S.board[bi] = drawD(S);
    E('burn', `La Muerte quema ${cardStr(old)}: sale ${cardStr(S.board[bi])}.`, { card: old, newCard: S.board[bi], index: bi });
  }
}

const H = {
  fool: {
    u: {
      ok: ({ p }) => hasHole(p),
      run({ S, p, n, rng, E }) {
        const pairs = [];
        for (let i = 0; i < n; i++) pairs.push([drawD(S), drawD(S)]);
        let bi = 0;
        pairs.forEach((pr, i) => { if (handScore(pr, S.board) > handScore(pairs[bi], S.board)) bi = i; });
        const chosen = pairs.splice(bi, 1)[0];
        putBackD(S, pairs.flat().concat(p.cards), rng);
        p.cards = chosen;
        cardChanged(S, p, 0);
        cardChanged(S, p, 1);
        E('effect', `${nm(p)} cambia sus cartas ocultas.`);
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && hasHole(q),
      run({ S, q, n, rng, E }) {
        const pairs = [];
        for (let i = 0; i < n; i++) pairs.push([drawD(S), drawD(S)]);
        let bi = 0;
        pairs.forEach((pr, i) => { if (handScore(pr, S.board) < handScore(pairs[bi], S.board)) bi = i; });
        const chosen = pairs.splice(bi, 1)[0];
        putBackD(S, pairs.flat().concat(q.cards), rng);
        q.cards = chosen;
        cardChanged(S, q, 0);
        cardChanged(S, q, 1);
        E('effect', `Las cartas de ${nm(q)} cambian de manera misteriosa.`);
      },
    },
  },
  magician: {
    u: {
      ok: ({ p }) => hasHole(p),
      run({ S, p, n, rng, E }) {
        const cands = [];
        for (let i = 0; i < n; i++) cands.push(drawD(S));
        let best = null;
        let bs = handScore(p.cards, S.board);
        cands.forEach((c, ci) => {
          for (let i = 0; i < 2; i++) {
            const trial = p.cards.slice();
            trial[i] = c;
            const sc = handScore(trial, S.board);
            if (sc > bs) { bs = sc; best = { ci, i }; }
          }
        });
        if (best) {
          const c = cands.splice(best.ci, 1)[0];
          cands.push(p.cards[best.i]);
          p.cards[best.i] = c;
          cardChanged(S, p, best.i);
        }
        putBackD(S, cands, rng);
        E('effect', `${nm(p)} hace un truco con sus cartas.`);
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && hasHole(q) && hasHole(p),
      run({ S, p, q, E }) {
        const qi = highIdx(q.cards);
        const pi = lowIdx(p.cards);
        if (rv(q.cards[qi]) > rv(p.cards[pi])) {
          const t = q.cards[qi];
          q.cards[qi] = p.cards[pi];
          p.cards[pi] = t;
          cardChanged(S, p, pi);
          cardChanged(S, q, qi);
          E('effect', `${nm(p)} hurta una carta a ${nm(q)}.`);
        } else {
          (S.fx.notes[p.id] ||= []).push('El hurto no encontró nada mejor que lo tuyo.');
          E('effect', 'El hurto se esfuma entre los dedos.');
        }
      },
    },
  },
  high_priestess: {
    u: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && hasHole(q),
      run({ S, p, q, n, rng, E }) {
        const idx = n >= 2 ? [0, 1] : [Math.floor(rng() * 2)];
        const m = (S.fx.seen[p.id] ||= {});
        m[q.id] = [...new Set([...(m[q.id] || []), ...idx])];
        E('effect', `${nm(p)} mira tras el velo de ${nm(q)}.`);
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && hasHole(q),
      run({ S, q, n, rng, E }) {
        const ex = (S.fx.exposed[q.id] ||= []);
        const hidden = [0, 1].filter((i) => !ex.includes(i));
        for (let i = 0; i < n && hidden.length; i++) {
          const j = Math.floor(rng() * hidden.length);
          const idx = hidden.splice(j, 1)[0];
          ex.push(idx);
          E('effect', `Una carta de ${nm(q)} queda expuesta: ${cardStr(q.cards[idx])}.`, { playerId: q.id, card: q.cards[idx] });
        }
      },
    },
  },
  empress: {
    u: { ok: ({ p }) => hasHole(p), run: ({ S, p, n }) => { S.fx.loseRefund[p.id] = Math.max(S.fx.loseRefund[p.id] || 0, n); } },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && q.chips > 0,
      run: ({ S, q, n, E }) => { payDead(S, q, n * S.sb, E, 'ofrenda'); },
    },
  },
  emperor: {
    u: {
      ok: ({ S }) => !(S.fx.raiseLock && S.fx.raiseLock.left > 0),
      run: ({ S, p, n }) => { S.fx.raiseLock = { except: p.id, left: n }; },
    },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && q.chips > 0,
      run({ S, p, q, n, E }) {
        const a = transfer(S, q, p, n * S.sb);
        E('bet', `${nm(q)} paga ${a} a ${nm(p)} como tributo.`, { playerId: q.id, amount: a });
      },
    },
  },
  hierophant: {
    u: {
      ok: ({ p }) => hasHole(p),
      run({ S, p, n, rng, E }) {
        const nc = shiftRank(S, p, lowIdx(p.cards), n, rng);
        E('effect', nc ? `${nm(p)} asciende una de sus cartas.` : 'La ascensión no encuentra camino.');
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && hasHole(q),
      run({ S, q, n, rng, E }) {
        const nc = shiftRank(S, q, highIdx(q.cards), -n, rng);
        E('effect', nc ? `Una carta de ${nm(q)} se humilla.` : 'La humillación no encuentra camino.');
      },
    },
  },
  lovers: {
    u: {
      ok: ({ p }) => hasHole(p),
      run({ S, p, n, rng, E }) {
        const hi = highIdx(p.cards);
        const lo = 1 - hi;
        const H1 = p.cards[hi];
        const L1 = p.cards[lo];
        let done = false;
        if (rv(H1) > rv(L1) || L1.s !== H1.s) {
          const top = rv(H1) > rv(L1) ? Math.min(rv(L1) + n, rv(H1) - 1) : rv(L1);
          for (let r = top; r >= rv(L1) && !done; r--) {
            if (r === rv(L1) && L1.s === H1.s) break;
            const nc = takeSpecific(S, rankOfValue(r), H1.s);
            if (nc) {
              p.cards[lo] = nc;
              putBackD(S, [L1], rng);
              cardChanged(S, p, lo);
              done = true;
            }
          }
        }
        E('effect', done ? `Las cartas de ${nm(p)} se reconocen.` : 'Los Enamorados no logran unirse.');
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && hasHole(q),
      run({ S, q, n, rng, E }) {
        const hi = highIdx(q.cards);
        const lo = 1 - hi;
        const H1 = q.cards[hi];
        const L1 = q.cards[lo];
        let done = false;
        for (let d = n; d >= 0 && !done; d--) {
          const r = Math.max(2, rv(L1) - d);
          for (const s of SUITS.filter((x) => x !== H1.s)) {
            if (r === rv(L1) && s === L1.s) continue;
            const nc = takeSpecific(S, rankOfValue(r), s);
            if (nc) {
              q.cards[lo] = nc;
              putBackD(S, [L1], rng);
              cardChanged(S, q, lo);
              done = true;
              break;
            }
          }
        }
        E('effect', `Los Enamorados se separan en la mano de ${nm(q)}.`);
      },
    },
  },
  chariot: {
    u: {
      ok: ({ S, p }) => hasHole(p) && S.runout.length > 0,
      run({ S, p, n, rng, E }) { replaceRunout(S, p, 'max', n, rng); E('effect', 'El Carro tuerce el rumbo de la próxima carta.'); },
    },
    r: {
      tgt: 'rival',
      ok: ({ S, p, q }) => rivalOk(p, q) && hasHole(q) && S.runout.length > 0,
      run({ S, q, n, rng, E }) { replaceRunout(S, q, 'min', n, rng); E('effect', 'El Carro tuerce el rumbo de la próxima carta.'); },
    },
  },
  strength: {
    u: { ok: ({ p }) => hasHole(p), run: ({ S, p, n }) => { S.fx.foldRefund[p.id] = Math.max(S.fx.foldRefund[p.id] || 0, n); } },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && q.chips > 0,
      run: ({ S, q, n }) => { S.fx.noCheck[q.id] = Math.max(S.fx.noCheck[q.id] || 0, n); },
    },
  },
  hermit: {
    u: {
      ok: ({ S }) => S.runout.length > 0,
      run: ({ S, p, n }) => { S.fx.foresight[p.id] = Math.max(S.fx.foresight[p.id] || 0, S.board.length + n); },
    },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && q.chips > 0,
      run: ({ S, q, n, E }) => { payDead(S, q, n * S.sb, E, 'soledad'); },
    },
  },
  wheel: {
    u: {
      ok: ({ S, p }) => S.board.length >= 3 && hasHole(p),
      run({ S, p, n, rng, E }) { replaceBoardCard(S, S.board.length - 1, p, 'max', n, rng); E('effect', `La Rueda gira: la última carta del tablero es ${cardStr(S.board[S.board.length - 1])}.`); },
    },
    r: {
      tgt: 'rival',
      ok: ({ S, p, q }) => S.board.length >= 3 && rivalOk(p, q) && hasHole(q),
      run({ S, q, n, rng, E }) { replaceBoardCard(S, S.board.length - 1, q, 'min', n, rng); E('effect', `La Rueda gira: la última carta del tablero es ${cardStr(S.board[S.board.length - 1])}.`); },
    },
  },
  justice: {
    u: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && hasHole(q) && hasHole(p),
      run({ S, p, q, n, L, E }) {
        const others = S.players.filter((r) => rivalOk(p, r) && r.id !== q.id && hasHole(r)).sort((a, b) => b.chips - a.chips);
        const list = [q, ...others].slice(0, n);
        const notes = (S.fx.notes[p.id] ||= []);
        for (const r of list) {
          const mine = handScore(p.cards, S.board);
          const theirs = handScore(r.cards, S.board);
          const verdict = mine > theirs ? 'supera' : mine === theirs ? 'iguala' : 'no supera';
          let t = `Tu mano ${verdict} a la de ${nm(r)}`;
          if (L >= 2 && S.board.length >= 3) t += ` (${evaluate(r.cards.concat(S.board)).name})`;
          notes.push(t + '.');
        }
        E('effect', `${nm(p)} consulta la balanza.`);
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && hasHole(q) && hasHole(p) && q.chips > 0,
      run({ S, p, q, n, E }) {
        if (handScore(p.cards, S.board) > handScore(q.cards, S.board)) {
          payDead(S, q, n * S.sb, E, 'veredicto');
        } else (S.fx.notes[p.id] ||= []).push('La balanza no se inclinó a tu favor.');
        E('effect', 'La Justicia dicta veredicto.');
      },
    },
  },
  hanged_man: {
    u: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && hasHole(q),
      run({ S, p, q, E }) {
        const b = S.board.length >= 3 ? S.board : [];
        (S.fx.notes[p.id] ||= []).push(`${nm(q)} tiene ${evaluate(q.cards.concat(b)).name}.`);
        E('effect', `${nm(p)} mira la mano de ${nm(q)}.`);
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && hasHole(q),
      run({ S, q, n, rng, E }) {
        S.fx.publicHand[q.id] = true;
        const ex = (S.fx.exposed[q.id] ||= []);
        const hidden = [0, 1].filter((i) => !ex.includes(i));
        for (let i = 0; i < n && hidden.length; i++) ex.push(hidden.splice(Math.floor(rng() * hidden.length), 1)[0]);
        E('effect', `${nm(q)} queda colgado ante la mesa.`);
      },
    },
  },
  death: {
    u: {
      ok: ({ S, p }) => S.board.length >= 3 && hasHole(p),
      run({ S, p, n, rng, E }) { burnBoardCards(S, p, 'self', n, rng, E); },
    },
    r: {
      tgt: 'rival',
      ok: ({ S, p, q }) => S.board.length >= 3 && rivalOk(p, q) && hasHole(q),
      run({ S, q, n, rng, E }) { burnBoardCards(S, q, 'help', n, rng, E); },
    },
  },
  temperance: {
    u: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && q.chips > p.chips && Math.floor(((q.chips - p.chips) * 10) / 100) >= 1,
      run({ S, p, q, n, E }) {
        const a = transfer(S, q, p, Math.floor(((q.chips - p.chips) * n) / 100));
        E('bet', `${nm(q)} cede ${a} fichas a ${nm(p)}.`, { playerId: q.id, amount: a });
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && q.chips > 0,
      run({ S, q, n, E }) { payDead(S, q, Math.max(1, Math.floor((q.chips * n) / 100)), E, 'diezmo'); },
    },
  },
  devil: {
    u: {
      ok: ({ p }) => hasHole(p) && p.chips > 0,
      run({ S, p, n, rng, E }) {
        payDead(S, p, n * S.bb, E, 'pacto');
        let bs = handScore(p.cards, S.board);
        let best = null;
        S.deck.forEach((c, di) => {
          for (let i = 0; i < 2; i++) {
            const trial = p.cards.slice();
            trial[i] = c;
            const sc = handScore(trial, S.board);
            if (sc > bs) { bs = sc; best = { di, i }; }
          }
        });
        if (best) {
          const nc = S.deck.splice(best.di, 1)[0];
          putBackD(S, [p.cards[best.i]], rng);
          p.cards[best.i] = nc;
          cardChanged(S, p, best.i);
        }
        E('effect', `${nm(p)} cierra un trato con el Diablo.`);
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q),
      run: ({ S, q, n }) => { S.fx.noFold[q.id] = Math.max(S.fx.noFold[q.id] || 0, n); },
    },
  },
  tower: {
    u: {
      ok: ({ p }) => hasHole(p),
      run({ S, p, n, E }) {
        const order = [0, 1].sort((a, b) => rv(p.cards[a]) - rv(p.cards[b])).slice(0, Math.min(2, n));
        for (const i of order) {
          const old = p.cards[i];
          S.burned.push(old);
          p.cards[i] = drawD(S);
          cardChanged(S, p, i);
        }
        E('burn', `El rayo destruye ${order.length} carta(s) de ${nm(p)}.`);
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && hasHole(q),
      run({ S, q, n, E }) {
        const order = [0, 1].sort((a, b) => rv(q.cards[b]) - rv(q.cards[a])).slice(0, Math.min(2, n));
        for (const i of order) {
          S.burned.push(q.cards[i]);
          q.cards[i] = drawD(S);
          cardChanged(S, q, i);
        }
        E('burn', `El rayo destruye ${order.length} carta(s) de ${nm(q)}.`);
      },
    },
  },
  star: {
    u: {
      ok: ({ p }) => hasHole(p),
      run({ S, p, n, E }) { foldRefundTotal(S, p, n, E); doFold(S, p, E); },
    },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && hasHole(q),
      run({ S, q, n, E }) { foldRefundTotal(S, q, n, E); doFold(S, q, E); },
    },
  },
  moon: {
    u: {
      ok: ({ S, p }) => S.board.length >= 3 && hasHole(p),
      run({ S, p, n, rng, E }) {
        const ranks = S.board.map(rv).sort((a, b) => b - a);
        const target = ranks[Math.min(n, ranks.length) - 1];
        const lo = lowIdx(p.cards);
        const other = p.cards[1 - lo];
        const old = p.cards[lo];
        let done = false;
        if (target !== rv(old)) {
          for (const s of [other.s, ...SUITS.filter((x) => x !== other.s)]) {
            const nc = takeSpecific(S, rankOfValue(target), s);
            if (nc) {
              p.cards[lo] = nc;
              putBackD(S, [old], rng);
              cardChanged(S, p, lo);
              done = true;
              break;
            }
          }
        }
        E('effect', done ? `${nm(p)} ve un espejismo hecho carne.` : 'El espejismo se disipa.');
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q),
      run: ({ S, q, n }) => { S.fx.noRaise[q.id] = Math.max(S.fx.noRaise[q.id] || 0, n); },
    },
  },
  sun: {
    u: { ok: ({ p }) => hasHole(p), run: ({ S, p, n }) => { S.fx.foldTax.push({ to: p.id, sb: n }); } },
    r: {
      tgt: 'rival',
      ok: ({ S, p, q }) => S.board.length >= 3 && rivalOk(p, q) && q.chips > 0,
      run({ S, q, n, E }) { payDead(S, q, n * S.sb * S.board.length, E, 'insolación'); },
    },
  },
  judgement: {
    u: {
      ok: ({ p }) => hasHole(p),
      run({ S, p, n, rng, E }) {
        const pairs = [];
        for (let i = 0; i < n; i++) pairs.push([drawD(S), drawD(S)]);
        pairs.push(p.cards);
        let bi = 0;
        pairs.forEach((pr, i) => { if (handScore(pr, S.board) > handScore(pairs[bi], S.board)) bi = i; });
        const chosen = pairs.splice(bi, 1)[0];
        if (chosen !== p.cards) { putBackD(S, pairs.flat(), rng); p.cards = chosen; cardChanged(S, p, 0); cardChanged(S, p, 1); } else putBackD(S, pairs.slice(0, n).flat(), rng);
        E('effect', `${nm(p)} resucita sus cartas.`);
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => rivalOk(p, q) && hasHole(q),
      run({ S, q, n, rng, E }) {
        const bi = highIdx(q.cards);
        const old = q.cards[bi];
        const cands = [];
        for (let i = 0; i < n; i++) cands.push(drawD(S));
        let wi = 0;
        const sc = (c) => { const t = q.cards.slice(); t[bi] = c; return handScore(t, S.board); };
        cands.forEach((c, i) => { if (sc(c) < sc(cands[wi])) wi = i; });
        const chosen = cands.splice(wi, 1)[0];
        q.cards[bi] = chosen;
        putBackD(S, cands.concat([old]), rng);
        cardChanged(S, q, bi);
        E('effect', `El Juicio condena una carta de ${nm(q)}.`);
      },
    },
  },
  world: {
    u: {
      ok: ({ p }) => hasHole(p),
      run({ S, p, L, rng, E }) {
        const m = (S.fx.seen[p.id] ||= {});
        for (const q of S.players) if (rivalOk(p, q) && hasHole(q)) m[q.id] = L === 1 ? [Math.floor(rng() * 2)] : [0, 1];
        if (L >= 3) S.fx.foresight[p.id] = Math.max(S.fx.foresight[p.id] || 0, S.board.length + 2);
        E('effect', `${nm(p)} contempla el mundo entero.`);
      },
    },
    r: {
      ok: ({ p }) => hasHole(p),
      run({ S, E }) { S.fx.force = true; E('effect', 'El mundo se cierra: ya no hay más apuestas.'); },
    },
  },
};

// ───────────────────────── invocación ─────────────────────────

const rivalsFor = (S, p, fx, n, L) => S.players.filter((q) => q.id !== p.id && fx.ok({ S, p, q, n, L }));

function arcanaState(S, p, slot) {
  const used = p.used.includes(slot.id);
  const base = { id: slot.id, level: slot.level, rest: p.rest[slot.id] || 0, usedThisHand: used, upright: false, reversed: false, targets: [], uprightTargets: [] };
  const can = inStreet(S) && S.turn === p.id && !p.folded && !used && !base.rest && p.used.length < S.mods.maxArcana && BY_ID[slot.id];
  if (!can) return base;
  for (const [orient, key] of [['upright', 'u'], ['reversed', 'r']]) {
    const fx = H[slot.id][key];
    const n = arcanaParam(slot.id, 'holdem', orient, slot.level);
    let ok;
    let targets = [];
    if (fx.tgt === 'rival') {
      targets = rivalsFor(S, p, fx, n, slot.level).map((q) => q.id);
      ok = targets.length > 0;
    } else ok = !!fx.ok({ S, p, n, L: slot.level });
    base[orient] = ok;
    if (orient === 'reversed') base.targets = targets;
    else base.uprightTargets = targets;
  }
  return base;
}

function invoke(S, p, action, rng, E) {
  if (!inStreet(S) || S.turn !== p.id) return 'Solo puedes invocar un arcano en tu turno.';
  const slot = p.arcana.find((a) => a.id === action.id);
  if (!slot) return 'Ese arcano no está en tu Tirada.';
  if (p.used.includes(slot.id)) return 'Ya has invocado ese arcano en esta mano.';
  if (p.rest[slot.id] > 0) return `Ese arcano descansa ${p.rest[slot.id]} ${p.rest[slot.id] === 1 ? 'mano' : 'manos'}.`;
  if (p.used.length >= S.mods.maxArcana) return S.mods.maxArcana > 1 ? `Solo puedes invocar ${S.mods.maxArcana} arcanos por mano.` : 'Solo puedes invocar un arcano por mano.';
  const orient = action.orientation === 'reversed' ? 'reversed' : action.orientation === 'upright' ? 'upright' : null;
  if (!orient) return 'Orientación no válida.';
  const fx = H[slot.id][orient === 'upright' ? 'u' : 'r'];
  const n = arcanaParam(slot.id, 'holdem', orient, slot.level);
  const L = slot.level;
  let q = null;
  let target;
  if (fx.tgt === 'rival') {
    const cands = rivalsFor(S, p, fx, n, L);
    if (!cands.length) return 'No hay ningún objetivo válido para ese arcano.';
    q = action.target ? cands.find((c) => c.id === action.target) : cands.slice().sort((a, b) => b.chips - a.chips)[0];
    if (!q) return 'Objetivo no válido.';
    target = q.id;
  } else if (!fx.ok({ S, p, n, L })) return 'Ese arcano no puede usarse ahora.';
  p.used.push(slot.id);
  if (p.bot) S.botInvoked = (S.botInvoked | 0) + 1;
  p.rest[slot.id] = arcanaRest(slot.level);
  const a = BY_ID[slot.id];
  E('arcana', `${nm(p)} invoca ${a.name}${orient === 'reversed' ? ' invertido' : ''}${q ? ' contra ' + nm(q) : ''}.`, {
    playerId: p.id, id: slot.id, orientation: orient, target, level: L,
  });
  fx.run({ S, p, q, n, L, rng, E });
  p.lastAction = `${a.name}${orient === 'reversed' ? ' (inv.)' : ''}`;
  return null;
}

// ───────────────────────── flujo de la mano ─────────────────────────

export function createGame({ players = [], config = {}, seed = 1 } = {}) {
  const S = {
    mode: MODE,
    config: { smallBlind: 5, bigBlind: 10, ...config, reveal: normReveal('holdem', config && config.reveal), omen: !!(config && config.omen) },
    seed: (Number(seed) >>> 0) || 1,
    ctr: 0,
    handNo: 0,
    phase: 'waiting',
    players: [],
    deck: [],
    board: [],
    runout: [],
    burned: [],
    board2: null,
    dealerSeat: -1,
    sb: 0,
    bb: 0,
    currentBet: 0,
    minRaise: 0,
    turn: null,
    omen: null,
    mods: defaultMods(),
    fx: blankFxHand(),
    winners: null,
    revealed: false,
    deadline: null,
    log: [],
    lastEvents: [],
    lastRemoved: null,
  };
  S.sb = S.config.smallBlind;
  S.bb = S.config.bigBlind;
  for (const p of players) S.players.push(makePlayer(p, S.players.length));
  return S;
}

function freeSeat(S) {
  const used = new Set(S.players.map((p) => p.seat));
  let s = 0;
  while (used.has(s)) s++;
  return s;
}

export function addPlayer(state, p) {
  const S = clone(state);
  if (byId(S, p.id)) return S;
  const np = makePlayer(p, freeSeat(S));
  np.since = S.handNo;
  np.out = inStreet(S);
  S.players.push(np);
  S.players.sort((a, b) => a.seat - b.seat);
  return S;
}

export function removePlayer(state, id) {
  const S = clone(state);
  const p = byId(S, id);
  if (!p) return S;
  const rng = rngOf(S);
  const { events, E } = emitter(S);
  S.lastRemoved = { id, chips: p.chips };
  const inHand = inStreet(S) && !p.out && !p.folded;
  if (inHand || (inStreet(S) && p.total > 0)) {
    // Se queda como fantasma hasta el final de la mano para no perder su aportación al bote.
    const wasTurn = S.turn === id;
    if (!p.folded) doFold(S, p, E, true);
    p.left = true;
    p.chips = 0;
    if (wasTurn) advance(S, rng, E, S.players.indexOf(p));
    else if (S.players.filter((q) => !q.out && !q.folded).length <= 1) advance(S, rng, E, S.players.indexOf(p));
  } else {
    S.players = S.players.filter((q) => q.id !== id);
  }
  S.lastEvents = events;
  return S;
}

const inHandPlayers = (S) => S.players.filter((p) => !p.out && !p.left);
const alivePlayers = (S) => S.players.filter((p) => !p.out && !p.folded);

export function startHand(state, rng) {
  const S = clone(state);
  rng = rngOf(S, rng);
  const { events, E } = emitter(S);
  if (inStreet(S)) return { state, events: [], error: 'La mano anterior no ha terminado.' };
  S.players = S.players.filter((p) => !p.left);
  S.handNo++;
  S.botInvoked = 0;
  S.mods = defaultMods();
  const omenId = S.config.omen ? ARCANA[Math.floor(rng() * ARCANA.length)].id : null;
  S.omen = omenId ? { id: omenId } : null;
  if (omenId) OMEN_H[omenId](S.mods);
  S.fx = blankFxHand();
  S.board = [];
  S.board2 = null;
  S.runout = [];
  S.burned = [];
  S.winners = null;
  S.revealed = false;
  S.turn = null;
  S.currentBet = 0;
  for (const p of S.players) {
    p.cards = [];
    p.folded = false;
    p.allIn = false;
    p.bet = 0;
    p.total = 0;
    p.acted = false;
    p.noReraise = false;
    tickRest(p, S.mods);
    p.lastAction = null;
    p.out = p.chips <= 0;
  }
  if (omenId) E('omen', `Presagio: ${BY_ID[omenId].name}. ${omenText(omenId, 'holdem')}`, { id: omenId });
  const order = inHandPlayers(S).filter((p) => !p.out);
  if (order.length < 2) {
    S.phase = 'waiting';
    E('info', 'Esperando jugadores con fichas.');
    S.lastEvents = events;
    return { state: S, events };
  }
  // Botón
  let di = order.findIndex((p) => p.seat > S.dealerSeat);
  if (di < 0) di = 0;
  S.dealerSeat = order[di].seat;
  const n = order.length;
  const sbP = n === 2 ? order[di] : order[(di + 1) % n];
  const bbP = n === 2 ? order[(di + 1) % n] : order[(di + 2) % n];
  const baseSb = S.config.smallBlind * S.mods.blindMult;
  const baseBb = S.config.bigBlind * S.mods.blindMult;
  S.sb = baseSb;
  S.bb = baseBb;
  // Reparto
  S.deck = shuffle(newDeck(1), rng);
  for (let r = 0; r < 2; r++) for (const p of order) p.cards.push(S.deck.pop());
  for (const p of order) E('deal', `${nm(p)} recibe dos cartas.`, { to: p.id, card: null });
  S.runout = [S.deck.pop(), S.deck.pop(), S.deck.pop(), S.deck.pop(), S.deck.pop()];
  E('info', `Mano ${S.handNo}: botón de ${nm(order[di])}.`, { dealer: order[di].id });
  // Presagios al inicio
  const m = S.mods;
  if (m.anteSB) for (const p of order) payDead(S, p, baseSb, E, 'ante');
  if (m.anteBB) for (const p of order) payDead(S, p, baseBb, E, 'ante');
  if (m.buttonAnte) payDead(S, order[di], baseSb, E, 'ante del botón');
  if (m.richPays) {
    const rich = order.slice().sort((a, b) => b.chips - a.chips)[0];
    payDead(S, rich, baseSb, E, 'equidad');
  }
  const bonusFromRivals = (p, why) => {
    for (const q of order) {
      if (q.id === p.id) continue;
      const a = Math.max(0, Math.min(baseSb, q.chips - baseBb));
      if (a > 0) { q.chips -= a; p.chips += a; }
    }
    E('effect', `${nm(p)} ${why} y cobra una ciega pequeña a cada rival.`, { playerId: p.id });
  };
  if (m.pairBonus) for (const p of order) if (p.cards[0].r === p.cards[1].r) bonusFromRivals(p, 'recibe pareja');
  if (m.suitedBonus) for (const p of order) if (p.cards[0].s === p.cards[1].s) bonusFromRivals(p, 'recibe cartas del mismo palo');
  if (m.exposeHigh) for (const p of order) { S.fx.exposed[p.id] = [highIdx(p.cards)]; E('effect', `${nm(p)} muestra su carta más alta: ${cardStr(p.cards[highIdx(p.cards)])}.`, { playerId: p.id, card: p.cards[highIdx(p.cards)] }); }
  if (m.leftPeek) {
    order.forEach((p, i) => {
      const left = order[(i + 1) % n];
      const idx = Math.floor(rng() * 2);
      (S.fx.seen[p.id] ||= {})[left.id] = [idx];
    });
  }
  // Ciegas
  const sbAmt = m.blindSwap ? baseBb : baseSb;
  const bbAmt = m.blindSwap ? baseSb : baseBb;
  postBlind(S, sbP, sbAmt, E, 'ciega pequeña');
  postBlind(S, bbP, bbAmt, E, 'ciega grande');
  S.currentBet = Math.max(0, ...S.players.map((p) => p.bet));
  S.minRaise = Math.max(baseBb, 1);
  S.phase = 'preflop';
  const start = S.players.indexOf(order[(order.indexOf(bbP) + 1) % n]);
  advance(S, rng, E, start - 1 < 0 ? S.players.length - 1 : start - 1);
  S.lastEvents = events;
  return { state: S, events };
}

function postBlind(S, p, amt, E, label) {
  const a = Math.min(amt, p.chips);
  p.chips -= a;
  p.bet += a;
  p.total += a;
  if (p.chips === 0) p.allIn = true;
  E('bet', `${nm(p)} pone la ${label} (${a}).`, { playerId: p.id, amount: a, blind: true });
}

const needsAction = (S, p) => !p.out && !p.folded && !p.left && !p.allIn && p.chips > 0 && (!p.acted || p.bet < S.currentBet);

/** Busca el siguiente jugador que debe actuar tras el índice fromIdx; si nadie, cierra la calle. */
function advance(S, rng, E, fromIdx) {
  const alive = alivePlayers(S);
  if (alive.length <= 1) return awardUncontested(S, E);
  const n = S.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (((fromIdx + k) % n) + n) % n;
    if (needsAction(S, S.players[i])) {
      S.turn = S.players[i].id;
      return;
    }
  }
  S.turn = null;
  endStreet(S, rng, E);
}

function dealStreet(S, rng, E) {
  const next = NEXT_STREET[S.phase];
  S.phase = next;
  const m = S.mods;
  if (next === 'flop') {
    S.board.push(S.runout.shift(), S.runout.shift(), S.runout.shift());
    if (m.flopLift) {
      let li = 0;
      S.board.forEach((c, i) => { if (RANK_VALUE[c.r] < RANK_VALUE[S.board[li].r]) li = i; });
      S.burned.push(S.board[li]);
      S.board[li] = drawD(S);
      E('effect', 'El Mago sustituye la carta más baja del flop.');
    }
    if (m.towerFlop) {
      let hi = 0;
      S.board.forEach((c, i) => { if (RANK_VALUE[c.r] > RANK_VALUE[S.board[hi].r]) hi = i; });
      S.burned.push(S.board[hi]);
      S.board[hi] = drawD(S);
      E('burn', 'La Torre destruye la carta más alta del flop.');
    }
    E('deal', `Flop: ${S.board.map(cardStr).join(' ')}`, { board: S.board.slice(), street: 'flop' });
  } else {
    if (next === 'turn' && m.deathBurn) {
      const i = Math.floor(rng() * S.board.length);
      S.burned.push(S.board[i]);
      S.board[i] = drawD(S);
      E('burn', 'La Muerte quema una carta del flop y sale otra.', { index: i });
    }
    S.board.push(S.runout.shift());
    E('deal', `${next === 'turn' ? 'Turn' : 'River'}: ${cardStr(S.board[S.board.length - 1])}`, { board: S.board.slice(), street: next });
  }
}

function endStreet(S, rng, E) {
  // Los efectos "durante N rondas" se consumen.
  for (const key of ['noRaise', 'noCheck', 'noFold']) {
    for (const id of Object.keys(S.fx[key])) {
      S.fx[key][id]--;
      if (S.fx[key][id] <= 0) delete S.fx[key][id];
    }
  }
  if (S.fx.raiseLock) {
    S.fx.raiseLock.left--;
    if (S.fx.raiseLock.left <= 0) S.fx.raiseLock = null;
  }
  S.currentBet = 0;
  S.minRaise = Math.max(S.bb, 1);
  for (const p of S.players) { p.bet = 0; p.acted = false; p.noReraise = false; }
  const alive = alivePlayers(S);
  const active = alive.filter((p) => !p.allIn);
  if (S.phase === 'river') return showdown(S, rng, E);
  if (active.length <= 1) return runoutAndShowdown(S, rng, E);
  dealStreet(S, rng, E);
  const di = S.players.findIndex((p) => p.seat === S.dealerSeat);
  advance(S, rng, E, di);
}

function runoutAndShowdown(S, rng, E) {
  while (S.phase !== 'river') dealStreet(S, rng, E);
  showdown(S, rng, E);
}

function doFold(S, p, E, silent) {
  p.folded = true;
  p.lastAction = 'Se retira';
  const pct = Math.max(S.fx.foldRefund[p.id] || 0, S.mods.foldRefund || 0);
  if (pct > 0 && p.bet > 0) {
    const r = Math.floor((p.bet * Math.min(100, pct)) / 100);
    if (r > 0) { p.bet -= r; p.total -= r; p.chips += r; E('effect', `${nm(p)} recupera ${r} al retirarse.`, { playerId: p.id }); }
  }
  for (const t of S.fx.foldTax) {
    const to = byId(S, t.to);
    if (to && to.id !== p.id && p.chips > 0) {
      const a = transfer(S, p, to, t.sb * S.sb);
      if (a > 0) E('bet', `${nm(p)} paga ${a} de tributo solar a ${nm(to)}.`, { playerId: p.id, amount: a });
    }
  }
  if (!silent) E('action', `${nm(p)} se retira.`, { playerId: p.id });
}

// ───────────────────────── bote y showdown ─────────────────────────

/** Divide las aportaciones en bote principal y botes laterales. */
export function buildPots(players) {
  const live = players.filter((p) => !p.folded && p.total > 0);
  const levels = [...new Set(live.map((p) => p.total))].sort((a, b) => a - b);
  const pots = [];
  let prev = 0;
  for (const lv of levels) {
    let amount = 0;
    for (const p of players) amount += Math.min(p.total, lv) - Math.min(p.total, prev);
    const eligible = live.filter((p) => p.total >= lv).map((p) => p.id);
    if (amount > 0) pots.push({ amount, eligible });
    prev = lv;
  }
  const sum = players.reduce((a, p) => a + p.total, 0);
  const inPots = pots.reduce((a, p) => a + p.amount, 0);
  if (sum > inPots) {
    if (pots.length) pots[pots.length - 1].amount += sum - inPots;
    else pots.push({ amount: sum, eligible: players.filter((p) => !p.folded).map((p) => p.id) });
  }
  return pots;
}

function seatOrderFromDealer(S) {
  const arr = S.players.slice().sort((a, b) => a.seat - b.seat);
  const i = arr.findIndex((p) => p.seat > S.dealerSeat);
  return i < 0 ? arr : arr.slice(i).concat(arr.slice(0, i));
}

function finishPayouts(S, E, payout, contested) {
  S.potFinal = potOf(S);
  // Refugio de la Emperatriz: los perdedores recuperan parte de lo aportado, a costa de los ganadores.
  for (const p of S.players) {
    const pct = S.fx.loseRefund[p.id];
    if (!pct || (payout[p.id] || 0) > 0 || p.total <= 0) continue;
    let refund = Math.floor((p.total * Math.min(100, pct)) / 100);
    const winners = S.players.filter((w) => (payout[w.id] || 0) - w.total > 0);
    const sumNet = winners.reduce((a, w) => a + (payout[w.id] - w.total), 0);
    if (!winners.length || refund <= 0) continue;
    refund = Math.min(refund, sumNet);
    let left = refund;
    for (const w of winners) {
      const take = Math.min(left, Math.floor((refund * (payout[w.id] - w.total)) / sumNet));
      payout[w.id] -= take;
      payout[p.id] = (payout[p.id] || 0) + take;
      left -= take;
    }
    if (left > 0) {
      const w = winners.sort((a, b) => payout[b.id] - payout[a.id])[0];
      const take = Math.min(left, payout[w.id]);
      payout[w.id] -= take;
      payout[p.id] = (payout[p.id] || 0) + take;
    }
    E('effect', `${nm(p)} recupera parte de lo aportado.`, { playerId: p.id });
  }
  for (const p of S.players) p.chips += payout[p.id] || 0;
  // Presagio del Juicio: el ganador cobra una ciega grande a cada rival.
  if (S.mods.winnerBonus) {
    for (const w of S.players) {
      if ((payout[w.id] || 0) - w.total <= 0) continue;
      for (const q of S.players) {
        if (q.id === w.id || (payout[q.id] || 0) - q.total > 0) continue;
        const a = Math.min(S.bb, q.chips);
        if (a > 0) { q.chips -= a; w.chips += a; }
      }
      E('effect', `${nm(w)} cobra una ciega grande a cada rival.`, { playerId: w.id });
    }
  }
  S.phase = 'showdown';
  S.turn = null;
  S.currentBet = 0;
  for (const p of S.players) { p.bet = 0; p.total = 0; }
}

function awardUncontested(S, E) {
  const winner = alivePlayers(S)[0];
  const payout = {};
  const pot = potOf(S);
  if (winner) payout[winner.id] = pot;
  S.revealed = false;
  S.winners = winner ? [{ id: winner.id, amount: pot, handName: null, best: null }] : [];
  if (winner) E('win', `${nm(winner)} gana ${pot} sin enseñar cartas.`, { playerId: winner.id, amount: pot });
  finishPayouts(S, E, payout, false);
}

/** { used, core } de la mejor mano (sin `cat`). */
const bestOf = (cards, ev) => { const b = bestCards(cards, ev); return { used: b.used, core: b.core }; };

function showdown(S, rng, E) {
  S.phase = 'showdown';
  const alive = alivePlayers(S);
  const order = seatOrderFromDealer(S);
  if (S.board.length < 5) while (S.runout.length && S.board.length < 5) S.board.push(S.runout.shift());
  const boards = [S.board.slice()];
  if (S.mods.runTwice && S.board.length === 5 && S.deck.length) {
    const extra = S.board.slice(0, 4).concat([drawD(S)]);
    boards.push(extra);
    S.board2 = extra;
    S.burned.push(extra[4]); // la segunda carta de river sale del mazo (no se repite en la cuenta de cartas)
  }
  const evals = boards.map((b) => {
    const m = {};
    for (const p of alive) m[p.id] = evaluate(p.cards.concat(b));
    return m;
  });
  const payout = {};
  const pots = buildPots(S.players);
  for (const pot of pots) {
    if (pot.eligible.length === 1) {
      payout[pot.eligible[0]] = (payout[pot.eligible[0]] || 0) + pot.amount;
      continue;
    }
    const shares = boards.length === 2 ? [Math.ceil(pot.amount / 2), Math.floor(pot.amount / 2)] : [pot.amount];
    shares.forEach((share, bi) => {
      let best = -1;
      for (const id of pot.eligible) best = Math.max(best, evals[bi][id].score);
      const wins = order.filter((p) => pot.eligible.includes(p.id) && evals[bi][p.id].score === best);
      const each = Math.floor(share / wins.length);
      let rem = share - each * wins.length;
      for (const w of wins) {
        payout[w.id] = (payout[w.id] || 0) + each + (rem > 0 ? 1 : 0);
        if (rem > 0) rem--;
      }
    });
  }
  S.revealed = true;
  E('showdown', 'Enseñar cartas.', {
    board: S.board.slice(),
    board2: S.board2,
    hands: alive.map((p) => ({ id: p.id, cards: p.cards.slice(), handName: evals[0][p.id].name })),
  });
  S.winners = Object.keys(payout)
    .filter((id) => payout[id] > 0)
    .map((id) => ({ id, amount: payout[id], handName: evals[0][id] ? evals[0][id].name : null, best: evals[0][id] ? bestOf(byId(S, id).cards.concat(boards[0]), evals[0][id]) : null }));
  for (const w of S.winners) {
    const p = byId(S, w.id);
    E('win', `${nm(p)} gana ${w.amount}${w.handName ? ' con ' + w.handName : ''}.`, { playerId: w.id, amount: w.amount, handName: w.handName });
  }
  finishPayouts(S, E, payout, true);
  // finishPayouts puede reajustar pagos (Refugio): sincroniza lo mostrado.
  for (const w of S.winners) w.amount = payout[w.id] ?? w.amount;
  S.winners = S.winners.filter((w) => w.amount > 0);
}

// ───────────────────────── acciones ─────────────────────────

function legalBase(S, p) {
  const out = { fold: false, check: false, call: false, raise: false, allin: 0, arcana: [] };
  if (!inStreet(S) || S.turn !== p.id || p.folded || p.allIn) return out;
  const fx = S.fx;
  const toCall = Math.max(0, S.currentBet - p.bet);
  const blocked = (fx.raiseLock && fx.raiseLock.left > 0 && fx.raiseLock.except !== p.id) || fx.noRaise[p.id] > 0 || p.noReraise;
  const maxTotal = p.bet + p.chips;
  const cap = S.mods.capRaiseBB ? S.currentBet + S.mods.capRaiseBB * S.bb : Infinity;
  out.fold = !(fx.noFold[p.id] > 0);
  out.check = toCall === 0 && !(fx.noCheck[p.id] > 0);
  out.call = toCall > 0 ? Math.min(toCall, p.chips) : false;
  const minTotal = S.currentBet + S.minRaise;
  if (!blocked && p.chips > toCall) {
    const hi = Math.min(maxTotal, cap);
    if (hi >= minTotal) out.raise = { min: minTotal, max: hi };
  }
  if (p.chips > 0) {
    if (p.chips <= toCall) out.allin = p.chips;
    else if (!blocked && maxTotal <= cap) out.allin = p.chips;
  }
  if (!out.fold && !out.check && !out.call && !out.raise && !out.allin) out.check = true;
  return out;
}

export function legal(state, playerId) {
  const p = byId(state, playerId);
  if (!p) return null;
  const out = legalBase(state, p);
  out.arcana = p.arcana.map((slot) => arcanaState(state, p, slot));
  out.arcanaLeft = Math.max(0, state.mods.maxArcana - p.used.length);
  return out;
}

/** Sube la apuesta de la ronda de p hasta `target` (total en la ronda). */
function putBet(S, p, target) {
  const add = target - p.bet;
  p.chips -= add;
  p.bet = target;
  p.total += add;
  if (p.chips === 0) p.allIn = true;
  if (target > S.currentBet) {
    const inc = target - S.currentBet;
    const full = inc >= S.minRaise;
    S.currentBet = target;
    for (const q of S.players) {
      if (q === p || q.folded || q.out || q.allIn) continue;
      if (full) q.noReraise = false;
      else if (q.acted) q.noReraise = true;
      q.acted = false;
    }
    if (full) S.minRaise = inc;
  }
  p.acted = true;
}

export function applyAction(state, playerId, action, rng) {
  const S = clone(state);
  rng = rngOf(S, rng);
  const { events, E } = emitter(S);
  const fail = (error) => ({ state, events: [], error });
  const p = byId(S, playerId);
  if (!p) return fail('No estás en esta mesa.');
  if (!action || typeof action.type !== 'string') return fail('Acción no válida.');
  if (!inStreet(S)) return fail('No hay una mano en curso.');
  if (S.turn !== p.id) return fail('No es tu turno.');
  const lg = legalBase(S, p);
  const idx = S.players.indexOf(p);

  switch (action.type) {
    case 'arcana': {
      const err = invoke(S, p, action, rng, E);
      if (err) return fail(err);
      if (S.fx.force) {
        S.fx.force = false;
        S.turn = null;
        runoutAndShowdown(S, rng, E);
      } else if (p.folded || p.allIn || S.players.filter((q) => !q.out && !q.folded).length <= 1) {
        advance(S, rng, E, idx);
      }
      S.lastEvents = events;
      return { state: S, events };
    }
    case 'fold':
      if (!lg.fold) return fail('No puedes retirarte ahora.');
      doFold(S, p, E);
      break;
    case 'check':
      if (!lg.check) return fail('No puedes pasar.');
      p.acted = true;
      p.lastAction = 'Pasa';
      E('action', `${nm(p)} pasa.`, { playerId: p.id });
      break;
    case 'call': {
      if (!lg.call) return fail('No hay nada que igualar.');
      const amt = lg.call;
      putBet(S, p, p.bet + amt);
      p.lastAction = p.allIn ? 'All-in' : `Iguala ${amt}`;
      E('action', `${nm(p)} iguala${p.allIn ? ' (all-in)' : ''} ${amt}.`, { playerId: p.id, amount: amt });
      break;
    }
    case 'raise': {
      const amount = Math.floor(Number(action.amount));
      if (!Number.isFinite(amount)) return fail('Cantidad no válida.');
      const total = p.bet + p.chips;
      if (amount === total && lg.allin) return applyAllin(S, p, lg, idx, rng, E, events, state);
      if (!lg.raise) return fail('No puedes subir ahora.');
      if (amount < lg.raise.min) return fail(`La subida mínima es hasta ${lg.raise.min}.`);
      if (amount > lg.raise.max) return fail(`No puedes subir más de ${lg.raise.max}.`);
      putBet(S, p, amount);
      p.lastAction = p.allIn ? 'All-in' : `Sube a ${amount}`;
      E('action', `${nm(p)} sube a ${amount}${p.allIn ? ' (all-in)' : ''}.`, { playerId: p.id, amount });
      break;
    }
    case 'allin':
      if (!lg.allin) return fail('No puedes ir all-in ahora.');
      return applyAllin(S, p, lg, idx, rng, E, events, state);
    default:
      return fail('Acción desconocida.');
  }
  p.acted = true;
  advance(S, rng, E, idx);
  S.lastEvents = events;
  return { state: S, events };
}

function applyAllin(S, p, lg, idx, rng, E, events) {
  const total = p.bet + p.chips;
  const amt = p.chips;
  putBet(S, p, total);
  p.lastAction = 'All-in';
  E('action', `${nm(p)} va all-in (${amt}).`, { playerId: p.id, amount: amt });
  advance(S, rng, E, idx);
  S.lastEvents = events;
  return { state: S, events };
}

export function pending(state) {
  const S = state;
  return { playerId: inStreet(S) ? S.turn : null, phase: S.phase, handOver: S.phase === 'showdown' || S.phase === 'waiting' };
}

export function timeoutAction(state, playerId) {
  const p = byId(state, playerId);
  if (!p) return { type: 'fold' };
  const lg = legalBase(state, p);
  if (lg.check) return { type: 'check' };
  if (lg.fold) return { type: 'fold' };
  if (lg.call) return { type: 'call' };
  if (lg.raise) return { type: 'raise', amount: lg.raise.min };
  if (lg.allin) return { type: 'allin' };
  return { type: 'check' };
}

// ───────────────────────── bots ─────────────────────────

function botRng(S, p) {
  return mulberry32(((S.seed >>> 0) ^ Math.imul(S.handNo + 13, 2654435761) ^ Math.imul(S.board.length * 977 + p.used.length * 131 + p.chips + p.bet + S.currentBet, 40503)) >>> 0);
}

const visibleBoard = (S) => (S.mods.flopHidden && S.phase === 'flop' ? S.board.slice(0, 2) : S.board);

function botWants(S, p, id, orient, eq, toCall) {
  const board = S.board.length;
  if (orient === 'upright') {
    switch (id) {
      case 'fool': return board === 0 && preflopScore(p.cards[0], p.cards[1]) < 7;
      case 'hanged_man': return toCall > 0 && eq < 0.2;
      case 'wheel': case 'death': case 'moon': return board >= 3 && eq < 0.65;
      case 'devil': return eq < 0.55;
      case 'chariot': case 'magician': case 'judgement': case 'hierophant': case 'lovers': case 'tower': return eq < 0.7;
      default: return true;
    }
  }
  return true;
}

export function botAction(state, playerId, rng) {
  const S = state;
  const p = byId(S, playerId);
  if (!p || !inStreet(S) || S.turn !== p.id) return null;
  const r = typeof rng === 'function' ? rng : botRng(S, p);
  const lg = legal(S, p.id);
  const pers = personality(p.id);
  const opps = alivePlayers(S).filter((q) => q.id !== p.id).length;
  const vb = visibleBoard(S);
  const eq = equity(p.cards, vb, Math.min(opps, 5), r, vb.length >= 3 ? 90 : 60);
  const toCall = lg.call || 0;

  // Arcanos: como mucho un bot por mano en la mesa, ~20 % por bot y solo si el efecto sirve ahora.
  if (botMayInvoke(S, p)) {
    const avail = lg.arcana.filter((a) => a.upright || a.reversed);
    const ups = avail.filter((a) => a.upright && botWants(S, p, a.id, 'upright', eq, toCall));
    if (ups.length) {
      const a = ups[Math.floor(r() * ups.length)];
      const act = { type: 'arcana', id: a.id, orientation: 'upright' };
      if (a.uprightTargets.length) act.target = a.uprightTargets[Math.floor(r() * a.uprightTargets.length)];
      return act;
    }
    // Invertido (contra un rival): solo con buena mano y objetivo válido.
    const revs = eq >= 0.45 ? avail.filter((a) => a.reversed && a.targets.length) : [];
    if (revs.length && r() < 0.5) {
      const a = revs[Math.floor(r() * revs.length)];
      return { type: 'arcana', id: a.id, orientation: 'reversed', target: a.targets[Math.floor(r() * a.targets.length)] };
    }
  }

  const pot = potOf(S);
  const fair = 1 / (opps + 1);
  const bb = S.bb;
  const raiseTo = (frac) => {
    if (!lg.raise) return null;
    const want = S.currentBet + Math.max(S.minRaise, Math.round(pot * frac));
    const amt = Math.max(lg.raise.min, Math.min(lg.raise.max, want));
    if (amt >= lg.raise.max * 0.75 && lg.allin) return { type: 'allin' };
    return { type: 'raise', amount: amt };
  };
  if (toCall === 0) {
    if (eq > fair + 0.2 - pers.aggro * 0.08) {
      const act = raiseTo(0.45 + eq * 0.5 + r() * 0.2);
      if (act && r() < 0.55 + pers.aggro * 0.4) return act;
    }
    if (lg.raise && r() < 0.03 + pers.aggro * 0.06 && opps <= 2) return raiseTo(0.4) || (lg.check ? { type: 'check' } : { type: 'fold' });
    if (lg.check) return { type: 'check' };
    const forced = raiseTo(0.5);
    if (eq > fair && forced) return forced;
    return lg.fold ? { type: 'fold' } : lg.allin ? { type: 'allin' } : { type: 'check' };
  }
  const need = toCall / (pot + toCall);
  const edge = eq - need;
  const stackFrac = toCall / Math.max(1, p.chips + p.bet);
  if (edge > 0.02 - pers.loose * 0.06 && !(stackFrac > 0.6 && eq < 0.55)) {
    if (eq > fair + 0.22 && r() < 0.25 + pers.aggro * 0.4) {
      const act = raiseTo(0.6 + r() * 0.5);
      if (act) return act;
    }
    return lg.call ? { type: lg.call >= p.chips && !lg.raise ? 'allin' : 'call' } : { type: 'allin' };
  }
  if (toCall <= bb && eq > fair * 0.7 && r() < 0.3 + pers.loose * 0.4) return { type: 'call' };
  if (lg.fold) return { type: 'fold' };
  return lg.call ? { type: 'call' } : { type: 'allin' };
}

// ───────────────────────── vista ─────────────────────────

function knownIdx(S, viewerId, q) {
  const set = new Set(S.fx.exposed[q.id] || []);
  const seen = S.fx.seen[viewerId];
  if (seen && seen[q.id]) for (const i of seen[q.id]) set.add(i);
  return set;
}

export function view(state, playerId) {
  const S = state;
  const me = byId(S, playerId);
  const showdownOpen = S.phase === 'showdown' && S.revealed;
  const rule = normReveal('holdem', S.config.reveal);
  const board = S.mods.flopHidden && S.phase === 'flop' ? S.board.map((c, i) => (i === 2 ? null : c)) : S.board.slice();
  const players = S.players
    .filter((p) => !p.left)
    .map((p) => {
      const mine = p.id === playerId;
      const known = knownIdx(S, playerId, p);
      const reveal = showdownOpen && !p.folded && !p.out;
      let cards = [];
      if (p.cards.length) {
        // config.reveal: 'one' enseña la primera carta repartida a cada rival, 'all' las dos (solo a quien sigue en la mano).
        const open = (i) => !p.folded && !p.out && (rule === 'all' || (rule === 'one' && i === 0));
        cards = p.cards.map((c, i) => (mine || reveal || known.has(i) || open(i) ? c : null));
        if (p.folded && !mine && !reveal) cards = p.cards.map((c, i) => (known.has(i) ? c : null));
      }
      let handName = null;
      if ((reveal || S.fx.publicHand[p.id]) && p.cards.length === 2 && !p.folded && (S.board.length >= 3 || S.fx.publicHand[p.id])) {
        const b = S.board.length >= 3 ? S.board : [];
        handName = evaluate(p.cards.concat(b)).name;
      }
      return {
        id: p.id,
        name: p.name,
        avatarUrl: p.avatarUrl,
        chips: p.chips,
        bet: p.bet,
        total: p.total,
        arcanaUsed: p.used.slice(),
        lastAction: p.lastAction,
        bot: p.bot,
        seat: p.seat,
        folded: p.folded,
        allIn: p.allIn,
        out: p.out,
        inHand: !p.out && p.cards.length === 2,
        cards,
        handName,
      };
    });
  let youView = null;
  if (me) {
    let handName = null;
    let best = null;
    if (me.cards.length === 2 && S.board.length >= 3 && !me.folded) {
      const ev = evaluate(me.cards.concat(S.board));
      handName = ev.name;
      best = bestOf(me.cards.concat(S.board), ev);
    }
    const until = S.fx.foresight[me.id] || 0;
    const foresight = until > S.board.length ? S.runout.slice(0, until - S.board.length) : [];
    youView = {
      id: me.id,
      cards: me.cards.slice(),
      handName,
      best,
      arcana: me.arcana.map((a) => ({ id: a.id, level: a.level, usedThisHand: me.used.includes(a.id), rest: me.rest[a.id] || 0 })),
      legal: legal(S, me.id),
      foresight,
      notes: (S.fx.notes[me.id] || []).slice(-6),
    };
  }
  return {
    mode: 'holdem',
    phase: S.phase,
    handNo: S.handNo,
    omen: S.config.omen && S.omen ? { id: S.omen.id, text: omenText(S.omen.id, 'holdem') } : null,
    turn: S.turn,
    deadline: S.deadline,
    log: S.log.slice(-30),
    players,
    board,
    board2: S.phase === 'showdown' ? S.board2 : null,
    pot: S.phase === 'showdown' ? S.potFinal || 0 : potOf(S),
    currentBet: S.currentBet,
    minRaise: S.minRaise,
    dealerSeat: S.dealerSeat,
    winners: S.phase === 'showdown' ? S.winners : null,
    you: youView,
    blinds: { small: S.sb, big: S.bb },
    config: { smallBlind: S.config.smallBlind, bigBlind: S.config.bigBlind, reveal: rule, omen: !!S.config.omen },
    peekCard: S.mods.flopPeek && S.phase === 'preflop' && S.runout.length ? S.runout[0] : null,
  };
}
