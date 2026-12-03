// Solo desarrollo: vistas de ejemplo para pintar la mesa sin motor ni servidor.
import { loadArt } from './kit.js';
import { createBlackjackRenderer } from './blackjack.js';
import { createHoldemRenderer } from './holdem.js';

const C = (r, s) => ({ r, s });
const arc = (id, level, cost, used = false) => ({ id, level, cost, usedThisHand: used });

export function bjView(phase = 'playing') {
  const settle = phase === 'settle';
  return {
    mode: 'blackjack', phase, handNo: 7, omen: { id: 'moon' }, turn: settle ? null : 'you', deadline: Date.now() + 18000,
    log: ['Mano 7. Presagio: La Luna.', 'La Viuda de Ceniza apuesta 40.', 'El Barquero apuesta 20.', 'Tú apuestas 50.', 'Reparto de cartas.', 'El Barquero pide carta.', 'El Barquero se pasa de 21.', 'La Viuda de Ceniza invoca La Torre (invertido).'],
    dealer: { cards: settle ? [C('K', 'S'), C('7', 'D')] : [C('9', 'C'), null], total: settle ? 17 : null },
    players: [
      { id: 'bot1', name: 'La Viuda de Ceniza', chips: 960, bet: 40, ether: 3, bot: true, lastAction: 'stand', hand: { cards: [C('10', 'H'), C('8', 'S')], total: 18, soft: false, status: 'stand' }, result: settle ? { delta: 40 } : null },
      { id: 'bot2', name: 'El Barquero', chips: 380, bet: 20, ether: 1, bot: true, hand: { cards: [C('K', 'D'), C('6', 'C'), C('9', 'H')], total: 25, soft: false, status: 'bust' }, result: settle ? { delta: -20 } : null },
      { id: 'you', name: 'Lluc', chips: 1120, bet: 50, ether: 4, hand: { cards: [C('A', 'S'), C('6', 'D')], total: 17, soft: true, status: 'playing' }, result: settle ? { delta: 50 } : null },
      { id: 'bot3', name: 'Madame Umbra', chips: 1500, bet: 100, ether: 6, bot: true, lastAction: 'double', hand: { cards: [C('5', 'S'), C('6', 'S'), C('J', 'H')], total: 21, soft: false, status: 'blackjack', doubled: true }, result: settle ? { delta: 150 } : null },
      { id: 'bot4', name: 'El Alquimista Mudo', chips: 70, bet: 10, ether: 0, bot: true, hand: { cards: [C('3', 'H'), C('4', 'C')], total: 7, soft: false, status: 'waiting' }, result: null },
    ],
    you: { id: 'you', ether: 4, arcana: [arc('magician', 2, 2), arc('tower', 1, 3), arc('star', 1, 1, true)], legal: phase === 'betting' ? { bet: { min: 10, max: 100 } } : { hit: true, stand: true, double: true } },
  };
}
export function hdView(phase = 'flop') {
  const showdown = phase === 'showdown';
  return {
    mode: 'holdem', phase, handNo: 12, omen: { id: 'wheel' }, turn: showdown ? null : 'you', deadline: Date.now() + 20000, dealerSeat: 2, pot: 340, currentBet: 40, minRaise: 40,
    log: ['Mano 12. Presagio: La Rueda.', 'El Cuervo Coronado pone la ciega pequeña (5).', 'Sor Medianoche pone la ciega grande (10).', 'Flop: 9♠ J♥ 3♦'],
    board: phase === 'preflop' ? [] : [C('9', 'S'), C('J', 'H'), C('3', 'D'), ...(phase === 'flop' ? [] : [C('Q', 'C'), C('A', 'D')])],
    players: [
      { id: 'you', name: 'Lluc', chips: 860, bet: 0, ether: 3, seat: 0, cards: [C('A', 'H'), C('K', 'H')], handName: showdown ? 'Pareja de ases' : null },
      { id: 'b1', name: 'La Viuda de Ceniza', chips: 640, bet: 40, ether: 2, seat: 1, bot: true, lastAction: 'raise 40', cards: showdown ? [C('Q', 'S'), C('Q', 'D')] : [null, null], handName: showdown ? 'Trío de damas' : null },
      { id: 'b2', name: 'El Barquero', chips: 1200, bet: 0, ether: 5, seat: 2, bot: true, folded: true, lastAction: 'fold', cards: [] },
      { id: 'b3', name: 'Madame Umbra', chips: 300, bet: 40, ether: 1, seat: 3, bot: true, allIn: false, lastAction: 'call', cards: [null, null] },
      { id: 'b4', name: 'El Cuervo Coronado', chips: 0, bet: 0, ether: 6, seat: 4, bot: true, allIn: true, cards: [null, null] },
      { id: 'b5', name: 'La Hilandera', chips: 980, bet: 40, ether: 0, seat: 5, bot: true, cards: [null, null] },
    ],
    winners: showdown ? [{ id: 'you', amount: 340, handName: 'Pareja de ases' }] : null,
    you: { id: 'you', ether: 3, cards: [C('A', 'H'), C('K', 'H')], arcana: [arc('hierophant', 1, 2), arc('death', 2, 3), arc('sun', 1, 5)], legal: showdown ? {} : { fold: true, check: false, call: 40, raise: { min: 80, max: 860 }, allin: 860 } },
  };
}

export async function mountFake(el, mode, q) {
  const art = await loadArt();
  const root = document.createElement('div');
  root.style.height = '100%';
  el.append(root);
  const ctx = { art, online: q.get('online') === '1', send: (a) => { console.log('send', a); return {}; }, chat: q.get('online') === '1' ? (t) => console.log('chat', t) : null, exit: () => console.log('exit') };
  const r = (mode === 'blackjack' ? createBlackjackRenderer : createHoldemRenderer)(root, ctx);
  const phase = q.get('phase') || (mode === 'blackjack' ? 'playing' : 'flop');
  r.render(mode === 'blackjack' ? bjView(phase) : hdView(phase));
  window.__r = r;
  return r;
}
