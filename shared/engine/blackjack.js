// Motor de Blackjack multijugador contra la banca con los 22 arcanos (1 por mano, la carta usada descansa) y Presagio opcional.
// Estado 100% serializable (JSON). Sin dependencias de Node. Sin Date.now(): el servidor pone state.deadline.
import { ARCANA, BY_ID, MAX_PER_HAND, arcanaParam, arcanaRest, omenText } from '../arcana.js';
import { newDeck, bjTotal, bjCardValue, cardStr, normReveal } from './cards.js';
import { mulberry32, shuffle } from './rng.js';
import { basicBlackjack, botMayInvoke, personality } from './bots.js';

export const MODE = 'blackjack';
const DECKS = 2;

// ───────────────────────── utilidades ─────────────────────────

const clone = (s) => structuredClone(s);
const byId = (S, id) => S.players.find((p) => p.id === id);
const nm = (p) => (p ? p.name || p.id : '?');
const clampLevel = (l) => Math.max(1, Math.min(3, Number(l) || 1));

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

const blankFx = () => ({
  winBonus: 0, winPenalty: 0, tiePct: 0, mercy: 0, lantern: 0, noDouble: false, bustExtra: 0,
  pacts: [], tributes: [], balance: 0, refund: 0,
  hitsLeft: null, mustReach: 0, surrendered: false, peek: null,
});
const blankHand = () => ({ cards: [], status: 'waiting', doubled: false, adj: 0, forced21: false, natural: false, redrawn: false, hangedMin: 0, pair: false });
const defaultMods = () => ({
  faceVal: 10, limit: 21, bjPay: 1.5, hitBelow: 17, softHit17: false, winMult: 1, lossRefund: 0,
  tieWins: false, doubleAny: false, fiveCard: false, bonus21: false, pairBonus: false, doubleBonus: false,
  bustHalf: false, showNext: false, dealerBoth: false, dealerNoSoft: false, dealerFrozen: false,
  dealerPenalty: 0, holeRevealed: false, towerReroll: false, lowOut: false, mercyAll: false,
  maxArcana: MAX_PER_HAND, restReset: false, restLess: 0,
});

function makePlayer(p) {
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
    bet: 0,
    lastBet: 0,
    startChips: 0,
    hand: blankHand(),
    fx: blankFx(),
    lastAction: null,
    out: false,
    result: null,
  };
}

// Totales con las reglas del Presagio y los efectos activos.
function info(S, hand, isDealer = false) {
  const m = S.mods;
  if (hand.forced21) return { total: 21, soft: false, hard: 21 };
  let r = bjTotal(hand.cards, { faceVal: m.faceVal, limit: m.limit, adj: hand.adj || 0, noSoft: isDealer && m.dealerNoSoft });
  if (hand.hangedMin && r.total >= hand.hangedMin && r.total <= m.limit) r = { total: 21, soft: false, hard: 21 };
  return r;
}
const handTotal = (S, p) => info(S, p.hand).total;
const gainOf = (S, hand, extra, isDealer) => {
  const t = info(S, { ...hand, cards: hand.cards.concat(extra) }, isDealer).total;
  return t <= S.mods.limit ? t : -t;
};

// ───────────────────────── mazo ─────────────────────────

function buildDeck(S, rng) {
  let cards = newDeck(DECKS);
  if (S.mods.lowOut) {
    const keep = [];
    for (const c of cards) (c.r === '2' || c.r === '3' ? S.burned : keep).push(c);
    cards = keep;
  }
  S.deck = shuffle(cards, rng);
  S.deckGen++;
}
function refill(S, rng) {
  let pool = S.burned.splice(0);
  if (!pool.length) pool = newDeck(DECKS);
  S.deck = shuffle(pool, rng);
  S.deckGen++;
}
function draw(S, rng) {
  if (!S.deck.length) refill(S, rng);
  return S.deck.pop();
}
function putBack(S, cards, rng) {
  if (!cards.length) return;
  S.deck = shuffle(S.deck.concat(cards), rng);
  S.deckGen++;
}
/** Roba k cartas, elige una según score (max|min) y devuelve las demás al mazo. */
function pickOf(S, k, score, mode, rng) {
  const cands = [];
  for (let i = 0; i < k; i++) cands.push(draw(S, rng));
  let bi = 0;
  for (let i = 1; i < cands.length; i++) {
    const a = score(cands[i]);
    const b = score(cands[bi]);
    if (mode === 'max' ? a > b : a < b) bi = i;
  }
  const chosen = cands.splice(bi, 1)[0];
  putBack(S, cands, rng);
  return chosen;
}
const lowVal = (c) => (c.r === 'A' ? 1 : bjCardValue(c.r, 10));

// ───────────────────────── estado de manos ─────────────────────────

function afterCards(S, p, E, closing = false) {
  const h = p.hand;
  const lim = S.mods.limit;
  let t = info(S, h).total;
  while (t > lim && p.fx.mercy > 0 && h.cards.length > 1) {
    p.fx.mercy--;
    const c = h.cards.pop();
    S.burned.push(c);
    E('arcana', `${nm(p)} se libra de pasarse: ${cardStr(c)} se descarta.`, { playerId: p.id, card: c });
    t = info(S, h).total;
  }
  if (t > lim) {
    if (h.status !== 'bust') {
      h.status = 'bust';
      if (revealOf(S) === 'all') E('bust', `${nm(p)} se pasa con ${t}.`, { playerId: p.id, total: t });
      else E('bust', `${nm(p)} se pasa.`, { playerId: p.id });
    }
    return;
  }
  if (h.status === 'bust') h.status = 'stand';
  if ((closing || t === lim) && (h.status === 'playing' || h.status === 'waiting')) h.status = 'stand';
}

// Regla de visibilidad (config.reveal): los eventos y el log son públicos, así que no llevan cartas de rivales tapadas.
const revealOf = (S) => normReveal('blackjack', S.config.reveal);
const openIdx = (S, i) => { const r = revealOf(S); return r === 'all' || (r === 'one' && i === 0); };
function dealEvent(S, p, i, E) {
  const card = p.hand.cards[i];
  if (openIdx(S, i)) E('deal', `${nm(p)} recibe ${cardStr(card)}.`, { to: p.id, card });
  else E('deal', `${nm(p)} recibe una carta.`, { to: p.id, card: null, hidden: true });
}
const dealCard = (S, p, card, E) => {
  p.hand.cards.push(card);
  dealEvent(S, p, p.hand.cards.length - 1, E);
};

// ───────────────────────── presagios ─────────────────────────

const OMEN_BJ = {
  fool: (m) => { m.faceVal = 9; },
  magician: (m) => { m.bonus21 = true; },
  high_priestess: (m) => { m.showNext = true; },
  empress: (m) => { m.bjPay = 2; },
  emperor: (m) => { m.hitBelow = 16; },
  hierophant: (m) => { m.doubleAny = true; },
  lovers: (m) => { m.pairBonus = true; },
  chariot: (m) => { m.hitBelow = 18; },
  strength: (m) => { m.winMult = 1.25; },
  hermit: (m) => { m.lossRefund = 25; },
  wheel: (m) => { m.limit = 22; },
  justice: (m) => { m.tieWins = true; },
  hanged_man: (m) => { m.softHit17 = true; },
  death: (m) => { m.bustHalf = true; },
  temperance: (m) => { m.fiveCard = true; },
  devil: (m) => { m.doubleBonus = true; },
  tower: (m) => { m.towerReroll = true; },
  star: (m) => { m.restReset = true; },
  moon: (m) => { m.lowOut = true; },
  sun: (m) => { m.dealerBoth = true; },
  judgement: (m) => { m.mercyAll = true; },
  world: (m) => { m.maxArcana = 2; },
};

// ───────────────────────── efectos de los arcanos ─────────────────────────
// Cada efecto: { tgt:'rival'|'dealer'|null, ok(x), run(x) } con x = { S, p, q, n, L, rng, E }.
// ok() solo puede mirar información pública o propia.

const playing = (p) => p.hand.status === 'playing' && !p.hand.doubled;
const targetable = (q) => !q.out && q.bet > 0 && q.hand.cards.length > 0 && q.hand.status !== 'bust' && q.hand.status !== 'blackjack' && !q.fx.surrendered;
const editable = (q) => targetable(q) && !q.hand.doubled;
const dealerReady = (S) => S.dealer.cards.length >= 2 && !S.mods.dealerFrozen;
const burn = (S, c) => S.burned.push(c);

function addBest(x, k, mode) {
  const { S, p, rng, E } = x;
  const c = pickOf(S, k, (card) => gainOf(S, p.hand, [card], false), mode, rng);
  dealCard(S, p, c, E);
  afterCards(S, p, E);
}
const dealerWorstPick = (S, k, rng) => pickOf(S, k, (c) => gainOf(S, S.dealer, [c], true), 'min', rng);

const FX = {
  fool: {
    u: {
      ok: ({ p }) => playing(p),
      run({ S, p, n, rng, E }) {
        for (const c of p.hand.cards.splice(0)) burn(S, c);
        const pairs = [];
        for (let i = 0; i < n; i++) pairs.push([draw(S, rng), draw(S, rng)]);
        let bi = 0;
        const sc = (pr) => gainOf(S, { cards: [], adj: 0 }, pr, false);
        for (let i = 1; i < pairs.length; i++) if (sc(pairs[i]) > sc(pairs[bi])) bi = i;
        const chosen = pairs.splice(bi, 1)[0];
        putBack(S, pairs.flat(), rng);
        p.hand.redrawn = true;
        p.hand.natural = false;
        p.hand.adj = 0;
        p.hand.hangedMin = 0;
        for (const c of chosen) dealCard(S, p, c, E);
        afterCards(S, p, E);
      },
    },
    r: {
      tgt: 'dealer',
      ok: ({ S }) => dealerReady(S),
      run({ S, n, rng, E }) {
        const old = S.dealer.cards.splice(0);
        for (const c of old) burn(S, c);
        const pairs = [];
        for (let i = 0; i < n; i++) pairs.push([draw(S, rng), draw(S, rng)]);
        let bi = 0;
        const sc = (pr) => gainOf(S, { cards: [], adj: 0 }, pr, true);
        for (let i = 1; i < pairs.length; i++) if (sc(pairs[i]) < sc(pairs[bi])) bi = i;
        const chosen = pairs.splice(bi, 1)[0];
        putBack(S, pairs.flat(), rng);
        S.dealer.cards.push(...chosen);
        E('effect', 'La banca descarta sus cartas y recibe una mano nueva.');
      },
    },
  },
  magician: {
    u: { ok: ({ p }) => playing(p), run: (x) => addBest(x, x.n, 'max') },
    r: {
      tgt: 'dealer',
      ok: ({ S }) => dealerReady(S),
      run({ S, n, rng, E }) {
        const c = dealerWorstPick(S, n, rng);
        S.dealer.cards.push(c);
        E('deal', 'La banca recibe una carta extra.', { to: 'dealer', card: c });
      },
    },
  },
  high_priestess: {
    u: {
      ok: ({ p }) => playing(p),
      run({ S, p, n }) {
        p.fx.peek = { hole: true, next: S.deck.slice(-n).reverse(), gen: S.deckGen, len: S.deck.length };
      },
    },
    r: {
      tgt: 'dealer',
      ok: ({ S }) => dealerReady(S) && !S.mods.holeRevealed,
      run({ S, E }) {
        S.mods.holeRevealed = true;
        E('effect', 'La banca muestra su carta tapada a toda la mesa.');
      },
    },
  },
  empress: {
    u: { ok: ({ p }) => playing(p), run: ({ p, n }) => { p.fx.winBonus += n; } },
    r: { tgt: 'rival', ok: ({ q }) => targetable(q), run: ({ q, n }) => { q.fx.winPenalty += n; } },
  },
  emperor: {
    u: { ok: ({ p }) => playing(p), run: ({ p, n }) => { p.fx.tiePct = Math.max(p.fx.tiePct, n); } },
    r: {
      tgt: 'dealer',
      ok: ({ S, n }) => dealerReady(S) && S.mods.hitBelow > n,
      run: ({ S, n }) => { S.mods.hitBelow = Math.min(S.mods.hitBelow, n); },
    },
  },
  hierophant: {
    u: { ok: ({ p }) => playing(p), run: ({ p, n }) => { p.fx.mercy += n; } },
    r: {
      tgt: 'rival',
      ok: ({ q }) => targetable(q),
      run: ({ q, n }) => { q.fx.noDouble = true; q.fx.bustExtra += n; },
    },
  },
  lovers: {
    u: {
      tgt: 'rival',
      ok: ({ q }) => targetable(q),
      run({ p, q, n }) { p.fx.pacts.push({ with: q.id, pct: n }); },
    },
    r: {
      tgt: 'rival',
      ok: ({ p, q }) => playing(p) && editable(q),
      run({ S, p, q, n, E }) {
        const k = Math.min(n, p.hand.cards.length, q.hand.cards.length);
        const mine = p.hand.cards.splice(-k, k);
        const theirs = q.hand.cards.splice(-k, k);
        p.hand.cards.push(...theirs);
        q.hand.cards.push(...mine);
        p.hand.natural = false;
        q.hand.natural = false;
        afterCards(S, p, E);
        afterCards(S, q, E);
      },
    },
  },
  chariot: {
    u: {
      ok: ({ p }) => playing(p),
      run({ S, p, n, rng, E }) {
        for (let i = 0; i < n; i++) {
          if (!S.deck.length) refill(S, rng);
          const top = S.deck[S.deck.length - 1];
          const t = info(S, { ...p.hand, cards: p.hand.cards.concat([top]) }).total;
          if (t > S.mods.limit) break;
          dealCard(S, p, draw(S, rng), E);
          if (t >= 19) break;
        }
        afterCards(S, p, E);
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ S, q }) => editable(q) && handTotal(S, q) >= 12,
      run({ S, q, n, rng, E }) {
        for (let i = 0; i < n && q.hand.status !== 'bust'; i++) {
          dealCard(S, q, draw(S, rng), E);
          afterCards(S, q, E);
        }
      },
    },
  },
  strength: {
    u: {
      ok: ({ p, n }) => playing(p) && Math.min(p.chips, Math.floor((p.bet * n) / 100)) >= 1,
      run({ S, p, n, E }) {
        const extra = Math.min(p.chips, Math.floor((p.bet * n) / 100));
        p.chips -= extra;
        S.bank += extra;
        p.bet += extra;
        E('bet', `${nm(p)} sube su apuesta a ${p.bet}.`, { playerId: p.id, amount: p.bet });
      },
    },
    r: {
      tgt: 'dealer',
      ok: ({ S }) => dealerReady(S),
      run({ S, n, rng, E }) {
        const up = S.dealer.cards[0];
        burn(S, S.dealer.cards[1]);
        S.dealer.cards[1] = pickOf(S, n, (c) => gainOf(S, { cards: [up], adj: 0 }, [c], true), 'min', rng);
        E('effect', 'La banca cambia su carta tapada.');
      },
    },
  },
  hermit: {
    u: { ok: ({ p }) => playing(p), run: ({ p, n }) => { p.fx.lantern += n; } },
    r: {
      tgt: 'rival',
      ok: ({ q }) => !q.out && q.bet > 0 && (q.hand.status === 'playing' || q.hand.status === 'waiting'),
      run: ({ q, n }) => { q.fx.hitsLeft = q.fx.hitsLeft === null ? n : Math.min(q.fx.hitsLeft, n); },
    },
  },
  wheel: {
    u: {
      ok: ({ p }) => playing(p),
      run({ S, p, n, rng, E }) {
        const idx = p.hand.cards.map((c, i) => i).sort((a, b) => bjCardValue(p.hand.cards[a].r) - bjCardValue(p.hand.cards[b].r)).slice(0, Math.min(n, p.hand.cards.length));
        for (const i of idx) {
          burn(S, p.hand.cards[i]);
          p.hand.cards[i] = draw(S, rng);
          dealEvent(S, p, i, E);
        }
        p.hand.natural = false;
        afterCards(S, p, E);
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ q }) => editable(q),
      run({ S, q, n, rng, E }) {
        const old = q.hand.cards.pop();
        burn(S, old);
        const c = pickOf(S, n, (card) => gainOf(S, q.hand, [card], false), 'min', rng);
        dealCard(S, q, c, E);
        q.hand.natural = false;
        afterCards(S, q, E);
      },
    },
  },
  justice: {
    u: { ok: ({ p }) => playing(p), run: ({ p, n }) => { p.fx.balance = Math.max(p.fx.balance, n); } },
    r: { tgt: 'rival', ok: ({ q }) => targetable(q), run: ({ p, q, n }) => { q.fx.tributes.push({ to: p.id, pct: n }); } },
  },
  hanged_man: {
    u: {
      ok: ({ p }) => playing(p),
      run({ p, n }) { p.hand.hangedMin = n; p.hand.status = 'stand'; },
    },
    r: {
      tgt: 'rival',
      ok: ({ q }) => editable(q),
      run({ q, n }) {
        q.hand.adj -= n;
        if (q.hand.status === 'playing' || q.hand.status === 'waiting') q.hand.status = 'stand';
      },
    },
  },
  death: {
    u: { ok: ({ p }) => playing(p), run: ({ p, n }) => { p.fx.refund = Math.max(p.fx.refund, n); } },
    r: {
      tgt: 'dealer',
      ok: ({ S }) => dealerReady(S),
      run({ S, n, rng, E }) {
        const hole = S.dealer.cards[1];
        burn(S, S.dealer.cards[0]);
        S.dealer.cards[0] = pickOf(S, n, (c) => gainOf(S, { cards: [hole], adj: 0 }, [c], true), 'min', rng);
        E('effect', `La banca pierde su carta visible; ahora muestra ${cardStr(S.dealer.cards[0])}.`);
      },
    },
  },
  temperance: {
    u: {
      ok: ({ S, p }) => playing(p) && handTotal(S, p) < S.mods.limit,
      run({ S, p, n, E }) {
        p.hand.adj += Math.min(n, S.mods.limit - handTotal(S, p));
        p.hand.natural = false;
        afterCards(S, p, E);
      },
    },
    r: { tgt: 'dealer', ok: ({ S }) => dealerReady(S), run: ({ S, n }) => { S.mods.dealerPenalty += n; } },
  },
  devil: {
    u: {
      ok: ({ p }) => playing(p) && p.chips >= Math.max(1, Math.floor(p.bet * 0.25)),
      run({ S, p, n, E }) {
        const fee = Math.max(1, Math.floor(p.bet * 0.25));
        p.chips -= fee;
        S.bank += fee;
        p.fx.winBonus += n;
        E('bet', `${nm(p)} paga ${fee} al Diablo por adelantado.`, { playerId: p.id, amount: fee });
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ q }) => !q.out && q.bet > 0 && (q.hand.status === 'playing' || q.hand.status === 'waiting'),
      run: ({ q, n }) => { q.fx.mustReach = Math.max(q.fx.mustReach, n); },
    },
  },
  tower: {
    u: {
      ok: ({ p }) => playing(p),
      run({ S, p, n, rng, E }) {
        const k = Math.min(n, p.hand.cards.length);
        for (let i = 0; i < k; i++) {
          let bi = 0;
          p.hand.cards.forEach((c, j) => { if (bjCardValue(c.r) < bjCardValue(p.hand.cards[bi].r)) bi = j; });
          const c = p.hand.cards.splice(bi, 1)[0];
          burn(S, c);
          E('burn', `${nm(p)} pierde ${cardStr(c)} bajo el rayo.`, { playerId: p.id, card: c });
        }
        for (let i = 0; i < k; i++) dealCard(S, p, draw(S, rng), E);
        p.hand.natural = false;
        afterCards(S, p, E);
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ q }) => editable(q) && q.hand.cards.length >= 2,
      run({ S, q, n, E }) {
        const k = Math.min(n, q.hand.cards.length - 1);
        for (let i = 0; i < k; i++) {
          let bi = 0;
          q.hand.cards.forEach((c, j) => { if (bjCardValue(c.r) > bjCardValue(q.hand.cards[bi].r)) bi = j; });
          const c = q.hand.cards.splice(bi, 1)[0];
          burn(S, c);
          E('burn', `El rayo destruye ${cardStr(c)} de ${nm(q)}.`, { playerId: q.id, card: c });
        }
        q.hand.natural = false;
        if (q.hand.status === 'stand' && !q.hand.doubled) q.hand.status = 'stand';
        afterCards(S, q, E);
      },
    },
  },
  star: {
    u: {
      ok: ({ p }) => playing(p),
      run({ S, p, n, E }) {
        const back = Math.floor((p.bet * n) / 100);
        p.chips += back;
        S.bank -= back;
        p.fx.surrendered = true;
        p.hand.status = 'stand';
        E('action', `${nm(p)} abandona la mano y recupera ${back}.`, { playerId: p.id });
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ q }) => targetable(q),
      run({ S, q, n, E }) {
        const back = Math.floor((q.bet * n) / 100);
        q.chips += back;
        S.bank -= back;
        q.fx.surrendered = true;
        q.hand.status = 'stand';
        E('action', `${nm(q)} es obligado a retirarse y recupera ${back}.`, { playerId: q.id });
      },
    },
  },
  moon: {
    u: { ok: ({ p }) => playing(p), run: ({ S, p, n, rng, E }) => {
      const c = pickOf(S, n, (card) => -lowVal(card), 'max', rng);
      dealCard(S, p, c, E);
      afterCards(S, p, E);
    } },
    r: {
      tgt: 'dealer',
      ok: ({ S }) => dealerReady(S),
      run({ S, n }) { S.mods.dealerNoSoft = true; S.fx.dealerWorst = Math.max(S.fx.dealerWorst, n); },
    },
  },
  sun: {
    u: {
      ok: ({ p }) => playing(p),
      run({ S, p, n }) { S.mods.holeRevealed = true; p.fx.winBonus += n; },
    },
    r: {
      tgt: 'dealer',
      ok: ({ S, n }) => dealerReady(S) && S.mods.hitBelow < n,
      run: ({ S, n }) => { S.mods.hitBelow = Math.max(S.mods.hitBelow, n); },
    },
  },
  judgement: {
    u: {
      ok: ({ S, p }) => playing(p) && (p.hand.cards.length === 2 || S.mods.doubleAny) && p.chips >= p.bet && !p.fx.noDouble,
      run({ S, p, n, rng, E }) {
        p.chips -= p.bet;
        S.bank += p.bet;
        p.bet *= 2;
        p.hand.doubled = true;
        addBest({ S, p, n, rng, E }, n, 'max');
        afterCards(S, p, E, true);
      },
    },
    r: {
      tgt: 'rival',
      ok: ({ q }) => editable(q) && q.hand.cards.length === 2,
      run({ S, q, n, rng, E }) {
        const extra = Math.min(q.chips, q.bet);
        q.chips -= extra;
        S.bank += extra;
        q.bet += extra;
        q.hand.doubled = true;
        const c = pickOf(S, n, (card) => gainOf(S, q.hand, [card], false), 'min', rng);
        dealCard(S, q, c, E);
        afterCards(S, q, E, true);
      },
    },
  },
  world: {
    u: {
      ok: ({ p }) => playing(p),
      run({ p, n }) { p.hand.forced21 = true; p.hand.natural = false; p.hand.status = 'stand'; p.fx.winBonus += n; },
    },
    r: {
      tgt: 'dealer',
      ok: ({ S }) => dealerReady(S),
      run({ S, n }) { S.mods.dealerFrozen = true; S.mods.dealerPenalty += n; },
    },
  },
};

// ───────────────────────── invocación ─────────────────────────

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

function rivalsFor(S, p, fx, n, L) {
  return S.players.filter((q) => q.id !== p.id && fx.ok({ S, p, q, n, L }));
}

/** Información de un arcano para el jugador: qué orientaciones y objetivos son legales ahora. */
function arcanaState(S, p, slot) {
  const a = BY_ID[slot.id];
  const used = p.used.includes(slot.id);
  const base = { id: slot.id, level: slot.level, rest: p.rest[slot.id] || 0, usedThisHand: used, upright: false, reversed: false, targets: [], uprightTargets: [] };
  if (!a) return base;
  const can = S.phase === 'playing' && S.turn === p.id && p.hand.status === 'playing' && !used && !base.rest && p.used.length < S.mods.maxArcana;
  if (!can) return base;
  for (const [orient, key] of [['upright', 'u'], ['reversed', 'r']]) {
    const fx = FX[slot.id][key];
    const n = arcanaParam(slot.id, 'bj', orient, slot.level);
    const x = { S, p, n, L: slot.level };
    let targets = [];
    let ok;
    if (fx.tgt === 'rival') {
      targets = rivalsFor(S, p, fx, n, slot.level).map((q) => q.id);
      ok = targets.length > 0;
    } else if (fx.tgt === 'dealer') {
      ok = !!fx.ok(x);
      targets = ok ? ['dealer'] : [];
    } else ok = !!fx.ok(x);
    base[orient] = ok;
    if (orient === 'reversed') base.targets = targets;
    else base.uprightTargets = targets;
  }
  return base;
}

function invoke(S, p, action, rng, E) {
  if (S.phase !== 'playing' || S.turn !== p.id || p.hand.status !== 'playing') return 'Solo puedes invocar un arcano en tu turno.';
  const slot = p.arcana.find((a) => a.id === action.id);
  if (!slot) return 'Ese arcano no está en tu Tirada.';
  if (p.used.includes(slot.id)) return 'Ya has invocado ese arcano en esta mano.';
  if (p.rest[slot.id] > 0) return `Ese arcano descansa ${p.rest[slot.id]} ${p.rest[slot.id] === 1 ? 'mano' : 'manos'}.`;
  if (p.used.length >= S.mods.maxArcana) return S.mods.maxArcana > 1 ? `Solo puedes invocar ${S.mods.maxArcana} arcanos por mano.` : 'Solo puedes invocar un arcano por mano.';
  const orient = action.orientation === 'reversed' ? 'reversed' : action.orientation === 'upright' ? 'upright' : null;
  if (!orient) return 'Orientación no válida.';
  const fx = FX[slot.id][orient === 'upright' ? 'u' : 'r'];
  const n = arcanaParam(slot.id, 'bj', orient, slot.level);
  const L = slot.level;
  let q = null;
  let target;
  if (fx.tgt === 'rival') {
    const cands = rivalsFor(S, p, fx, n, L);
    if (!cands.length) return 'No hay ningún objetivo válido para ese arcano.';
    q = action.target ? cands.find((c) => c.id === action.target) : cands.slice().sort((a, b) => b.bet - a.bet)[0];
    if (!q) return 'Objetivo no válido.';
    target = q.id;
  } else if (fx.tgt === 'dealer') {
    if (action.target && action.target !== 'dealer') return 'Ese arcano solo puede apuntar a la banca.';
    if (!fx.ok({ S, p, n, L })) return 'Ese arcano no puede usarse ahora.';
    target = 'dealer';
  } else if (!fx.ok({ S, p, n, L })) return 'Ese arcano no puede usarse ahora.';
  p.used.push(slot.id);
  if (p.bot) S.botInvoked = (S.botInvoked | 0) + 1;
  p.rest[slot.id] = arcanaRest(slot.level);
  const a = BY_ID[slot.id];
  const tname = target === 'dealer' ? 'la banca' : q ? nm(q) : null;
  E('arcana', `${nm(p)} invoca ${a.name}${orient === 'reversed' ? ' invertido' : ''}${tname ? ' contra ' + tname : ''}.`, {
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
    config: { minBet: 10, maxBet: 100, ...config, reveal: normReveal('blackjack', config && config.reveal), omen: !!(config && config.omen) },
    seed: (Number(seed) >>> 0) || 1,
    ctr: 0,
    handNo: 0,
    phase: 'settle',
    players: players.map(makePlayer),
    deck: [],
    deckGen: 0,
    burned: [],
    dealer: { cards: [] },
    mods: defaultMods(),
    fx: { dealerWorst: 0 },
    omen: null,
    turn: null,
    deadline: null,
    log: [],
    bank: 0,
    lastEvents: [],
    lastRemoved: null,
  };
  return S;
}

export function addPlayer(state, p) {
  const S = clone(state);
  if (byId(S, p.id)) return S;
  const np = makePlayer(p);
  np.since = S.handNo;
  np.out = !(S.phase === 'betting' || S.phase === 'settle');
  S.players.push(np);
  return S;
}

export function removePlayer(state, id) {
  const S = clone(state);
  const idx = S.players.findIndex((p) => p.id === id);
  if (idx < 0) return S;
  const rng = rngOf(S);
  const { events, E } = emitter(S);
  const p = S.players[idx];
  S.lastRemoved = { id, chips: p.chips };
  const wasTurn = S.turn === id;
  S.players.splice(idx, 1);
  if (S.phase === 'betting') maybeDeal(S, rng, E);
  else if (S.phase === 'playing' && wasTurn) advance(S, rng, E, null, idx - 1);
  S.lastEvents = events;
  return S;
}

export function startHand(state, rng) {
  const S = clone(state);
  rng = rngOf(S, rng);
  const { events, E } = emitter(S);
  if (S.phase === 'betting' || S.phase === 'playing' || S.phase === 'dealer') return { state, events: [], error: 'La mano anterior no ha terminado.' };
  S.handNo++;
  S.botInvoked = 0;
  S.mods = defaultMods();
  const omenId = S.config.omen ? ARCANA[Math.floor(rng() * ARCANA.length)].id : null;
  S.omen = omenId ? { id: omenId } : null;
  if (omenId) OMEN_BJ[omenId](S.mods);
  S.burned = [];
  S.dealer = { cards: [] };
  S.fx = { dealerWorst: 0 };
  S.turn = null;
  buildDeck(S, rng);
  for (const p of S.players) {
    p.out = p.chips < S.config.minBet;
    p.fx = blankFx();
    p.hand = blankHand();
    tickRest(p, S.mods);
    p.bet = 0;
    p.result = null;
    p.lastAction = null;
    if (S.mods.mercyAll) p.fx.mercy = 1;
  }
  if (omenId) E('omen', `Presagio: ${BY_ID[omenId].name}. ${omenText(omenId, 'bj')}`, { id: omenId });
  if (S.players.every((p) => p.out)) {
    S.phase = 'settle';
    E('info', 'Nadie tiene fichas para apostar.');
  } else {
    S.phase = 'betting';
    E('info', `Mano ${S.handNo}: hagan sus apuestas.`);
  }
  S.lastEvents = events;
  return { state: S, events };
}

function maybeDeal(S, rng, E) {
  const act = S.players.filter((p) => !p.out);
  if (!act.length) { S.phase = 'settle'; return; }
  if (act.every((p) => p.bet > 0)) dealInitial(S, rng, E);
}

function dealInitial(S, rng, E) {
  S.phase = 'playing';
  const act = S.players.filter((p) => !p.out && p.bet > 0);
  for (const p of S.players) if (!act.includes(p)) p.out = true;
  for (let round = 0; round < 2; round++) {
    for (const p of act) dealCard(S, p, draw(S, rng), E);
    const c = draw(S, rng);
    S.dealer.cards.push(c);
    const hidden = round === 1 && !S.mods.dealerBoth;
    E('deal', hidden ? 'La banca recibe una carta tapada.' : `La banca recibe ${cardStr(c)}.`, { to: 'dealer', card: hidden ? null : c, hidden });
    if (round === 0 && S.mods.towerReroll) {
      const old = S.dealer.cards.pop();
      burn(S, old);
      const nc = draw(S, rng);
      S.dealer.cards.push(nc);
      E('burn', `La Torre destruye ${cardStr(old)}: la banca muestra ${cardStr(nc)}.`, { to: 'dealer', card: nc });
    }
  }
  for (const p of act) {
    const h = p.hand;
    h.pair = h.cards[0].r === h.cards[1].r;
    if (info(S, h).total === 21) {
      h.natural = true;
      h.status = 'blackjack';
      E('blackjack', `¡Blackjack de ${nm(p)}!`, { playerId: p.id });
    }
  }
  const dt = info(S, S.dealer, true).total;
  if (dt === 21) {
    E('blackjack', 'La banca tiene blackjack.', { to: 'dealer' });
    for (const p of act) if (p.hand.status === 'waiting') p.hand.status = 'stand';
    finishDealer(S, rng, E, false);
    return;
  }
  advance(S, rng, E, null, -1);
}

function nextWaiting(S, fromIdx) {
  for (let i = fromIdx + 1; i < S.players.length; i++) {
    const p = S.players[i];
    if (!p.out && p.hand.status === 'waiting' && p.bet > 0) return i;
  }
  return -1;
}

/** Pasa al siguiente jugador con turno (fromIdx = índice del último que jugó). */
function advance(S, rng, E, afterId, fromIdx) {
  if (afterId) fromIdx = S.players.findIndex((p) => p.id === afterId);
  S.turn = null;
  let i = nextWaiting(S, fromIdx);
  while (i >= 0) {
    const p = S.players[i];
    p.hand.status = 'playing';
    const t = handTotal(S, p);
    if (t >= S.mods.limit) {
      p.hand.status = t > S.mods.limit ? 'bust' : 'stand';
      i = nextWaiting(S, i);
      continue;
    }
    S.turn = p.id;
    E('turn', `Turno de ${nm(p)}.`, { playerId: p.id });
    return;
  }
  dealerPhase(S, rng, E);
}

function dealerShouldHit(S) {
  if (S.mods.dealerFrozen) return false;
  const r = info(S, S.dealer, true);
  if (r.total > S.mods.limit) return false;
  if (r.total < S.mods.hitBelow) return true;
  return S.mods.softHit17 && r.total === 17 && r.soft;
}

function dealerPhase(S, rng, E) {
  const live = S.players.some((p) => !p.out && p.bet > 0 && p.hand.status === 'stand' && !p.fx.surrendered);
  finishDealer(S, rng, E, live);
}

function finishDealer(S, rng, E, mayDraw) {
  S.phase = 'dealer';
  S.turn = null;
  E('deal', `La banca descubre ${cardStr(S.dealer.cards[1])}.`, { to: 'dealer', card: S.dealer.cards[1], reveal: true });
  let guard = 0;
  while (mayDraw && dealerShouldHit(S) && guard++ < 40) {
    let c;
    if (S.fx.dealerWorst > 0) {
      c = dealerWorstPick(S, S.fx.dealerWorst, rng);
      S.fx.dealerWorst = 0;
    } else c = draw(S, rng);
    S.dealer.cards.push(c);
    E('deal', `La banca roba ${cardStr(c)}.`, { to: 'dealer', card: c });
  }
  const t = info(S, S.dealer, true).total;
  E('info', t > S.mods.limit ? `La banca se pasa con ${t}.` : `La banca se planta con ${t}.`, { to: 'dealer', total: t });
  settle(S, E);
}

function settle(S, E) {
  const m = S.mods;
  const dTot = info(S, S.dealer, true).total;
  const dBust = dTot > m.limit;
  const dNat = S.dealer.cards.length === 2 && dTot === 21;
  const dFinal = dBust ? -1 : dNat ? 21 : dTot - m.dealerPenalty;
  const rows = [];
  for (const p of S.players) {
    if (p.out || p.bet <= 0) continue;
    const h = p.hand;
    const bet = p.bet;
    const row = { p, profit: 0 };
    rows.push(row);
    if (p.fx.surrendered) { row.outcome = 'surrender'; continue; }
    const t = info(S, h).total;
    const bust = t > m.limit;
    let outcome;
    if (h.natural) outcome = dNat ? 'push' : 'win';
    else if (dNat) outcome = 'lose';
    else if (bust) outcome = 'lose';
    else if (m.fiveCard && h.cards.length >= 5) outcome = 'win';
    else if (dBust) outcome = 'win';
    else if (t > dFinal) outcome = 'win';
    else if (t === dFinal) outcome = m.tieWins ? 'win' : 'push';
    else outcome = p.fx.balance >= dFinal - t ? 'push' : 'lose';
    if (outcome === 'win') {
      let base = h.natural ? Math.floor(bet * m.bjPay) : bet;
      base = Math.floor(base * m.winMult);
      let pct = p.fx.winBonus;
      if (m.bonus21 && !h.natural && h.cards.length >= 3 && t === 21) pct += 50;
      if (m.pairBonus && h.pair) pct += 50;
      if (m.doubleBonus && h.doubled) pct += 50;
      let profit = base + Math.floor((bet * pct) / 100);
      if (p.fx.winPenalty) profit = Math.floor((profit * (100 - Math.min(100, p.fx.winPenalty))) / 100);
      row.profit = profit;
      p.chips += bet + profit;
      S.bank -= bet + profit;
    } else if (outcome === 'push') {
      const bonus = !h.natural && t === dFinal && p.fx.tiePct ? Math.floor((bet * p.fx.tiePct) / 100) : 0;
      row.profit = bonus;
      p.chips += bet + bonus;
      S.bank -= bet + bonus;
    } else {
      let refund = Math.floor((bet * Math.min(100, m.lossRefund + p.fx.refund)) / 100);
      if (bust && m.bustHalf && t <= m.limit + 2) refund = Math.max(refund, Math.floor(bet / 2));
      p.chips += refund;
      S.bank -= refund;
      if (bust && p.fx.bustExtra) {
        const extra = Math.min(p.chips, Math.floor((bet * p.fx.bustExtra) / 100));
        p.chips -= extra;
        S.bank += extra;
      }
    }
    row.outcome = outcome;
  }
  // Tributos (Justicia invertida) y pactos (Enamorados).
  for (const row of rows) {
    if (row.profit > 0 && row.outcome === 'win') {
      for (const t of row.p.fx.tributes) {
        const owner = byId(S, t.to);
        const amt = Math.min(row.p.chips, Math.floor((row.profit * t.pct) / 100));
        if (owner && amt > 0) { row.p.chips -= amt; owner.chips += amt; }
      }
    }
  }
  for (const row of rows) {
    for (const pact of row.p.fx.pacts) {
      const other = rows.find((r) => r.p.id === pact.with);
      if (other && other.outcome === 'win' && other.profit > 0) {
        const amt = Math.floor((other.profit * pact.pct) / 100);
        row.p.chips += amt;
        S.bank -= amt;
      }
    }
  }
  for (const row of rows) {
    const p = row.p;
    const won = row.outcome === 'win' && row.profit > 0;
    p.lastBet = p.bet;
    const delta = p.chips - p.startChips;
    p.result = { delta };
    const type = row.outcome === 'win' ? 'win' : row.outcome === 'push' ? 'push' : row.outcome === 'surrender' ? 'push' : 'lose';
    const txt = row.outcome === 'win' ? `${nm(p)} gana ${delta}.` : row.outcome === 'push' ? `${nm(p)} empata con la banca.` : row.outcome === 'surrender' ? `${nm(p)} se retiró (${delta}).` : `${nm(p)} pierde ${-delta}.`;
    E(type, txt, { playerId: p.id, delta, outcome: row.outcome });
  }
  S.phase = 'settle';
  S.turn = null;
}

// ───────────────────────── acciones ─────────────────────────

function legalBase(S, p) {
  const h = p.hand;
  const mine = S.phase === 'playing' && S.turn === p.id && h.status === 'playing';
  const out = { bet: false, hit: false, stand: false, double: false, arcana: [] };
  if (S.phase === 'betting' && !p.out && p.bet === 0 && p.chips >= S.config.minBet) {
    out.bet = { min: S.config.minBet, max: Math.min(S.config.maxBet, p.chips) };
  }
  if (mine) {
    const hitsOk = p.fx.hitsLeft === null || p.fx.hitsLeft > 0;
    const t = handTotal(S, p);
    out.hit = hitsOk && !h.doubled;
    out.stand = !(p.fx.mustReach && t < p.fx.mustReach && hitsOk);
    out.double = hitsOk && !h.doubled && (h.cards.length === 2 || S.mods.doubleAny) && p.chips >= p.bet && !p.fx.noDouble;
  }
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

export function applyAction(state, playerId, action, rng) {
  const S = clone(state);
  rng = rngOf(S, rng);
  const { events, E } = emitter(S);
  const fail = (error) => ({ state, events: [], error });
  const p = byId(S, playerId);
  if (!p) return fail('No estás en esta mesa.');
  if (!action || typeof action.type !== 'string') return fail('Acción no válida.');

  if (action.type === 'bet') {
    if (S.phase !== 'betting') return fail('No es el momento de apostar.');
    if (p.out) return fail('No puedes apostar esta mano.');
    if (p.bet > 0) return fail('Ya has apostado.');
    const amount = Math.floor(Number(action.amount));
    if (!Number.isFinite(amount) || amount < S.config.minBet) return fail(`La apuesta mínima es ${S.config.minBet}.`);
    if (amount > S.config.maxBet) return fail(`La apuesta máxima es ${S.config.maxBet}.`);
    if (amount > p.chips) return fail('No tienes fichas suficientes.');
    p.startChips = p.chips;
    p.chips -= amount;
    S.bank += amount;
    p.bet = amount;
    p.lastAction = `Apuesta ${amount}`;
    E('bet', `${nm(p)} apuesta ${amount}.`, { playerId: p.id, amount });
    maybeDeal(S, rng, E);
    S.lastEvents = events;
    return { state: S, events };
  }

  if (S.phase !== 'playing' || S.turn !== p.id || p.hand.status !== 'playing') return fail('No es tu turno.');
  const lg = legalBase(S, p);

  if (action.type === 'hit') {
    if (!lg.hit) return fail('No puedes pedir carta.');
    let c = draw(S, rng);
    if (p.fx.lantern > 0) {
      p.fx.lantern--;
      if (info(S, { ...p.hand, cards: p.hand.cards.concat([c]) }).total > S.mods.limit) {
        burn(S, c);
        E('arcana', `La linterna de ${nm(p)} descarta ${cardStr(c)}.`, { playerId: p.id, card: c });
        c = draw(S, rng);
      }
    }
    if (p.fx.hitsLeft !== null) p.fx.hitsLeft--;
    p.lastAction = 'Pide';
    E('action', `${nm(p)} pide carta.`, { playerId: p.id });
    dealCard(S, p, c, E);
    p.hand.natural = false;
    afterCards(S, p, E);
  } else if (action.type === 'stand') {
    if (!lg.stand) return fail('Debes seguir pidiendo carta.');
    p.hand.status = 'stand';
    p.lastAction = 'Se planta';
    E('action', revealOf(S) === 'all' ? `${nm(p)} se planta con ${handTotal(S, p)}.` : `${nm(p)} se planta.`, { playerId: p.id });
  } else if (action.type === 'double') {
    if (!lg.double) return fail('No puedes doblar.');
    p.chips -= p.bet;
    S.bank += p.bet;
    p.bet *= 2;
    p.hand.doubled = true;
    p.lastAction = 'Dobla';
    E('action', `${nm(p)} dobla su apuesta a ${p.bet}.`, { playerId: p.id });
    if (p.fx.hitsLeft !== null) p.fx.hitsLeft--;
    dealCard(S, p, draw(S, rng), E);
    afterCards(S, p, E, true);
  } else if (action.type === 'arcana') {
    const err = invoke(S, p, action, rng, E);
    if (err) return fail(err);
    afterCards(S, p, E);
    // Un arcano puede terminar tu turno (te plantas, abandonas, te pasas...).
    if (p.hand.status !== 'playing') advance(S, rng, E, p.id, -1);
    // ...o dejar a algún rival sin nada que hacer (ya gestionado por advance al llegar su turno).
    S.lastEvents = events;
    return { state: S, events };
  } else return fail('Acción desconocida.');

  if (p.hand.status !== 'playing') advance(S, rng, E, p.id, -1);
  S.lastEvents = events;
  return { state: S, events };
}

export function pending(state) {
  const S = state;
  if (S.phase === 'betting') {
    const waiting = S.players.filter((p) => !p.out && p.bet === 0).map((p) => p.id);
    return { playerId: waiting[0] || null, phase: S.phase, handOver: false, waiting };
  }
  if (S.phase === 'playing') return { playerId: S.turn, phase: S.phase, handOver: false, waiting: S.turn ? [S.turn] : [] };
  return { playerId: null, phase: S.phase, handOver: S.phase === 'settle' || S.phase === 'dealer', waiting: [] };
}

export function timeoutAction(state, playerId) {
  const S = state;
  const p = byId(S, playerId);
  if (!p) return { type: 'stand' };
  if (S.phase === 'betting') {
    const want = p.lastBet || S.config.minBet;
    const amount = Math.max(S.config.minBet, Math.min(want, S.config.maxBet, p.chips));
    return { type: 'bet', amount };
  }
  const lg = legalBase(S, p);
  if (lg.stand) return { type: 'stand' };
  if (lg.hit) return { type: 'hit' };
  return { type: 'stand' };
}

// ───────────────────────── bots ─────────────────────────

function botRng(S, p) {
  return mulberry32(((S.seed >>> 0) ^ Math.imul(S.handNo + 7, 2654435761) ^ Math.imul(p.hand.cards.length + p.used.length * 31 + (S.deck.length || 0), 40503)) >>> 0);
}

function botWants(S, p, id, orient, t, soft, up) {
  const bad = t <= 16 && !soft;
  if (orient === 'upright') {
    switch (id) {
      case 'fool': return t <= 14 && !soft;
      case 'magician': case 'chariot': case 'moon': return t >= 9 && t <= 16;
      case 'hierophant': return t >= 12 && t <= 16;
      case 'strength': return t >= 9 && t <= 11;
      case 'hermit': return t >= 12 && t <= 16;
      case 'wheel': case 'tower': return bad && t <= 14;
      case 'justice': return t >= 17 && t <= 20;
      case 'hanged_man': return t >= 18;
      case 'temperance': return t >= 14 && t <= 19;
      case 'devil': return t >= 17 && t <= 20;
      case 'star': return t <= 13 && up >= 9;
      case 'sun': return t >= 17 && t <= 20;
      case 'judgement': return t >= 9 && t <= 11;
      case 'world': return t >= 15;
      default: return true; // empress, emperor, priestess, lovers, death
    }
  }
  return true;
}

export function botAction(state, playerId, rng) {
  const S = state;
  const p = byId(S, playerId);
  if (!p) return null;
  const r = typeof rng === 'function' ? rng : botRng(S, p);
  const pers = personality(p.id);
  if (S.phase === 'betting') {
    if (p.out || p.bet > 0) return null;
    const mult = 1 + Math.floor(r() * (1 + pers.aggro * 4));
    const amount = Math.max(S.config.minBet, Math.min(S.config.maxBet, p.chips, Math.floor((S.config.minBet * mult) / 1)));
    if (p.chips < S.config.minBet) return null;
    return { type: 'bet', amount };
  }
  if (S.phase !== 'playing' || S.turn !== p.id || p.hand.status !== 'playing') return null;
  const lg = legal(S, p.id);
  const cur = info(S, p.hand);
  const upC = S.dealer.cards[0];
  const up = upC ? (upC.r === 'A' ? 11 : bjCardValue(upC.r, S.mods.faceVal)) : 10;

  // Arcanos: como mucho un bot por mano en la mesa, ~20 % por bot y solo si el efecto sirve ahora.
  if (botMayInvoke(S, p)) {
    const avail = lg.arcana.filter((a) => a.upright || a.reversed);
    const ups = avail.filter((a) => a.upright && botWants(S, p, a.id, 'upright', cur.total, cur.soft, up));
    if (ups.length) {
      const a = ups[Math.floor(r() * ups.length)];
      const act = { type: 'arcana', id: a.id, orientation: 'upright' };
      if (a.uprightTargets.length) act.target = a.uprightTargets[Math.floor(r() * a.uprightTargets.length)];
      return act;
    }
    // Invertido (contra rival/banca): solo con mano hecha y objetivo válido.
    const revs = cur.total >= 17 ? avail.filter((a) => a.reversed && a.targets.length) : [];
    if (revs.length && r() < 0.5) {
      const a = revs[Math.floor(r() * revs.length)];
      return { type: 'arcana', id: a.id, orientation: 'reversed', target: a.targets[Math.floor(r() * a.targets.length)] };
    }
  }

  let want = basicBlackjack(cur.total, cur.soft, up, lg.double);
  if (S.mods.limit > 21 && cur.total >= 17 && cur.total <= 18 && want === 'stand') want = 'stand';
  if (want === 'double' && !lg.double) want = lg.hit ? 'hit' : 'stand';
  if (want === 'hit' && !lg.hit) want = 'stand';
  if (want === 'stand' && !lg.stand) want = lg.hit ? 'hit' : 'stand';
  // Un poco de irregularidad humana.
  if (want === 'stand' && cur.total >= 15 && cur.total <= 16 && pers.loose > 0.85 && r() < 0.15 && lg.hit) want = 'hit';
  if (want === 'double' && r() < 0.15) want = lg.hit ? 'hit' : 'stand';
  return { type: want };
}

// ───────────────────────── vista ─────────────────────────

export function view(state, playerId) {
  const S = state;
  const me = byId(S, playerId);
  const m = S.mods;
  const holeShown = S.phase === 'dealer' || S.phase === 'settle' || m.dealerBoth || m.holeRevealed;
  const dealerCards = S.dealer.cards.map((c, i) => (i === 1 && !holeShown ? null : c));
  const dHidden = dealerCards.some((c) => c === null);
  const dealer = {
    cards: dealerCards,
    total: dealerCards.length && !dHidden ? info(S, S.dealer, true).total : null,
  };
  if (dealer.total !== null) dealer.soft = info(S, S.dealer, true).soft;
  const rule = revealOf(S);
  const players = S.players.map((p) => {
    // Cartas de rivales según config.reveal; las propias y, al liquidar la mano, todas se ven.
    const seeAll = p.id === playerId || S.phase === 'settle' || rule === 'all';
    const open = (i) => seeAll || (rule === 'one' && i === 0);
    const shown = p.hand.cards.map((c, i) => (open(i) ? c : null));
    const hiddenSome = shown.some((c) => c === null);
    const infoH = p.hand.cards.length && !hiddenSome ? info(S, p.hand) : { total: hiddenSome ? null : 0, soft: false };
    const marks = [];
    if (p.fx.noDouble) marks.push('noDouble');
    if (p.fx.mustReach) marks.push('mustReach');
    if (p.fx.hitsLeft !== null) marks.push('hitLimit');
    if (p.fx.surrendered) marks.push('surrendered');
    return {
      id: p.id,
      name: p.name,
      avatarUrl: p.avatarUrl,
      chips: p.chips,
      bet: p.bet,
      arcanaUsed: p.used.slice(),
      lastAction: p.lastAction,
      bot: p.bot,
      out: p.out,
      marks,
      hand: {
        cards: shown,
        total: infoH.total,
        soft: infoH.soft,
        status: p.hand.status,
        doubled: p.hand.doubled,
      },
      result: p.result,
    };
  });
  let youView = null;
  if (me) {
    let peek = null;
    if (me.fx.peek) {
      const pk = me.fx.peek;
      const consumed = pk.gen === S.deckGen ? Math.max(0, pk.len - S.deck.length) : pk.next.length;
      peek = { dealerHole: S.dealer.cards[1] || null, next: pk.next.slice(consumed) };
      if (S.phase === 'settle' || S.phase === 'betting') peek = null;
    }
    youView = {
      id: me.id,
      arcana: me.arcana.map((a) => ({ id: a.id, level: a.level, usedThisHand: me.used.includes(a.id), rest: me.rest[a.id] || 0 })),
      legal: legal(S, me.id),
      peek,
    };
  }
  const next = m.showNext && S.phase === 'playing' && S.deck.length ? S.deck[S.deck.length - 1] : null;
  return {
    mode: 'blackjack',
    phase: S.phase,
    handNo: S.handNo,
    omen: S.config.omen && S.omen ? { id: S.omen.id, text: omenText(S.omen.id, 'bj') } : null,
    turn: S.turn,
    deadline: S.deadline,
    log: S.log.slice(-30),
    players,
    dealer,
    you: youView,
    config: { minBet: S.config.minBet, maxBet: S.config.maxBet, reveal: rule, omen: !!S.config.omen },
    rules: { dealerHitBelow: m.hitBelow, limit: m.limit, bjPay: m.bjPay, faceVal: m.faceVal, dealerPenalty: m.dealerPenalty },
    nextCard: next,
    house: S.bank,
  };
}
