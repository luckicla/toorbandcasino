// Toorband Casino · mesa · renderer de Blackjack (puro a partir de la View).
import { h, clamp, fmt, CardZone, centerOf } from './kit.js';
import { TableBase } from './base.js';
import { Dealer } from './figures.js';
import { Badge } from './parts.js';

const HAND_STATUS = { stand: 'Plantado', bust: 'Pasado', blackjack: '¡Blackjack!', playing: '', waiting: '' };

/** Insignia de total: «7/17» en blandas, 21 dorado, blackjack con destello, pasada tachada. */
export function totalSpec(total, { soft = false, status = '', cards = 0 } = {}) {
  if (typeof total !== 'number' || !cards) return null;
  const st = status === 'blackjack' ? 'bj' : status === 'bust' || total > 21 ? 'bust' : total === 21 ? 't21' : '';
  return { n: total, soft: !!soft && status !== 'stand' && st === '', st };
}

/** Límites de apuesta tolerantes a la forma de you.legal. */
export function betRange(legal, view) {
  if (!legal) return null;
  const b = legal.bet;
  if (!b) return null;
  let min = 0, max = 0;
  if (typeof b === 'object') { min = b.min ?? legal.minBet ?? 0; max = b.max ?? legal.maxBet ?? 0; }
  else { min = legal.min ?? legal.minBet ?? view?.config?.minBet ?? 10; max = legal.max ?? legal.maxBet ?? view?.config?.maxBet ?? min; }
  min = Math.max(1, Math.floor(min)); max = Math.max(min, Math.floor(max));
  return { min, max };
}
const on = (v) => !!v;

export class BlackjackTable extends TableBase {
  constructor(root, ctx) {
    super(root, ctx, 'blackjack');
  }

  buildCenter() {
    this.dealerEl = h('div', { class: 'bj-dealer', title: 'El Cartomante' });
    this.cart = new Dealer(this, { mode: 'bj' });
    this.dealerFig = this.cart.el;
    this.dealerTag = h('div', { class: 'dealer-tag' }, h('b', {}, 'El Cartomante'));
    this.dealerCardsEl = h('div', { class: 'bj-dealer-cards' });
    this.dealerBadge = new Badge('dealer');
    this.dealerCardsEl.append(this.dealerBadge.el);
    this.dealerZone = new CardZone(this.dealerCardsEl, this.art, this, { order: 99, badge: this.dealerBadge });
    this.caption = h('div', { class: 'bj-caption' });
    this.dealerEl.append(this.dealerFig, this.dealerTag);
    this.dealerEl.addEventListener('click', () => { if (this.dealerEl.classList.contains('targetable')) this.pickTarget('dealer'); });
    this.center.append(this.dealerEl, this.dealerCardsEl, this.caption);
    this.betBase = new Map();
    this.shownHand = null;
  }

  onTargets(ok) { this.dealerEl?.classList.toggle('targetable', !!ok && ok.has('dealer')); }

  renderCenter(view) {
    const d = view.dealer || { cards: [], total: null };
    this.dealerZone.sync(d.cards || [], { animate: !this.firstRender });
    this.dealerEl.classList.toggle('acting', view.phase === 'dealer');
    const dc = d.cards || [];
    if (dc.length) {
      const hidden = d.total == null || dc.some((c) => !c);
      const bjd = dc.length === 2 && d.total === 21;
      this.dealerBadge.set(hidden ? { n: null } : totalSpec(d.total, { soft: d.soft, status: bjd ? 'blackjack' : '', cards: dc.length }));
    } else this.dealerBadge.set(null);
    const pk = view.you?.peek;
    this.setVision([...(pk?.dealerHole ? [pk.dealerHole] : []), ...(pk?.next || []), ...(view.nextCard ? [view.nextCard] : [])], null);
    const turnP = (view.players || []).find((p) => p.id === view.turn);
    this.caption.textContent = this.captionFor(view, turnP);
    this.caption.dataset.phase = view.phase || '';
  }
  captionFor(view, turnP) {
    switch (view.phase) {
      case 'betting': return 'Haced vuestras apuestas';
      case 'playing': return turnP ? (turnP.id === this.youId ? 'Tu turno' : `Turno de ${turnP.name}`) : 'La mesa juega';
      case 'dealer': return 'La banca descubre su carta…';
      case 'settle': return 'Se cuentan las fichas';
      default: return '';
    }
  }

  seatOpts(p, view) {
    const hand = p.hand || {};
    const st = hand.status;
    let status = null;
    const nCards = (hand.cards || []).length;
    if (view.phase === 'betting') status = { text: p.bet > 0 ? 'Apuesta lista' : 'Apostando…', cls: 'wait' };
    else if (st && nCards) {
      const t = HAND_STATUS[st] ?? '';
      status = { text: [t, hand.doubled && st !== 'blackjack' ? '×2' : ''].filter(Boolean).join(' '), cls: st };
    }
    const delta = p.result?.delta;
    return {
      cards: hand.cards || [],
      bet: p.bet,
      status,
      badge: totalSpec(hand.total, { soft: hand.soft, status: st, cards: nCards }),
      busted: st === 'bust',
      winner: view.phase === 'settle' && typeof delta === 'number' && delta > 0,
      folded: !!p.out,
    };
  }

  onView(view, prev, newHand) {
    const dealerEl = this.dealerFig;
    if (newHand) { this.betBase.clear(); this.shownHand = null; this.banner.hide(); }
    if (!this.firstRender && prev && view.phase === 'playing' && prev.phase !== 'playing') this.cart.chat('deal', 0.7);
    for (const p of view.players || []) {
      const s = this.seatOf(p.id);
      if (!s) continue;
      const before = this.betBase.get(p.id) ?? 0;
      if ((p.bet || 0) > before && !this.firstRender) this.fly(s.stChips, s.betBox, p.bet - before);
      this.betBase.set(p.id, p.bet || 0);
      // pasarse: sacudida
      const pp = prev?.players?.find((x) => x.id === p.id);
      if (pp && pp.hand?.status !== 'bust' && p.hand?.status === 'bust') { s.el.classList.remove('shake'); void s.el.offsetWidth; s.el.classList.add('shake'); if (!this.firstRender) setTimeout(() => this.cart.react('bust', Math.random() < 0.55 ? undefined : false), 700); }
      if (pp && pp.hand?.status !== 'blackjack' && p.hand?.status === 'blackjack') { s.say('¡Blackjack!', 3000); if (!this.firstRender) setTimeout(() => this.cart.react('bj'), 800); }
    }
    // liquidación: una vez por mano
    const settled = view.phase === 'settle' && (view.players || []).some((p) => p.result);
    if (settled && this.shownHand !== view.handNo && !this.firstRender) {
      this.shownHand = view.handNo;
      for (const p of view.players) {
        const s = this.seatOf(p.id);
        const d = p.result?.delta;
        if (!s || typeof d !== 'number') continue;
        if (d > 0) { this.fly(dealerEl, s.main, d); s.floatNum('+' + fmt(d), 'win'); }
        else if (d < 0) { this.fly(s.betBox, dealerEl, -d); s.floatNum('−' + fmt(-d), 'lose'); }
        else s.floatNum('±0', 'push');
      }
      const net = view.players.reduce((a, p) => a + (typeof p.result?.delta === 'number' ? p.result.delta : 0), 0);
      setTimeout(() => { if (net < 0) this.cart.react('win', Math.random() < 0.6 ? undefined : false); else if (net > 0) this.cart.react('lose', Math.random() < 0.5 ? undefined : false); }, 900);
      const me = view.players.find((p) => p.id === this.youId);
      const d = me?.result?.delta;
      if (typeof d === 'number') {
        const bj = me.hand?.status === 'blackjack';
        if (bj && d > 0) import('../audio/sfx.js').then((m) => m.sfx?.play?.('blackjack')).catch(() => {});
        const bust = me.hand?.status === 'bust';
        if (d > 0) this.banner.show({ kind: 'win', title: bj ? '¡Blackjack!' : 'Ganas', amount: d, sub: bj ? 'Veintiuna al primer aliento' : 'La banca paga' });
        else if (d < 0) this.banner.show({ kind: 'lose', title: bust ? 'Te pasas' : 'Pierdes', amount: -d, sub: bust ? 'Más de veintiuno' : 'La banca se lleva tus fichas' });
        else this.banner.show({ kind: 'push', title: 'Empate', amount: null, sub: 'Recuperas tu apuesta' });
      }
    }
  }

  /* ---------------------------------------------------------- controles */
  buildControls(host) {
    this.msg = h('div', { class: 'ctl-msg', role: 'status', 'aria-live': 'polite' });
    // apuesta
    this.chipBtns = [1, 2, 5].map((k) => h('button', { class: 'chipbtn', type: 'button', onclick: () => this.setBet(this.rng.min * k) }, h('i', { class: 'chip t' + (k === 1 ? 0 : k === 2 ? 1 : 2) }), h('b', {}, k + '×')));
    this.maxBtn = h('button', { class: 'chipbtn', type: 'button', onclick: () => this.setBet(this.rng.max) }, h('i', { class: 'chip t3' }), h('b', {}, 'Máx'));
    this.slider = h('input', { type: 'range', min: '1', max: '100', step: '1', value: '10', 'aria-label': 'Cuantía de la apuesta' });
    this.slider.addEventListener('input', () => this.setBet(+this.slider.value));
    this.amount = h('div', { class: 'amount' }, '0');
    this.btnBet = h('button', { class: 'btn primary big', type: 'button' }, 'Apostar ', h('kbd', {}, '↵'));
    this.btnBet.onclick = () => this.submitBet();
    this.betGrp = h('div', { class: 'grp bet' },
      h('div', { class: 'chiprow' }, ...this.chipBtns, this.maxBtn),
      h('div', { class: 'tbl-sl' }, this.slider, this.amount), this.btnBet);
    // acciones
    this.bHit = h('button', { class: 'btn big', type: 'button', onclick: () => this.act({ type: 'hit' }) }, 'Pedir ', h('kbd', {}, 'H'));
    this.bStand = h('button', { class: 'btn big', type: 'button', onclick: () => this.act({ type: 'stand' }) }, 'Plantarse ', h('kbd', {}, 'S'));
    this.bDouble = h('button', { class: 'btn big gold', type: 'button', onclick: () => this.act({ type: 'double' }) }, 'Doblar ', h('kbd', {}, 'D'));
    this.actGrp = h('div', { class: 'grp acts' }, this.bHit, this.bStand, this.bDouble);
    host.append(this.msg, this.betGrp, this.actGrp);
    this.rng = { min: 10, max: 100 };
    this.bet = 10;
  }
  setBet(v) {
    const { min, max } = this.rng;
    this.bet = clamp(Math.round(v), min, max);
    this.slider.value = this.bet;
    this.amount.textContent = fmt(this.bet);
    this.btnBet.firstChild.textContent = `Apostar ${fmt(this.bet)} `;
    this.chipBtns.forEach((b, i) => b.classList.toggle('sel', this.bet === Math.min(max, min * [1, 2, 5][i])));
    this.maxBtn.classList.toggle('sel', this.bet === max);
  }
  submitBet() {
    const r = betRange(this.view?.you?.legal, this.view);
    if (!r) return;
    this.act({ type: 'bet', amount: clamp(this.bet, r.min, r.max) });
  }
  renderControls(view) {
    const you = view.you;
    const lg = you?.legal || {};
    const r = betRange(lg, view);
    this.betGrp.hidden = !r;
    this.actGrp.hidden = !!r;
    if (r) {
      const changed = r.min !== this.rng.min || r.max !== this.rng.max;
      this.rng = r;
      this.slider.min = r.min; this.slider.max = r.max;
      this.chipBtns.forEach((b, i) => { b.disabled = r.min * [1, 2, 5][i] > r.max; });
      if (changed || !this._betInit) { this._betInit = true; this.setBet(this.bet < r.min || this.bet > r.max ? r.min : this.bet); }
      else this.setBet(this.bet);
      const poor = (you.chips ?? Infinity) < r.min;
      this.btnBet.disabled = poor;
    }
    this.bHit.disabled = !on(lg.hit);
    this.bStand.disabled = !on(lg.stand);
    this.bDouble.disabled = !on(lg.double);
    const myTurn = view.turn === this.youId;
    const anyLegal = r || on(lg.hit) || on(lg.stand) || on(lg.double);
    const me = (view.players || []).find((p) => p.id === this.youId);
    const st = me?.hand?.status;
    let t = '';
    if (r) t = 'Haz tu apuesta';
    else if (myTurn && anyLegal) t = 'Tu turno';
    else if (view.phase === 'settle') t = 'Mano resuelta';
    else if (view.phase === 'betting') t = 'Esperando las apuestas…';
    else if (view.phase === 'dealer') t = 'Juega la banca';
    else if (st === 'stand') t = 'Te plantas · juegan los demás';
    else if (st === 'bust') t = 'Te pasas · esperas a la banca';
    else if (st === 'blackjack') t = '¡Blackjack! · esperas a la banca';
    else t = 'Espera tu turno';
    this.msg.textContent = t;
    this.msg.classList.toggle('hot', !!anyLegal && (myTurn || !!r));
    this.root.classList.toggle('my-turn', !!anyLegal && (myTurn || !!r));
    this.root.classList.toggle('ctl-idle', !(anyLegal && (myTurn || !!r))); // sin turno: solo el mensaje, compacto
  }

  onKey(k, e) {
    if (!this.view?.you) return false;
    const lg = this.view.you.legal || {};
    const click = (b) => { if (b && !b.disabled && !b.closest('[hidden]')) { b.click(); return true; } return false; };
    switch (k) {
      case 'h': return click(this.bHit);
      case 's': return click(this.bStand);
      case 'd': return click(this.bDouble);
      case 'b': case 'enter': if (e.target?.tagName === 'BUTTON') return false; return click(this.btnBet);
      case 'arrowup': case 'arrowright': if (this.betGrp.hidden) return false; this.setBet(this.bet + Math.max(1, Math.round(this.rng.min / 2))); return true;
      case 'arrowdown': case 'arrowleft': if (this.betGrp.hidden) return false; this.setBet(this.bet - Math.max(1, Math.round(this.rng.min / 2))); return true;
      default: void lg; return false;
    }
  }
}

export function createBlackjackRenderer(root, ctx) {
  const t = new BlackjackTable(root, ctx);
  return { render: (v) => t.render(v), events: (e) => t.onEvents(e), chat: (m) => t.panel.addChat(m), room: (r) => t.setRoom(r), toast: (m) => t.toast(m), wait: (m) => t.setWait(m), destroy: () => t.destroy(), table: t };
}
export { centerOf };
