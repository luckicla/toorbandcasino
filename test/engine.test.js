// Pruebas de los motores de juego (shared/engine) y de los arcanos.
import test from 'node:test';
import assert from 'node:assert/strict';

import { plainText } from '../shared/arcana-markup.js';
import { ARCANA, BY_ID, RARITY, arcanaText, omenText, arcanaParam, arcanaRest } from '../shared/arcana.js';
import { evaluate, bestCards, compareHands, newDeck, bjTotal, preflopScore, cardKey } from '../shared/engine/cards.js';
import { mulberry32, shuffle } from '../shared/engine/rng.js';
import * as BJ from '../shared/engine/blackjack.js';
import * as HE from '../shared/engine/holdem.js';

const C = (s) => s.split(' ').map((x) => ({ r: x.slice(0, -1), s: x.slice(-1) }));
const ENG = { blackjack: BJ, holdem: HE };
const IDS = ['fool', 'magician', 'high_priestess', 'empress', 'emperor', 'hierophant', 'lovers', 'chariot', 'strength', 'hermit', 'wheel', 'justice', 'hanged_man', 'death', 'temperance', 'devil', 'tower', 'star', 'moon', 'sun', 'judgement', 'world'];

function finiteDeep(o, path = 'state') {
  if (typeof o === 'number') assert.ok(Number.isFinite(o), `número no finito en ${path}`);
  else if (Array.isArray(o)) o.forEach((v, i) => finiteDeep(v, `${path}[${i}]`));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) finiteDeep(v, `${path}.${k}`);
  else assert.notEqual(typeof o, 'function', `función en ${path}`);
}

// ───────────────────────── arcanos (datos) ─────────────────────────

test('arcana: 22 arcanos, ids del contrato, rarezas equilibradas y textos completos', () => {
  assert.equal(ARCANA.length, 22);
  assert.deepEqual(ARCANA.map((a) => a.id), IDS);
  assert.deepEqual(ARCANA.map((a) => a.num), [...Array(22).keys()]);
  const count = {};
  for (const a of ARCANA) count[a.rarity] = (count[a.rarity] || 0) + 1;
  assert.deepEqual(count, { comun: 8, raro: 7, epico: 5, mitico: 2 });
  assert.equal(BY_ID.world.rarity, 'mitico');
  assert.equal(BY_ID.fool.rarity, 'mitico');
  for (const r of Object.keys(RARITY)) assert.ok(RARITY[r].label && RARITY[r].color);
  for (const a of ARCANA) {
    assert.equal(a.cost, undefined, `${a.id}: sin costes`);
    assert.ok(a.name && a.flavor && a.omen.text && a.roman !== undefined);
    for (const mode of ['bj', 'holdem']) {
      for (const o of ['upright', 'reversed']) {
        assert.ok(a[o][mode].length > 10, `${a.id} ${mode} ${o}`);
        const seen = new Set();
        for (const L of [1, 2, 3]) {
          const t = arcanaText(a.id, mode, o, L);
          assert.ok(!/[{}]/.test(t.replace(/\{(rival|banca|tú|tu|mesa)\}/g, '')), `plantilla sin resolver: ${t}`);
          assert.ok(!/\n/.test(t) && plainText(t).length <= 110, `una sola línea corta: ${t}`);
          seen.add(t);
          assert.ok(Number.isFinite(arcanaParam(a.id, mode, o, L)));
        }
      }
      assert.ok(omenText(a.id, mode).length > 10);
    }
  }
  assert.deepEqual([1, 2, 3].map(arcanaRest), [3, 2, 1]);
});

// ───────────────────────── cartas ─────────────────────────

test('cards: baraja de 52 y totales de blackjack', () => {
  const d = newDeck();
  assert.equal(d.length, 52);
  assert.equal(new Set(d.map(cardKey)).size, 52);
  assert.deepEqual(bjTotal(C('AS KH')), { total: 21, soft: true, hard: 11 });
  assert.equal(bjTotal(C('AS AH 9D')).total, 21);
  assert.equal(bjTotal(C('AS AH 9D 5C')).total, 16);
  assert.equal(bjTotal(C('KS QH 5D')).total, 25);
  assert.equal(bjTotal(C('AS 6H')).soft, true);
  assert.equal(bjTotal(C('AS 6H 9C')).soft, false);
});

test('cards: rng determinista y shuffle conserva elementos', () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  for (let i = 0; i < 20; i++) assert.equal(a(), b());
  const arr = [...Array(30).keys()];
  const s = shuffle(arr, mulberry32(1));
  assert.deepEqual([...s].sort((x, y) => x - y), arr);
  assert.notDeepEqual(s, arr);
});

test('evaluador: cada categoría con su nombre en español', () => {
  const cases = [
    ['AS KS QS JS 10S 2D 3C', 'Escalera real', 8],
    ['9H 8H 7H 6H 5H KD KC', 'Escalera de color', 8],
    ['AS AH AD AC KS 2D 3C', 'Póker', 7],
    ['KS KH KD 2C 2S 9D 4C', 'Full', 6],
    ['2S 5S 9S JS KS 3D 4C', 'Color', 5],
    ['AS 2D 3C 4H 5S KD 9C', 'Escalera', 4],
    ['KS KH KD 2C 7S 9D 4C', 'Trío', 3],
    ['KS KH 2D 2C 7S 9D 4C', 'Doble pareja', 2],
    ['KS KH 2D 5C 7S 9D 4C', 'Pareja', 1],
    ['AS 3D 9C JH 5S KD 7C', 'Carta alta', 0],
  ];
  for (const [h, name, cat] of cases) {
    const e = evaluate(C(h));
    assert.equal(e.name, name, h);
    assert.equal(e.cat, cat, h);
  }
});

test('evaluador: casos difíciles (rueda, doble trío, tres pares, color con escalera aparte)', () => {
  // Escalera baja A-5 pierde contra 6-high
  assert.ok(compareHands(evaluate(C('AS 2D 3C 4H 5S 9C KD')), evaluate(C('2S 3D 4C 5H 6S 9C KD'))) < 0);
  // Dos tríos: full con el trío mayor y el menor como pareja
  const f = evaluate(C('KS KH KD 9C 9S 9D 2C'));
  assert.equal(f.name, 'Full');
  assert.deepEqual(f.ranks.slice(0, 2), [13, 9]);
  // Tres pares: se eligen los dos mayores y el kicker es el mejor restante
  const tp = evaluate(C('AS AH KD KC 3S 3D QC'));
  assert.equal(tp.name, 'Doble pareja');
  assert.deepEqual(tp.ranks.slice(0, 3), [14, 13, 12]);
  // Color con 6 cartas del palo: gana el color de mayor valor
  const fl = evaluate(C('AS KS 9S 7S 3S 2S 2D'));
  assert.equal(fl.name, 'Color');
  assert.deepEqual(fl.ranks, [14, 13, 9, 7, 3]);
  // Color y escalera que no es de color
  assert.equal(evaluate(C('2S 3S 4S 5S 9S 6D 7H')).name, 'Color');
  // Póker con kicker
  const q1 = evaluate(C('7S 7H 7D 7C AS 2D 3C'));
  const q2 = evaluate(C('7S 7H 7D 7C KS 2D 3C'));
  assert.ok(compareHands(q1, q2) > 0);
  // Empate exacto en el tablero
  const board = C('AS KS QS JS 10S');
  assert.equal(compareHands(evaluate(C('2D 3D').concat(board)), evaluate(C('4C 5C').concat(board))), 0);
  // Orden de categorías
  const order = ['AS 3D 9C JH 5S KD 7C', 'KS KH 2D 5C 7S 9D 4C', 'KS KH 2D 2C 7S 9D 4C', 'KS KH KD 2C 7S 9D 4C', 'AS 2D 3C 4H 5S KD 9C', '2S 5S 9S JS KS 3D 4C', 'KS KH KD 2C 2S 9D 4C', 'AS AH AD AC KS 2D 3C', '9H 8H 7H 6H 5H KD KC'].map((h) => evaluate(C(h)).score);
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1]);
  assert.ok(preflopScore({ r: 'A', s: 'S' }, { r: 'A', s: 'H' }) > preflopScore({ r: '7', s: 'S' }, { r: '2', s: 'H' }));
});

// ───────────────────────── botes laterales ─────────────────────────

test('holdem: botes laterales correctos (buildPots)', () => {
  const pl = (id, total, folded = false) => ({ id, total, folded });
  let pots = HE.buildPots([pl('a', 100), pl('b', 300), pl('c', 500)]);
  assert.deepEqual(pots, [
    { amount: 300, eligible: ['a', 'b', 'c'] },
    { amount: 400, eligible: ['b', 'c'] },
    { amount: 200, eligible: ['c'] },
  ]);
  // Un jugador que se retiró deja su dinero en los botes pero no opta a ellos
  pots = HE.buildPots([pl('a', 100), pl('b', 300), pl('c', 300), pl('d', 80, true)]);
  assert.equal(pots.reduce((x, p) => x + p.amount, 0), 780);
  assert.deepEqual(pots[0].eligible, ['a', 'b', 'c']);
  assert.deepEqual(pots[1].eligible, ['b', 'c']);
  assert.equal(pots[0].amount, 100 * 3 + 80);
  // Aportación de retirado superior al resto: no se pierde
  pots = HE.buildPots([pl('a', 50), pl('b', 50), pl('c', 70, true)]);
  assert.equal(pots.reduce((x, p) => x + p.amount, 0), 170);
});

function setupHoldemAllIn(hands, board, stacks) {
  let s = HE.createGame({ players: stacks.map((c, i) => ({ id: 'p' + i, name: 'P' + i, chips: c, arcana: [] })), config: { smallBlind: 5, bigBlind: 10 }, seed: 3 });
  s = HE.startHand(s, mulberry32(1)).state;
  // Fijamos cartas y quitamos presagios para que el resultado sea determinista.
  s.mods = Object.fromEntries(Object.entries(s.mods).map(([k, v]) => [k, typeof v === 'number' ? 0 : false]));
  s.mods.blindMult = 1;
  s.players.forEach((p, i) => { p.cards = C(hands[i]); });
  s.runout = C(board);
  s.deck = s.deck.filter((c) => !hands.join(' ').split(' ').includes(cardKey(c)) && !board.split(' ').includes(cardKey(c)));
  return s;
}

test('holdem: all-in con tres pilas desiguales reparte bote principal, lateral y devolución', () => {
  // p0 (100) tiene la mejor mano, p1 (300) la segunda, p2 (500) la peor.
  let s = setupHoldemAllIn(['AS AH', 'KS KH', 'QS QH'], '2C 7D 9H 4S JC', [100, 300, 500]);
  const total0 = 900;
  let guard = 0;
  while (!HE.pending(s).handOver && guard++ < 20) {
    const pid = HE.pending(s).playerId;
    const r = HE.applyAction(s, pid, { type: 'allin' }, mulberry32(2));
    assert.ok(!r.error, r.error);
    s = r.state;
  }
  assert.equal(s.phase, 'showdown');
  const ch = Object.fromEntries(s.players.map((p) => [p.id, p.chips]));
  assert.equal(ch.p0, 300); // bote principal 3 x 100
  assert.equal(ch.p1, 400); // lateral 2 x 200
  assert.equal(ch.p2, 200); // devolución de lo no igualado
  assert.equal(ch.p0 + ch.p1 + ch.p2, total0);
  assert.equal(s.winners.find((w) => w.id === 'p0').handName, 'Pareja');
});

test('holdem: empate divide el bote y la ficha impar va al primero tras el botón', () => {
  let s = setupHoldemAllIn(['AS KH', 'AD KC', '2S 3H'], '9C 9D 5H 6S 8C', [101, 101, 101]);
  // p2 se retira al llegar su turno; p0 y p1 empatan con A-K y el bote es impar.
  let guard = 0;
  while (!HE.pending(s).handOver && guard++ < 20) {
    const pid = HE.pending(s).playerId;
    const lg = HE.legal(s, pid);
    const a = pid === 'p2' ? { type: 'fold' } : lg.allin ? { type: 'allin' } : { type: 'call' };
    const r = HE.applyAction(s, pid, a, mulberry32(2));
    assert.ok(!r.error, r.error);
    s = r.state;
  }
  assert.equal(s.players.reduce((x, p) => x + p.chips, 0), 303);
  const w = s.winners;
  assert.equal(w.length, 2);
  assert.ok(Math.abs(w[0].amount - w[1].amount) <= 1);
});

test('holdem: legal() respeta mínimos de subida, check/call y ciegas', () => {
  let s = HE.createGame({ players: ['a', 'b', 'c'].map((id) => ({ id, name: id, chips: 1000, arcana: [] })), config: { smallBlind: 5, bigBlind: 10 }, seed: 9 });
  s = HE.startHand(s, mulberry32(4)).state;
  s.mods.blindMult = 1; // (el presagio puede doblar ciegas; el motor ya las ha puesto)
  const pid = HE.pending(s).playerId;
  const lg = HE.legal(s, pid);
  assert.equal(lg.check, false);
  assert.ok(lg.call > 0);
  assert.ok(lg.raise && lg.raise.min >= s.currentBet + s.minRaise);
  assert.ok(lg.fold);
  const bad = HE.applyAction(s, pid, { type: 'raise', amount: lg.raise.min - 1 }, mulberry32(1));
  assert.ok(bad.error);
  const bad2 = HE.applyAction(s, pid, { type: 'check' }, mulberry32(1));
  assert.ok(bad2.error);
  const other = s.players.find((p) => p.id !== pid).id;
  assert.ok(HE.applyAction(s, other, { type: 'fold' }, mulberry32(1)).error, 'fuera de turno');
  const ok = HE.applyAction(s, pid, { type: 'raise', amount: lg.raise.min }, mulberry32(1));
  assert.ok(!ok.error);
  assert.equal(ok.state.currentBet, lg.raise.min);
  // La vista del jugador en turno trae su legal; la de otro no.
  const v1 = HE.view(ok.state, pid);
  assert.equal(v1.you.legal.fold, false);
});

test('holdem: view oculta cartas ajenas hasta el showdown', () => {
  let s = HE.createGame({ players: ['a', 'b', 'c'].map((id) => ({ id, name: id, chips: 1000, arcana: [] })), config: { smallBlind: 5, bigBlind: 10 }, seed: 11 });
  s = HE.startHand(s, mulberry32(4)).state;
  s.fx.exposed = {};
  s.fx.seen = {};
  const v = HE.view(s, 'a');
  assert.equal(v.you.cards.length, 2);
  for (const p of v.players) {
    if (p.id === 'a') assert.deepEqual(p.cards, s.players[0].cards);
    else assert.deepEqual(p.cards, [null, null]);
  }
  const s0 = JSON.stringify(v);
  for (const p of s.players.slice(1)) for (const c of p.cards) assert.ok(!s0.includes(JSON.stringify(c)) || JSON.stringify(v.board).includes(JSON.stringify(c)) || false, 'carta ajena filtrada en la vista');
  // Llegar al showdown revela
  let guard = 0;
  while (!HE.pending(s).handOver && guard++ < 100) {
    const pid = HE.pending(s).playerId;
    const lg = HE.legal(s, pid);
    s = HE.applyAction(s, pid, lg.check ? { type: 'check' } : { type: 'call' }, mulberry32(7)).state;
  }
  assert.equal(s.phase, 'showdown');
  const v2 = HE.view(s, 'a');
  assert.ok(v2.players.every((p) => p.cards.every((c) => c)));
  assert.ok(v2.winners.length >= 1);
});

// ───────────────────────── blackjack: reglas básicas ─────────────────────────

function plainBj(players = 1, deckTail) {
  let s = BJ.createGame({ players: Array.from({ length: players }, (_, i) => ({ id: 'p' + i, name: 'P' + i, chips: 1000, arcana: [] })), config: { minBet: 10, maxBet: 100 }, seed: 5 });
  s = BJ.startHand(s, mulberry32(3)).state;
  s.mods = { faceVal: 10, limit: 21, bjPay: 1.5, hitBelow: 17, softHit17: false, winMult: 1, lossRefund: 0, tieWins: false, doubleAny: false, fiveCard: false, bonus21: false, pairBonus: false, doubleBonus: false, bustHalf: false, showNext: false, dealerBoth: false, dealerNoSoft: false, dealerFrozen: false, dealerPenalty: 0, holeRevealed: false, towerReroll: false, lowOut: false, mercyAll: false, maxArcana: 1, restReset: false, restLess: 0 };
  if (deckTail) s.deck.push(...C(deckTail).reverse());
  return s;
}
function bet(s, id, amount = 10) {
  const r = BJ.applyAction(s, id, { type: 'bet', amount }, mulberry32(8));
  assert.ok(!r.error, r.error);
  return r.state;
}

test('blackjack: el blackjack natural paga 3:2 y la banca oculta su carta', () => {
  // Reparto: p0 A, banca 5, p0 K, banca 9 (la última de la lista se roba primero).
  let s = plainBj(1, 'AS 5D KH 9C'); // C() lista en orden de robo; reverse() los apila al revés
  s = bet(s, 'p0', 10);
  const p = s.players[0];
  assert.equal(p.chips, 1000 + 15);
  assert.equal(p.result.delta, 15);
  assert.equal(s.phase, 'settle');
});

test('blackjack: la view oculta la carta tapada mientras se juega', () => {
  let s = plainBj(2, 'KS 6D 7H 9C 2S 3D 4H 5C'.split(' ').slice(0, 0).join(' ') + '10S 6D 7H 9C 2S 3D 4H 5C');
  s.deck.push(...C('3S 8D 4H 5C').reverse());
  s = bet(s, 'p0', 10);
  s = bet(s, 'p1', 10);
  assert.equal(s.phase, 'playing');
  const v = BJ.view(s, 'p0');
  assert.equal(v.dealer.cards.length, 2);
  assert.notEqual(v.dealer.cards[0], null);
  assert.equal(v.dealer.cards[1], null);
  assert.equal(v.dealer.total, null);
  assert.equal(v.turn, 'p0');
  assert.equal(v.you.legal.hit, true);
  assert.equal(BJ.view(s, 'p1').you.legal.hit, false);
  assert.ok(!JSON.stringify(v).includes(JSON.stringify(s.dealer.cards[1])) || JSON.stringify(v.players.map((p) => p.hand.cards)).includes(JSON.stringify(s.dealer.cards[1])));
});

test('blackjack: la banca se planta en 17, pide con 16 y se pasa; doblar y perder', () => {
  // p0: 10+9=19, banca: 6+10 -> 16 pide, roba 5 -> 21 gana la banca
  let s = plainBj(1, '10S 6D 9H 10C 5D');
  // orden de robo: p0 10S, banca 6D, p0 9H, banca 10C, luego 5D (hit de banca)
  s = bet(s, 'p0', 10);
  s = BJ.applyAction(s, 'p0', { type: 'stand' }, mulberry32(1)).state;
  assert.equal(s.phase, 'settle');
  assert.equal(s.dealer.cards.length, 3);
  assert.equal(s.players[0].chips, 990);
  // la banca planta en 17 con 10+7
  s = plainBj(1, '10S 10D 9H 7C');
  s = bet(s, 'p0', 10);
  s = BJ.applyAction(s, 'p0', { type: 'stand' }, mulberry32(1)).state;
  assert.equal(s.dealer.cards.length, 2);
  assert.equal(s.players[0].chips, 1010);
  // doblar: 5+6=11, doble, roba 10 -> 21; banca 10+8=18 -> gana el doble
  s = plainBj(1, '5S 10D 6H 8C 10H');
  s = bet(s, 'p0', 10);
  s = BJ.applyAction(s, 'p0', { type: 'double' }, mulberry32(1)).state;
  assert.equal(s.players[0].chips, 1020);
  assert.equal(s.players[0].bet, 20);
  // pasarse pierde y no deja pedir más
  s = plainBj(1, '10S 10D 6H 7C 10H');
  s = bet(s, 'p0', 10);
  s = BJ.applyAction(s, 'p0', { type: 'hit' }, mulberry32(1)).state;
  assert.equal(s.players[0].hand.status, 'bust');
  assert.equal(s.players[0].chips, 990);
});

test('blackjack: timeoutAction y pending', () => {
  let s = plainBj(2, '10S 6D 7H 9C 2S 3D 4H 5C');
  let pd = BJ.pending(s);
  assert.equal(pd.phase, 'betting');
  assert.deepEqual(pd.waiting.sort(), ['p0', 'p1']);
  const a = BJ.timeoutAction(s, 'p0');
  assert.equal(a.type, 'bet');
  assert.ok(a.amount >= 10 && a.amount <= 100);
  s = BJ.applyAction(s, 'p0', a, mulberry32(1)).state;
  s = BJ.applyAction(s, 'p1', BJ.timeoutAction(s, 'p1'), mulberry32(1)).state;
  pd = BJ.pending(s);
  assert.equal(pd.phase, 'playing');
  assert.ok(pd.playerId);
  assert.equal(BJ.timeoutAction(s, pd.playerId).type, 'stand');
});

// ───────────────────────── efectos concretos de arcanos ─────────────────────────

function bjWith(arcanaId, level, deckTail, players = 2) {
  let s = plainBj(players, deckTail);
  s.players[0].arcana = [{ id: arcanaId, level }];
  return s;
}
const act = (E, s, pid, a) => {
  const r = E.applyAction(s, pid, a, mulberry32(21));
  assert.ok(!r.error, r.error);
  return r.state;
};

test('arcano bj: La Torre derecha destruye tu peor carta y robas otra; invertida destruye la mejor carta de un rival', () => {
  // p0: 4S 5H (9) ; p1: KS 9H (19) ; banca: 6D 9C ; siguientes: 8D 3C
  let s = bjWith('tower', 1, '4S KS 6D 5H 9H 9C 8D 3C');
  s = bet(s, 'p0', 10);
  s = bet(s, 'p1', 10);
  assert.equal(s.turn, 'p0');
  let t = act(BJ, s, 'p0', { type: 'arcana', id: 'tower', orientation: 'upright' });
  assert.deepEqual(t.players[0].hand.cards.map(cardKey), ['5H', '8D']);
  assert.ok(t.burned.map(cardKey).includes('4S'));
  assert.equal(t.players[0].rest.tower, 3, 'la carta usada descansa 3 manos (nivel I)');
  assert.equal(BJ.legal(t, 'p0').arcana[0].rest, 3);
  assert.equal(BJ.legal(t, 'p0').arcanaLeft, 0);
  t = act(BJ, s, 'p0', { type: 'arcana', id: 'tower', orientation: 'reversed', target: 'p1' });
  assert.deepEqual(t.players[1].hand.cards.map(cardKey), ['9H']);
  assert.ok(t.burned.map(cardKey).includes('KS'));
});

test('arcano bj: La Sacerdotisa ve la carta tapada o la muestra a toda la mesa', () => {
  let s = bjWith('high_priestess', 1, '10S 6D 5H 9C 8D 3C', 1);
  s = bet(s, 'p0', 10);
  assert.equal(BJ.view(s, 'p0').you.peek, null);
  const t = act(BJ, s, 'p0', { type: 'arcana', id: 'high_priestess', orientation: 'upright' });
  const v = BJ.view(t, 'p0');
  assert.equal(cardKey(v.you.peek.dealerHole), '9C');
  assert.equal(v.you.peek.next.length, 1);
  assert.equal(v.dealer.cards[1], null, 'los demás siguen sin verla');
  const u = act(BJ, s, 'p0', { type: 'arcana', id: 'high_priestess', orientation: 'reversed', target: 'dealer' });
  assert.equal(cardKey(BJ.view(u, 'p0').dealer.cards[1]), '9C');
});

test('arcano bj: El Mundo derecho cuenta 21; La Muerte invertida cambia la carta visible de la banca', () => {
  let s = bjWith('world', 1, '10S 6D 5H 9C 8D 3C', 1);
  s = bet(s, 'p0', 10);
  const t = act(BJ, s, 'p0', { type: 'arcana', id: 'world', orientation: 'upright' });
  assert.equal(t.phase, 'settle');
  assert.equal(t.players[0].result.delta, 10 + Math.floor((10 * 25) / 100));
  let d = bjWith('death', 1, '10S 6D 5H 9C 8D 3C 2H', 1);
  d = bet(d, 'p0', 10);
  const u = act(BJ, d, 'p0', { type: 'arcana', id: 'death', orientation: 'reversed' });
  assert.ok(u.burned.map(cardKey).includes('6D'));
  assert.equal(u.dealer.cards.length, 2);
});

function holdemRig(arcanaId, level, { board = '', phase = 'preflop', hands = ['AS KS', 'QD QC', '7H 2C'] } = {}) {
  let s = HE.createGame({ players: ['p0', 'p1', 'p2'].map((id, i) => ({ id, name: id, chips: 1000, arcana: i === 0 ? [{ id: arcanaId, level }] : [] })), config: { smallBlind: 5, bigBlind: 10 }, seed: 4 });
  s = HE.startHand(s, mulberry32(4)).state;
  s.mods = Object.fromEntries(Object.entries(s.mods).map(([k, v]) => [k, typeof v === 'number' ? 0 : false]));
  s.mods.maxArcana = 1;
  s.fx.exposed = {};
  s.fx.seen = {};
  s.players.forEach((p, i) => { p.cards = C(hands[i]); });
  const b = board ? C(board) : [];
  const used = new Set([...hands.join(' ').split(' '), ...b.map(cardKey)]);
  const rest = newDeck().filter((c) => !used.has(cardKey(c)));
  s.board = b;
  s.runout = rest.splice(0, 5 - b.length);
  s.deck = rest;
  s.burned = [];
  s.phase = phase;
  s.turn = 'p0';
  return s;
}

test('arcano holdem: La Sacerdotisa derecha ve una carta oculta de un rival (solo tú); invertida la expone a todos', () => {
  const s = holdemRig('high_priestess', 1);
  const t = act(HE, s, 'p0', { type: 'arcana', id: 'high_priestess', orientation: 'upright', target: 'p1' });
  const seen = HE.view(t, 'p0').players.find((p) => p.id === 'p1').cards;
  assert.equal(seen.filter(Boolean).length, 1);
  assert.ok(seen.filter(Boolean).every((c) => ['QD', 'QC'].includes(cardKey(c))));
  assert.deepEqual(HE.view(t, 'p2').players.find((p) => p.id === 'p1').cards, [null, null]);
  const u = act(HE, s, 'p0', { type: 'arcana', id: 'high_priestess', orientation: 'reversed', target: 'p1' });
  assert.equal(HE.view(u, 'p2').players.find((p) => p.id === 'p1').cards.filter(Boolean).length, 1);
  const w = holdemRig('high_priestess', 2);
  const x = act(HE, w, 'p0', { type: 'arcana', id: 'high_priestess', orientation: 'upright', target: 'p1' });
  assert.equal(HE.view(x, 'p0').players.find((p) => p.id === 'p1').cards.filter(Boolean).length, 2);
});

test('arcano holdem: La Rueda rehace el river, La Muerte quema una carta comunitaria, El Mundo cierra la mano', () => {
  const board = '2C 7D 9H 4S JC';
  let s = holdemRig('wheel', 3, { board, phase: 'river' });
  let t = act(HE, s, 'p0', { type: 'arcana', id: 'wheel', orientation: 'reversed', target: 'p1' });
  assert.equal(t.board.length, 5);
  assert.deepEqual(t.board.slice(0, 4).map(cardKey), board.split(' ').slice(0, 4));
  s = holdemRig('death', 1, { board: '2C 7D 9H', phase: 'flop' });
  t = act(HE, s, 'p0', { type: 'arcana', id: 'death', orientation: 'upright' });
  assert.equal(t.board.length, 3);
  assert.equal(t.burned.length, 1);
  assert.equal(t.board.filter((c, i) => cardKey(c) !== ['2C', '7D', '9H'][i]).length, 1);
  s = holdemRig('world', 1);
  t = act(HE, s, 'p0', { type: 'arcana', id: 'world', orientation: 'reversed' });
  assert.equal(t.phase, 'showdown');
  assert.equal(t.board.length, 5);
  assert.equal(t.players.reduce((x, p) => x + p.chips, 0), 3000);
});

test('arcano holdem: El Emperador invertido cobra tributo; La Estrella se retira recuperando parte; La Fuerza reembolsa al retirarse', () => {
  let s = holdemRig('emperor', 1);
  let t = act(HE, s, 'p0', { type: 'arcana', id: 'emperor', orientation: 'reversed', target: 'p2' });
  assert.equal(t.players[0].chips, s.players[0].chips + 5);
  assert.equal(t.players[2].chips, s.players[2].chips - 5);
  s = holdemRig('star', 3);
  s.players[0].bet = 20;
  s.players[0].total = 20;
  s.players[0].chips -= 20;
  s.currentBet = 20;
  t = act(HE, s, 'p0', { type: 'arcana', id: 'star', orientation: 'upright' });
  assert.equal(t.players[0].folded, true);
  assert.equal(t.players[0].chips, 1000 - 20 + 15);
  assert.notEqual(t.turn, 'p0');
  s = holdemRig('hanged_man', 1);
  t = act(HE, s, 'p0', { type: 'arcana', id: 'hanged_man', orientation: 'upright', target: 'p1' });
  assert.ok(HE.view(t, 'p0').you.notes.some((x) => /Pareja/.test(x)), 'ves la clase de mano del rival');
  assert.equal(HE.view(t, 'p2').you.notes.length, 0);
  s = holdemRig('strength', 3);
  s.players[0].bet = 20;
  s.players[0].total = 20;
  s.players[0].chips -= 20;
  s.currentBet = 20;
  t = act(HE, s, 'p0', { type: 'arcana', id: 'strength', orientation: 'upright' });
  t = act(HE, t, 'p0', { type: 'fold' });
  assert.equal(t.players[0].chips, 1000);
});

// ───────────────────────── flujos completos con bots ─────────────────────────

function sumBjChips(s) { return s.players.reduce((x, p) => x + p.chips, 0) + s.bank; }

test('blackjack: 200 manos solo con bots sin excepciones y con fichas conservadas', () => {
  const rng = mulberry32(2024);
  const loadout = (i) => [[{ id: 'tower', level: 1 }, { id: 'magician', level: 2 }, { id: 'world', level: 3 }], [{ id: 'high_priestess', level: 1 }, { id: 'fool', level: 2 }, { id: 'devil', level: 1 }], [{ id: 'judgement', level: 3 }, { id: 'hanged_man', level: 1 }, { id: 'sun', level: 2 }]][i % 3];
  let s = BJ.createGame({ players: Array.from({ length: 4 }, (_, i) => ({ id: 'b' + i, name: 'Bot' + i, chips: 2000, bot: true, arcana: loadout(i) })), config: { minBet: 10, maxBet: 100 }, seed: 17 });
  const total0 = sumBjChips(s);
  let arcanaUsed = 0;
  for (let h = 0; h < 200; h++) {
    s = BJ.startHand(s, rng).state;
    let guard = 0;
    while (!BJ.pending(s).handOver) {
      assert.ok(guard++ < 300, 'bucle infinito en la mano ' + h);
      const pd = BJ.pending(s);
      assert.ok(pd.playerId, 'sin jugador pendiente');
      const a = BJ.botAction(s, pd.playerId, rng) || BJ.timeoutAction(s, pd.playerId);
      let r = BJ.applyAction(s, pd.playerId, a, rng);
      if (r.error) r = BJ.applyAction(s, pd.playerId, BJ.timeoutAction(s, pd.playerId), rng);
      assert.ok(!r.error, r.error);
      if (a.type === 'arcana' && !r.error) arcanaUsed++;
      s = r.state;
      assert.equal(sumBjChips(s), total0, 'fichas no conservadas en la mano ' + h);
    }
    assert.ok(s.players.every((p) => p.chips >= 0 && Number.isInteger(p.chips)));
    if (s.players.every((p) => p.chips < 10)) break;
  }
  assert.ok(s.handNo > 150);
  assert.ok(arcanaUsed > 5, 'los bots deberían usar arcanos a veces');
  finiteDeep(s);
});

function sumHeChips(s) { return s.players.reduce((x, p) => x + p.chips + p.total, 0); }

test('holdem: 200 manos solo con bots sin excepciones y con fichas conservadas', () => {
  const rng = mulberry32(777);
  const loadout = (i) => [[{ id: 'tower', level: 1 }, { id: 'wheel', level: 2 }, { id: 'world', level: 3 }], [{ id: 'high_priestess', level: 2 }, { id: 'death', level: 1 }, { id: 'devil', level: 1 }], [{ id: 'judgement', level: 3 }, { id: 'hanged_man', level: 1 }, { id: 'sun', level: 2 }]][i % 3];
  let handsPlayed = 0;
  let arcanaUsed = 0;
  let game = 0;
  while (handsPlayed < 200) {
    const n = 2 + (game % 7); // 2..8 jugadores
    let s = HE.createGame({ players: Array.from({ length: n }, (_, i) => ({ id: 'h' + i, name: 'Bot' + i, chips: 1000, bot: true, arcana: loadout(i) })), config: { smallBlind: 5, bigBlind: 10 }, seed: 31 + game });
    const total0 = sumHeChips(s);
    for (let h = 0; h < 60 && handsPlayed < 200; h++) {
      s = HE.startHand(s, rng).state;
      if (s.phase === 'waiting') break;
      let guard = 0;
      while (!HE.pending(s).handOver) {
        assert.ok(guard++ < 300, 'bucle infinito');
        const pd = HE.pending(s);
        assert.ok(pd.playerId);
        const a = HE.botAction(s, pd.playerId, rng) || HE.timeoutAction(s, pd.playerId);
        let r = HE.applyAction(s, pd.playerId, a, rng);
        if (r.error) r = HE.applyAction(s, pd.playerId, HE.timeoutAction(s, pd.playerId), rng);
        assert.ok(!r.error, r.error);
        if (a.type === 'arcana' && !r.error) arcanaUsed++;
        s = r.state;
        assert.equal(sumHeChips(s), total0, 'fichas no conservadas');
      }
      handsPlayed++;
      assert.equal(sumHeChips(s), total0);
      assert.ok(s.players.every((p) => p.chips >= 0 && Number.isInteger(p.chips)));
      assert.ok(s.winners && s.winners.length >= 1);
      const unique = new Set([...s.deck, ...s.board, ...s.runout, ...s.burned, ...s.players.flatMap((p) => p.cards)].map(cardKey));
      assert.equal(unique.size, 52);
    }
    game++;
    finiteDeep(s);
  }
  assert.ok(arcanaUsed > 5, 'los bots deberían usar arcanos a veces');
});

// ───────────────────────── los bots no abusan de los arcanos ─────────────────────────

function botArcanaStats(E, mk, cfg, hands, seed) {
  const rng = mulberry32(seed);
  const loadout = (i) => [[{ id: 'tower', level: 1 }, { id: 'magician', level: 2 }, { id: 'world', level: 3 }], [{ id: 'high_priestess', level: 1 }, { id: 'fool', level: 2 }, { id: 'devil', level: 1 }], [{ id: 'judgement', level: 3 }, { id: 'hanged_man', level: 1 }, { id: 'sun', level: 2 }]][i % 3];
  let s = E.createGame({ players: Array.from({ length: 5 }, (_, i) => mk(i, loadout(i))), config: cfg, seed });
  const perHand = [];
  for (let h = 0; h < hands; h++) {
    if (s.players.filter((p) => p.chips >= 20).length < 2) s = E.createGame({ players: Array.from({ length: 5 }, (_, i) => mk(i, loadout(i))), config: cfg, seed: seed + h });
    s = E.startHand(s, rng).state;
    let n = 0;
    let guard = 0;
    while (!E.pending(s).handOver) {
      assert.ok(guard++ < 300);
      const pd = E.pending(s);
      const a = E.botAction(s, pd.playerId, rng) || E.timeoutAction(s, pd.playerId);
      let r = E.applyAction(s, pd.playerId, a, rng);
      if (r.error) r = E.applyAction(s, pd.playerId, E.timeoutAction(s, pd.playerId), rng);
      if (a.type === 'arcana' && !r.error) n++;
      s = r.state;
    }
    perHand.push(n);
  }
  return perHand;
}

for (const [name, E, cfg] of [['blackjack', BJ, { minBet: 10, maxBet: 100 }], ['holdem', HE, { smallBlind: 5, bigBlind: 10 }]]) {
  test(`${name}: en 200 manos solo con bots, como mucho una invocación por mano y frecuencia baja`, () => {
    const mk = (i, arcana) => ({ id: 'b' + i, name: 'Bot' + i, chips: 5000, bot: true, arcana });
    const per = botArcanaStats(E, mk, cfg, 200, 4242);
    assert.ok(Math.max(...per) <= 1, 'más de una invocación de bots en una mano');
    const total = per.reduce((a, b) => a + b, 0);
    assert.ok(total >= 3, `los bots deberían invocar alguna vez (${total})`);
    assert.ok(total / per.length <= 0.3, `demasiadas invocaciones por mano (${total / per.length})`);
    assert.equal(per[0], 0, 'ningún bot invoca en la primera mano');
  });
  test(`${name}: un bot recién sentado no invoca en sus dos primeras manos`, () => {
    const rng = mulberry32(99);
    let s = E.createGame({ players: ['a', 'b'].map((id) => ({ id, name: id, chips: 5000, bot: true, arcana: [] })), config: cfg, seed: 3 });
    s = E.addPlayer(s, { id: 'n', name: 'n', chips: 5000, bot: true, arcana: [{ id: 'tower', level: 1 }, { id: 'magician', level: 2 }, { id: 'world', level: 3 }] });
    for (let h = 0; h < 2; h++) {
      s = E.startHand(s, rng).state;
      while (!E.pending(s).handOver) {
        const pd = E.pending(s);
        const a = E.botAction(s, pd.playerId, rng) || E.timeoutAction(s, pd.playerId);
        assert.ok(!(a.type === 'arcana' && pd.playerId === 'n'), 'el recién llegado invocó demasiado pronto');
        s = E.applyAction(s, pd.playerId, a, rng).state;
      }
    }
  });
}

// ───────────────────────── cada arcano se puede invocar ─────────────────────────

function cardsBj(s) {
  return [...s.deck, ...s.burned, ...s.dealer.cards, ...s.players.flatMap((p) => p.hand.cards)];
}
function cardsHe(s) {
  return [...s.deck, ...s.burned, ...s.board, ...s.runout, ...s.players.flatMap((p) => p.cards)];
}

function checkInvariants(mode, s, total0) {
  if (mode === 'blackjack') {
    assert.equal(sumBjChips(s), total0, 'fichas bj');
    const cs = cardsBj(s);
    assert.equal(cs.length, 104, 'cartas bj');
    const cnt = {};
    for (const c of cs) cnt[cardKey(c)] = (cnt[cardKey(c)] || 0) + 1;
    assert.ok(Object.values(cnt).every((n) => n <= 2));
    for (const p of s.players) assert.ok(p.chips >= 0);
  } else {
    assert.equal(sumHeChips(s), total0, 'fichas holdem');
    const cs = cardsHe(s);
    assert.equal(cs.length, 52, 'cartas holdem');
    assert.equal(new Set(cs.map(cardKey)).size, 52, 'cartas duplicadas');
    for (const p of s.players) assert.ok(p.chips >= 0 && p.total >= 0);
  }
  finiteDeep(JSON.parse(JSON.stringify(s)));
}

/** Juega manos hasta poder invocar `id` en la orientación dada; devuelve el estado tras invocarlo (o null). */
function tryInvoke(mode, id, orient, level, seed) {
  const E = ENG[mode];
  const rng = mulberry32(seed);
  const mk = (pid, chips, arcana, bot) => ({ id: pid, name: pid.toUpperCase(), chips, arcana, bot });
  let s = E.createGame({
    players: [mk('p0', 4000, [{ id, level }], false), mk('p1', 8000, [], true), mk('p2', 8000, [], true)],
    config: mode === 'blackjack' ? { minBet: 10, maxBet: 100 } : { smallBlind: 5, bigBlind: 10 },
    seed,
  });
  const total0 = mode === 'blackjack' ? sumBjChips(s) : sumHeChips(s);
  for (let h = 0; h < 60; h++) {
    s = E.startHand(s, rng).state;
    if (s.phase === 'waiting' || s.players[0].chips <= 0) return null;
    let guard = 0;
    let done = false;
    while (!E.pending(s).handOver) {
      assert.ok(guard++ < 300, `bucle infinito (${mode} ${id})`);
      const pd = E.pending(s);
      const pid = pd.playerId;
      let a;
      if (pid === 'p0' && !done) {
        const entry = E.legal(s, 'p0').arcana.find((x) => x.id === id);
        if (entry && entry[orient]) {
          const targets = orient === 'reversed' ? entry.targets : entry.uprightTargets;
          a = { type: 'arcana', id, orientation: orient };
          if (targets.length) a.target = targets[0];
          const before = s;
          const r = E.applyAction(s, 'p0', a, rng);
          assert.ok(!r.error, `${mode} ${id} ${orient}: ${r.error}`);
          assert.ok(Array.isArray(r.events) && r.events.every((e) => typeof e.type === 'string'));
          assert.ok(r.events.some((e) => e.type === 'arcana'), 'evento arcana');
          assert.notEqual(r.state, before);
          s = r.state;
          checkInvariants(mode, s, total0);
          const slot = s.players[0].arcana[0];
          assert.ok(s.players[0].used.includes(id), 'arcano marcado como usado');
          // No se puede repetir en la misma mano
          if (E.pending(s).playerId === 'p0') {
            const again = E.applyAction(s, 'p0', a, rng);
            assert.ok(again.error, 'una vez por mano');
          }
          assert.equal(slot.id, id);
          // La view sigue siendo válida y serializable
          for (const pl of s.players) JSON.stringify(E[mode === 'blackjack' ? 'view' : 'view'](s, pl.id));
          done = true;
          // Continuamos hasta el final de la mano para comprobar que no se rompe nada
          continue;
        }
      }
      if (pid === 'p0') {
        const lg = E.legal(s, 'p0');
        a = mode === 'blackjack' ? E.timeoutAction(s, 'p0') : lg.check ? { type: 'check' } : lg.call ? { type: 'call' } : { type: 'fold' };
      } else a = E.botAction(s, pid, rng) || E.timeoutAction(s, pid);
      if (a.type === 'arcana') a = E.timeoutAction(s, pid);
      let r = E.applyAction(s, pid, a, rng);
      if (r.error) r = E.applyAction(s, pid, E.timeoutAction(s, pid), rng);
      assert.ok(!r.error, r.error);
      s = r.state;
      checkInvariants(mode, s, total0);
    }
    if (done) return s;
  }
  return null;
}

for (const mode of ['blackjack', 'holdem']) {
  test(`arcanos (${mode}): los 22 se pueden invocar derechos e invertidos sin romper el estado`, () => {
    const failures = [];
    for (const id of IDS) {
      for (const orient of ['upright', 'reversed']) {
        for (const level of [1, 2, 3]) {
          let ok = null;
          for (let attempt = 0; attempt < 6 && !ok; attempt++) ok = tryInvoke(mode, id, orient, level, 100 + attempt * 37 + level);
          if (!ok) failures.push(`${id}/${orient}/L${level}`);
        }
      }
    }
    assert.deepEqual(failures, [], 'nunca se pudo invocar: ' + failures.join(', '));
  });
}

test('arcanos: máx. 1 por mano y la carta usada descansa 3/2/1 manos según el nivel', () => {
  for (const lvl of [1, 2, 3]) {
    const rest = 4 - lvl;
    let s = BJ.createGame({ players: [{ id: 'a', name: 'a', chips: 5000, arcana: [{ id: 'tower', level: lvl }, { id: 'star', level: 1 }] }, { id: 'b', name: 'b', chips: 5000, arcana: [] }], config: { minBet: 10, maxBet: 100 }, seed: 3 });
    const rng = mulberry32(9);
    s = BJ.startHand(s, rng).state;
    s = bet(s, 'a', 10);
    s = bet(s, 'b', 10);
    assert.equal(s.players[0].used.length, 0);
    if (BJ.pending(s).playerId !== 'a') continue;
    s = act(BJ, s, 'a', { type: 'arcana', id: 'tower', orientation: 'upright' });
    assert.equal(s.players[0].rest.tower, rest);
    const second = BJ.applyAction(s, 'a', { type: 'arcana', id: 'star', orientation: 'upright' }, mulberry32(1));
    assert.ok(second.error, 'solo un arcano por mano');
    assert.equal(BJ.view(s, 'a').you.arcana.find((x) => x.id === 'tower').rest, rest);
    // termina la mano y cuenta cuántas manos descansa
    let hands = 0;
    for (let h = 0; h < 6 && hands < 5; h++) {
      let g = 0;
      while (!BJ.pending(s).handOver && g++ < 200) {
        const pid = BJ.pending(s).playerId;
        s = BJ.applyAction(s, pid, BJ.timeoutAction(s, pid), rng).state;
      }
      s = BJ.startHand(s, rng).state;
      if (!s.players[0].rest.tower) break;
      hands++;
    }
    assert.equal(hands, rest, `nivel ${lvl}: descansa ${rest} manos`);
  }
});

test('arcanos: el descanso y la Tirada se respetan; El Mundo (Presagio) permite 2 arcanos', () => {
  let s = BJ.createGame({ players: [{ id: 'a', name: 'a', chips: 1000, arcana: [{ id: 'world', level: 1 }] }, { id: 'b', name: 'b', chips: 1000, arcana: [] }], config: { minBet: 10, maxBet: 100 }, seed: 3 });
  s = BJ.startHand(s, mulberry32(9)).state;
  s = bet(s, 'a', 10);
  s = bet(s, 'b', 10);
  if (BJ.pending(s).playerId === 'a') {
    const notOwned = BJ.applyAction(s, 'a', { type: 'arcana', id: 'tower', orientation: 'upright' }, mulberry32(1));
    assert.ok(notOwned.error);
    s.players[0].rest.world = 2;
    const resting = BJ.applyAction(s, 'a', { type: 'arcana', id: 'world', orientation: 'upright' }, mulberry32(1));
    assert.match(resting.error, /descansa 2 manos/);
  }
});

test('Presagio: apagado por defecto y encendido con config.omen', () => {
  for (const mode of ['blackjack', 'holdem']) {
    const E = ENG[mode];
    const cfg = mode === 'blackjack' ? { minBet: 10, maxBet: 100 } : { smallBlind: 5, bigBlind: 10 };
    const mk = (extra) => E.startHand(E.createGame({ players: ['a', 'b'].map((id) => ({ id, name: id, chips: 1000, arcana: [] })), config: { ...cfg, ...extra }, seed: 1 }), mulberry32(3));
    const off = mk({});
    assert.equal(E.view(off.state, 'a').omen, null);
    assert.ok(!off.events.some((e) => e.type === 'omen'));
    const on = mk({ omen: true });
    assert.ok(E.view(on.state, 'a').omen && on.state.omen.id);
    assert.ok(on.events.some((e) => e.type === 'omen'));
  }
});

test('motores: misma semilla, mismo resultado (determinismo)', () => {
  const run = (E, cfg) => {
    const rng = mulberry32(99);
    let s = E.createGame({ players: ['a', 'b', 'c'].map((id) => ({ id, name: id, chips: 1000, bot: true, arcana: [{ id: 'tower', level: 1 }] })), config: cfg, seed: 5 });
    for (let h = 0; h < 10; h++) {
      s = E.startHand(s, rng).state;
      let g = 0;
      while (!E.pending(s).handOver && g++ < 200) {
        const pid = E.pending(s).playerId;
        s = E.applyAction(s, pid, E.botAction(s, pid, rng) || E.timeoutAction(s, pid), rng).state;
      }
    }
    return JSON.stringify(s.players.map((p) => p.chips));
  };
  assert.equal(run(BJ, { minBet: 10, maxBet: 100 }), run(BJ, { minBet: 10, maxBet: 100 }));
  assert.equal(run(HE, { smallBlind: 5, bigBlind: 10 }), run(HE, { smallBlind: 5, bigBlind: 10 }));
});

test('motores: addPlayer / removePlayer a mitad de mano no rompen nada', () => {
  for (const mode of ['blackjack', 'holdem']) {
    const E = ENG[mode];
    const rng = mulberry32(12);
    let s = E.createGame({ players: ['a', 'b', 'c'].map((id) => ({ id, name: id, chips: 1000, bot: true, arcana: [] })), config: mode === 'blackjack' ? { minBet: 10, maxBet: 100 } : { smallBlind: 5, bigBlind: 10 }, seed: 8 });
    const total0 = mode === 'blackjack' ? sumBjChips(s) : sumHeChips(s);
    for (let h = 0; h < 30; h++) {
      s = E.startHand(s, rng).state;
      let g = 0;
      let step = 0;
      while (!E.pending(s).handOver && g++ < 300) {
        const pid = E.pending(s).playerId;
        if (step === 2 && h % 3 === 0) {
          // el jugador 'c' abandona a mitad de mano; su apuesta queda en juego y sus fichas libres vuelven
          const c = s.players.find((p) => p.id === 'c');
          if (c) {
            s = E.removePlayer(s, 'c');
            assert.ok(s.lastRemoved && s.lastRemoved.id === 'c');
            s = E.addPlayer(s, { id: 'c2', name: 'c2', chips: 0, bot: true, arcana: [] });
            s = E.removePlayer(s, 'c2');
            step++;
            continue;
          }
        }
        s = E.applyAction(s, E.pending(s).playerId, E.botAction(s, E.pending(s).playerId, rng) || E.timeoutAction(s, E.pending(s).playerId), rng).state;
        step++;
      }
      assert.ok(g < 300);
      if (!s.players.find((p) => p.id === 'c')) s = E.addPlayer(s, { id: 'c', name: 'c', chips: 1000, bot: true, arcana: [] });
      finiteDeep(s);
    }
    assert.ok(s.handNo >= 30);
    void total0;
  }
});

// ───────────────────────── regla de visibilidad config.reveal ─────────────────────────

const keysOf = (cards) => cards.map((c) => (c ? cardKey(c) : null));
const SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
/** ¿Aparece la carta (p. ej. '4H') en un texto/JSON, como objeto {r,s} o como «4♥»? */
const mentions = (txt, key) => txt.includes(`"r":"${key.slice(0, -1)}","s":"${key.slice(-1)}"`) || txt.includes(key.slice(0, -1) + SYM[key.slice(-1)]);

test('reveal: valores por defecto (blackjack «all», hold\'em «none») y valores no válidos se normalizan', () => {
  const pl = [{ id: 'a', name: 'a', chips: 1000, arcana: [] }, { id: 'b', name: 'b', chips: 1000, arcana: [] }];
  assert.equal(BJ.view(BJ.createGame({ players: pl, config: {}, seed: 1 }), 'a').config.reveal, 'all');
  assert.equal(HE.view(HE.createGame({ players: pl, config: {}, seed: 1 }), 'a').config.reveal, 'none');
  assert.equal(BJ.view(BJ.createGame({ players: pl, config: { reveal: 'rara' }, seed: 1 }), 'a').config.reveal, 'all');
  assert.equal(HE.view(HE.createGame({ players: pl, config: { reveal: null }, seed: 1 }), 'a').config.reveal, 'none');
  assert.equal(HE.view(HE.createGame({ players: pl, config: { reveal: 'one' }, seed: 1 }), 'a').config.reveal, 'one');
});

for (const [reveal, wantFirst, wantSecond, wantTotal] of [['none', false, false, false], ['one', true, false, false], ['all', true, true, true]]) {
  test(`reveal blackjack «${reveal}»: cartas de rivales, totales, eventos y log`, () => {
    // Reparto: p0 10S, p1 4H, banca 7D, p0 9C, p1 2S, banca 8D; luego p1 recibe 3C.
    let s = plainBj(2, '10S 4H 7D 9C 2S 8D 3C');
    s.config.reveal = reveal;
    s = bet(s, 'p0', 10);
    const r = BJ.applyAction(s, 'p1', { type: 'bet', amount: 10 }, mulberry32(8));
    assert.ok(!r.error, r.error);
    s = r.state;
    const text = JSON.stringify(r.events) + JSON.stringify(BJ.view(s, 'p0').log);
    const v = BJ.view(s, 'p0');
    const p1 = v.players.find((p) => p.id === 'p1');
    assert.deepEqual(keysOf(v.players.find((p) => p.id === 'p0').hand.cards), ['10S', '9C'], 'las propias siempre se ven');
    assert.equal(v.players.find((p) => p.id === 'p0').hand.total, 19);
    assert.deepEqual(keysOf(p1.hand.cards), [wantFirst ? '4H' : null, wantSecond ? '2S' : null]);
    assert.equal(p1.hand.total, wantTotal ? 6 : null);
    assert.equal(mentions(text, '4H'), wantFirst, 'primera carta en eventos/log solo si es visible');
    assert.equal(mentions(text, '2S'), wantSecond, 'segunda carta en eventos/log solo si es visible');
    // la banca sigue sus reglas: carta tapada aunque la regla sea «all»
    assert.equal(v.dealer.cards[1], null);
    // vista del propio p1: ve las suyas
    assert.deepEqual(keysOf(BJ.view(s, 'p1').players.find((p) => p.id === 'p1').hand.cards), ['4H', '2S']);
    // cartas pedidas después: solo con «all»
    s = act(BJ, s, 'p0', { type: 'stand' });
    const h = BJ.applyAction(s, 'p1', { type: 'hit' }, mulberry32(9));
    assert.ok(!h.error, h.error);
    const p1b = BJ.view(h.state, 'p0').players.find((p) => p.id === 'p1');
    assert.equal(p1b.hand.cards.length, 3);
    assert.equal(p1b.hand.cards[2] !== null, reveal === 'all');
    assert.equal(mentions(JSON.stringify(h.events), '3C'), reveal === 'all');
    // al liquidar la mano se ven todas
    let t = h.state, guard = 0;
    while (BJ.pending(t).playerId && guard++ < 20) t = act(BJ, t, BJ.pending(t).playerId, { type: 'stand' });
    assert.equal(t.phase, 'settle');
    assert.ok(BJ.view(t, 'p0').players.every((p) => p.hand.cards.every((c) => c)));
  });
}

test('reveal blackjack «none»: La Sacerdotisa sigue viendo la carta tapada de la banca', () => {
  let s = bjWith('high_priestess', 1, '10S 6D 5H 9C 8D 3C', 1);
  s.config.reveal = 'none';
  s = bet(s, 'p0', 10);
  const t = act(BJ, s, 'p0', { type: 'arcana', id: 'high_priestess', orientation: 'upright' });
  assert.equal(cardKey(BJ.view(t, 'p0').you.peek.dealerHole), '9C');
});

for (const [reveal, want] of [['none', [null, null]], ['one', ['QD', null]], ['all', ['QD', 'QC']]]) {
  test(`reveal hold'em «${reveal}»: cartas de rivales, retirados y showdown`, () => {
    const s = holdemRig('fool', 1);
    s.config.reveal = reveal;
    for (const viewer of ['p0', 'p2']) {
      const v = HE.view(s, viewer);
      assert.deepEqual(keysOf(v.players.find((p) => p.id === 'p1').cards), want);
      assert.equal(v.players.find((p) => p.id === viewer).cards.every((c) => c), true, 'las propias siempre se ven');
    }
    assert.deepEqual(keysOf(HE.view(s, 'p0').players.find((p) => p.id === 'p2').cards), reveal === 'none' ? [null, null] : reveal === 'one' ? ['7H', null] : ['7H', '2C']);
    // un rival retirado deja de enseñar sus cartas
    const f = JSON.parse(JSON.stringify(s));
    f.players[1].folded = true;
    assert.deepEqual(HE.view(f, 'p0').players.find((p) => p.id === 'p1').cards, [null, null]);
    // la propia no se oculta nunca y el JSON de la vista de p0 no filtra la 2.ª carta de p1 salvo «all»
    assert.equal(mentions(JSON.stringify(HE.view(s, 'p0')), 'QC'), reveal === 'all');
    // showdown: se ven las que tocan
    let t = s, guard = 0;
    while (!HE.pending(t).handOver && guard++ < 100) {
      const pid = HE.pending(t).playerId;
      const lg = HE.legal(t, pid);
      t = HE.applyAction(t, pid, lg.check ? { type: 'check' } : { type: 'call' }, mulberry32(7)).state;
    }
    assert.equal(t.phase, 'showdown');
    assert.ok(HE.view(t, 'p0').players.every((p) => p.cards.every((c) => c)));
  });
}

test('reveal hold\'em «none»: arcanos de ver/exponer cartas siguen revelando y se suman a la regla', () => {
  const s = holdemRig('high_priestess', 1);
  s.config.reveal = 'none';
  const t = act(HE, s, 'p0', { type: 'arcana', id: 'high_priestess', orientation: 'upright', target: 'p1' });
  assert.equal(HE.view(t, 'p0').players.find((p) => p.id === 'p1').cards.filter(Boolean).length, 1, 'la Sacerdotisa ve una carta');
  assert.deepEqual(HE.view(t, 'p2').players.find((p) => p.id === 'p1').cards, [null, null]);
  const u = act(HE, s, 'p0', { type: 'arcana', id: 'high_priestess', orientation: 'reversed', target: 'p1' });
  assert.equal(HE.view(u, 'p2').players.find((p) => p.id === 'p1').cards.filter(Boolean).length, 1, 'invertida la expone a todos');
  // con «one» las dos fuentes se suman (nunca más de 2 cartas)
  const o = holdemRig('high_priestess', 2);
  o.config.reveal = 'one';
  const x = act(HE, o, 'p0', { type: 'arcana', id: 'high_priestess', orientation: 'upright', target: 'p1' });
  assert.deepEqual(keysOf(HE.view(x, 'p0').players.find((p) => p.id === 'p1').cards), ['QD', 'QC']);
});

test('bestCards: pareja, doble pareja, rueda A-5, color y full', () => {
  const k = (cs) => cs.map(cardKey).sort().join(' ');
  const go = (h) => { const c = C(h); return bestCards(c, evaluate(c)); };
  let b = go('KS KH 2D 5C 7S 9D 4C');
  assert.equal(k(b.core), 'KH KS');
  assert.equal(b.used.length, 5);
  assert.equal(k(b.used), '5C 9D KH KS 7S'.split(' ').sort().join(' '));
  b = go('AS AH KD KC 3S 3D QC'); // tres pares: AA KK + kicker Q
  assert.equal(k(b.core), 'AH AS KC KD');
  assert.equal(k(b.used.filter((c) => !b.core.map(cardKey).includes(cardKey(c)))), 'QC');
  b = go('AS 2D 3C 4H 5S KD 9C'); // rueda
  assert.equal(b.cat, 4);
  assert.equal(k(b.core), '2D 3C 4H 5S AS'.split(' ').sort().join(' '));
  assert.equal(b.used.length, 5);
  b = go('AS KS 9S 7S 3S 2S 2D'); // 6 picas: las 5 mayores
  assert.equal(k(b.core), 'AS KS 9S 7S 3S'.split(' ').sort().join(' '));
  b = go('KS KH KD 9C 9S 9D 2C'); // dos tríos: full KKK + 99
  assert.equal(b.core.length, 5);
  assert.equal(b.core.filter((c) => c.r === 'K').length, 3);
  assert.equal(b.core.filter((c) => c.r === '9').length, 2);
  b = go('AS 3D 9C JH 5S KD 7C'); // carta alta
  assert.deepEqual(b.core.map(cardKey), ['AS']);
  assert.equal(b.used.length, 5);
});

test('holdem view: you.best y winners[i].best', () => {
  let s = setupHoldemAllIn(['AS AH', 'KS KH'], '2C 7D 9H 4S JC', [1000, 1000]);
  assert.equal(HE.view(s, 'p0').you.best, null); // sin flop
  let guard = 0;
  while (!HE.pending(s).handOver && guard++ < 30) {
    const pid = HE.pending(s).playerId;
    const lg = HE.legal(s, pid);
    s = HE.applyAction(s, pid, lg.check ? { type: 'check' } : { type: 'call' }, mulberry32(2)).state;
    const v = HE.view(s, 'p0');
    if (s.board.length === 3 && s.phase === 'flop') {
      assert.equal(v.you.best.used.length, 5);
      assert.deepEqual(v.you.best.core.map(cardKey).sort(), ['AH', 'AS']);
    }
  }
  const v = HE.view(s, 'p0');
  assert.equal(v.phase, 'showdown');
  assert.equal(v.winners[0].id, 'p0');
  assert.deepEqual(v.winners[0].best.core.map(cardKey).sort(), ['AH', 'AS']);
  assert.equal(v.winners[0].best.used.length, 5);
});
