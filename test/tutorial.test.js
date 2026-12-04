// Tutorial inicial: las manos guionizadas salen siempre igual con los motores reales.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as bj from '../shared/engine/blackjack.js';
import * as hd from '../shared/engine/holdem.js';
import { createGuidedGame, omenRng, stackDeck, BJ_HANDS, HOLDEM_HAND, YOU } from '../public/js/tutorial/guided.js';
import { newDeck } from '../shared/engine/cards.js';

const sync = { setTimeout: (f) => { f(); return 1; }, clearTimeout() {} };
const game = (mode, engine) => createGuidedGame({ mode, engine, timers: sync, onView() {}, onEvents() {} });
const me = (v) => v.players.find((p) => p.id === YOU);

test('omenRng: el primer valor elige el Presagio pedido', () => {
  for (const id of ['star', 'sun', 'fool', 'world']) {
    const r = bj.startHand(bj.createGame({ players: [{ id: YOU, name: 'x', chips: 100, arcana: [] }], config: { omen: true } }), omenRng(id));
    assert.equal(r.state.omen.id, id);
  }
});

test('stackDeck: las cartas pedidas se roban en orden y no se duplican en el resto', () => {
  const top = BJ_HANDS[0].deal;
  const d = stackDeck(newDeck(2), top);
  assert.equal(d.length, 104);
  assert.deepEqual([d.pop(), d.pop(), d.pop(), d.pop()], top);
});

test('Blackjack 1: Estrella; Ermitaño derecho salva del Rey y da 21 (y descansa 3 manos)', () => {
  const g = game('blackjack', bj);
  g.deal(0);
  let v = g.view();
  assert.equal(v.omen.id, 'star');
  assert.equal(g.act({ type: 'bet', amount: 10 }).error, undefined);
  v = g.view();
  assert.equal(v.phase, 'playing');
  assert.equal(me(v).hand.total, 16);
  const herm = v.you.legal.arcana.find((a) => a.id === 'hermit');
  assert.ok(herm.upright && !herm.reversed && herm.cost === undefined && herm.rest === 0);
  assert.equal(g.act({ type: 'arcana', id: 'hermit', orientation: 'upright' }).error, undefined);
  assert.equal(g.view().you.arcana.find((a) => a.id === 'hermit').rest, 3, 'La carta usada descansa 3 manos (nivel I)');
  assert.equal(g.view().you.legal.arcanaLeft, 0, 'un solo arcano por mano');
  assert.equal(g.act({ type: 'hit' }).error, undefined);
  v = g.view();
  assert.equal(v.phase, 'settle');
  assert.equal(me(v).hand.total, 21);
  assert.ok(me(v).result.delta > 0);
  assert.ok(v.log.some((l) => /descarta K♠/.test(l)));
});

test('Blackjack 1 sin arcano: pedir con 16 es pasarse (el Cartomante tiene razón)', () => {
  const g = game('blackjack', bj);
  g.deal(0);
  g.act({ type: 'bet', amount: 10 });
  g.act({ type: 'hit' });
  const v = g.view();
  assert.equal(me(v).hand.status, 'bust');
});

test('Blackjack 2: Sol; el Mago invertido hunde a la banca', () => {
  const g = game('blackjack', bj);
  g.deal(0); g.act({ type: 'bet', amount: 10 }); g.act({ type: 'arcana', id: 'hermit', orientation: 'upright' }); g.act({ type: 'hit' });
  g.deal(1, { auto: true });
  let v = g.view();
  assert.equal(v.omen.id, 'sun');
  assert.equal(v.phase, 'playing', 'apuesta automática');
  assert.deepEqual(v.dealer.cards.map((c) => c.r + c.s), ['KH', '6S'], 'con El Sol se ven las dos cartas');
  assert.equal(me(v).hand.total, 18);
  const mag = v.you.legal.arcana.find((a) => a.id === 'magician');
  assert.ok(mag.reversed && mag.targets.join() === 'dealer');
  assert.equal(g.act({ type: 'arcana', id: 'magician', orientation: 'reversed', target: 'dealer' }).error, undefined);
  assert.equal(g.act({ type: 'stand' }).error, undefined);
  v = g.view();
  assert.equal(v.phase, 'settle');
  assert.ok(v.dealer.total > 21, 'la banca se pasa');
  assert.ok(me(v).result.delta > 0);
});

test('Blackjack 2 sin arcano: la banca roba el 5 y gana con 21', () => {
  const g = game('blackjack', bj);
  g.deal(1, { auto: true });
  g.act({ type: 'stand' });
  const v = g.view();
  assert.equal(v.dealer.total, 21);
  assert.ok(me(v).result.delta < 0);
});

test('allow: solo pasa lo que el paso actual permite', () => {
  const g = game('blackjack', bj);
  g.allow = (a) => a.type === 'bet';
  g.deal(0);
  assert.ok(g.act({ type: 'stand' }).error);
  assert.equal(g.act({ type: 'bet', amount: 10 }).error, undefined);
  g.allow = () => false;
  assert.ok(g.act({ type: 'hit' }).error);
});

test("Hold'em: ases, los bots son pasivos y la Emperatriz invertida engorda el bote", () => {
  const g = game('holdem', hd);
  g.deal(0);
  let v = g.view();
  assert.equal(v.omen.id, 'star');
  assert.equal(v.turn, YOU, 'el botón eres tú: actúas primero');
  assert.deepEqual(v.you.cards.map((c) => c.r + c.s), ['AS', 'AH']);
  assert.equal(g.act({ type: 'call' }).error, undefined);
  v = g.view();
  assert.equal(v.phase, 'flop');
  assert.equal(v.turn, YOU);
  assert.deepEqual(v.board.map((c) => c.r + c.s), HOLDEM_HAND.board.slice(0, 3).map((c) => c.r + c.s));
  const emp = v.you.legal.arcana.find((a) => a.id === 'empress');
  assert.ok(emp.reversed && emp.targets.length === 2);
  const pot0 = v.pot;
  assert.equal(g.act({ type: 'arcana', id: 'empress', orientation: 'reversed', target: 'viuda' }).error, undefined);
  v = g.view();
  assert.equal(v.pot, pot0 + 10);
  assert.ok(v.you.arcana.find((a) => a.id === 'empress').usedThisHand);
});
