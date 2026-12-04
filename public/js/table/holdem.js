// Toorband Casino · mesa · renderer de Texas Hold'em (puro a partir de la View).
import { h, clamp, fmt, countTo, CardZone, chipStack, setStack } from './kit.js';
import { TableBase } from './base.js';
import { Dealer } from './figures.js';
import { music } from '../audio/music.js';

const PHASE = { waiting: 'A la espera', preflop: 'Pre-flop', flop: 'Flop', turn: 'Turn', river: 'River', showdown: 'Enseñar cartas' };

export class HoldemTable extends TableBase {
  constructor(root, ctx) {
    super(root, ctx, 'holdem');
  }

  buildCenter() {
    this.cart = new Dealer(this, { mode: 'hd' });
    this.dealerBox = h('div', { class: 'hd-dealer', title: 'El Cartomante' }, this.cart.el);
    this.phaseEl = h('div', { class: 'hd-phase' });
    this.boardEl = h('div', { class: 'hd-board' });
    this.board = new CardZone(this.boardEl, this.art, this, { slots: 5, order: 50, board: true });
    this.board2El = h('div', { class: 'hd-board hd-board2', hidden: true });
    this.board2 = new CardZone(this.board2El, this.art, this, { slots: 5, order: 60, board: true });
    this.potStack = chipStack(0);
    this.potN = h('b', { class: 'pot-n' }, '0');
    this.betLbl = h('span', { class: 'pot-bet' });
    this.potEl = h('div', { class: 'hd-pot' }, this.potStack, h('div', { class: 'pot-t' }, h('span', {}, 'Bote'), this.potN), this.betLbl);
    this.potStack.querySelector('.cs-n')?.remove();
    this.center.append(this.dealerBox, this.phaseEl, this.potEl, this.boardEl, this.board2El);
    this.pot = 0;
    this.betBase = new Map();
    this.invested = 0;
    this.shownHand = null;
  }

  renderCenter(view) {
    this.board.sync(view.board || [], { animate: !this.firstRender });
    const b2 = view.board2 || [];
    this.board2El.hidden = !b2.length;
    this.board2.sync(b2, { animate: !this.firstRender });
    this.center.classList.toggle('two-boards', !!b2.length);
    this.phaseEl.textContent = PHASE[view.phase] || '';
    this.setVision([...(view.you?.foresight || []), ...(view.peekCard ? [view.peekCard] : [])], view.you?.notes);
    const pot = view.pot || 0;
    if (pot !== this.pot) {
      if (this.firstRender || Math.abs(pot - this.pot) < 1) this.potN.textContent = fmt(pot);
      else countTo(this.potN, this.pot, pot, 600);
      this.pot = pot;
      setStack(this.potStack, pot);
      this.potStack.querySelector('.cs-n')?.remove();
    }
    this.potEl.classList.toggle('empty', !pot);
    const cb = view.currentBet || 0;
    this.betLbl.textContent = cb > 0 && view.phase !== 'showdown' ? `Apuesta ${fmt(cb)}` : '';
  }

  seatOpts(p, view) {
    const me = p.id === this.youId;
    let cards = p.cards || [];
    if (me && view.you?.cards?.length) cards = view.you.cards;
    const showdown = view.phase === 'showdown' || !!view.winners;
    const win = view.winners?.find((w) => w.id === p.id);
    let status = null;
    if (p.folded) status = { text: 'Retirado', cls: 'fold' };
    else if (p.allIn) status = { text: 'All-in', cls: 'allin' };
    else if (view.phase === 'waiting') status = { text: 'Espera', cls: 'wait' };
    return {
      cards: p.folded ? [] : cards,
      bet: p.bet,
      folded: !!p.folded,
      status,
      isDealer: view.dealerSeat != null && p.seat === view.dealerSeat,
      winner: !!win,
      handName: showdown && !p.folded ? (win?.handName || p.handName || '') : (me && !p.folded ? (view.you?.handName || p.handName || '') : ''),
    };
  }

  beforeNewHand() { this.invested = 0; this._lastBet = 0; }

  onView(view, prev, newHand) {
    const potEl = this.potEl;
    if (newHand) { this.betBase.clear(); this.shownHand = null; this.banner.hide(); }
    if (!this.firstRender && prev && prev.phase !== view.phase) {
      if (view.phase === 'preflop') this.cart.chat('deal', 0.7);
      else if (view.phase === 'flop' || view.phase === 'turn' || view.phase === 'river') this.cart.chat(view.phase, 0.6);
      else if (view.phase === 'showdown') this.cart.chat('show', 0.5);
    }
    const mePl = (view.players || []).find((p) => p.id === this.youId);
    // apuestas: sube → fichas al montón del asiento; baja a 0 → al bote
    for (const p of view.players || []) {
      const s = this.seatOf(p.id);
      if (!s) continue;
      const before = this.betBase.get(p.id) ?? 0;
      const now = p.bet || 0;
      if (!this.firstRender) {
        if (now > before) this.fly(s.stChips, s.betBox, now - before);
        else if (now < before && !view.winners) this.fly(s.betBox, potEl, before);
      }
      this.betBase.set(p.id, now);
      if (p.id === this.youId) {
        if (now > (this._lastBet || 0)) this.invested += now - (this._lastBet || 0);
        this._lastBet = now;
        if (typeof p.total === 'number') this.invested = Math.max(this.invested, p.total); // el motor lleva el total aportado
      }
      const pp = prev?.players?.find((x) => x.id === p.id);
      if (pp && !pp.allIn && p.allIn) s.say('¡All-in!', 3000);
    }
    // resultado: una vez por mano
    if (view.winners && view.winners.length && this.shownHand !== view.handNo && !this.firstRender) {
      this.shownHand = view.handNo;
      for (const w of view.winners) {
        const s = this.seatOf(w.id);
        if (!s) continue;
        this.fly(potEl, s.main, w.amount);
        s.floatNum('+' + fmt(w.amount), 'win');
      }
      const mine = view.winners.find((w) => w.id === this.youId);
      const best = view.winners[0];
      const hn = (mine || best)?.handName || '';
      if (mine) {
        const net = mine.amount - this.invested;
        if (net > 0) music.stinger('ganar');
        if (net > 0) this.banner.show({ kind: 'win', title: 'Ganas', amount: net, sub: hn ? `${hn}` : 'Todos se retiran' }, 4200);
        else this.banner.show({ kind: 'push', title: 'Empate', amount: null, sub: hn ? `Reparto de bote · ${hn}` : 'Reparto de bote' }, 3800);
      } else {
        const wn = this.seatOf(best.id)?.nm.textContent || 'Alguien';
        music.stinger('perder');
        this.banner.show({ kind: 'lose', title: 'Pierdes', amount: this.invested > 0 ? this.invested : null, sub: `${wn} gana ${fmt(best.amount)}${hn ? ' · ' + hn : ''}` }, 4200);
      }
      void mePl;
    }
    this.highlightHand(view);
  }

  /** Resalta la jugada: core = brillo dorado, used (kickers) sin cambio, el resto atenuado. Showdown: la(s) mano(s) ganadora(s). */
  highlightHand(view) {
    const core = new Set(), used = new Set();
    const add = (b) => { if (!b) return; for (const c of b.core || []) core.add(c.r + c.s); for (const c of b.used || []) used.add(c.r + c.s); };
    const sd = view.phase === 'showdown' && view.winners?.length;
    if (sd) view.winners.forEach((w) => add(w.best)); else add(view.you?.best);
    const on = used.size > 0;
    const hi = on && core.size === 1; // carta alta: solo un toque sutil
    const zones = [this.board, this.board2];
    for (const [id, s] of this.seats) if (sd || id === this.youId) zones.push(s.zone);
    for (const z of zones) {
      for (const el of z.els) {
        const k = el._key;
        const known = on && k && k !== '·';
        el.classList.toggle('hl-core', known && core.has(k) && !hi);
        el.classList.toggle('hl-hi', known && core.has(k) && hi);
        el.classList.toggle('hl-dim', known && !core.has(k) && !used.has(k));
      }
    }
    // al pasar de showdown a otra cosa, las cartas de rivales vuelven a su estado normal
    for (const [id, s] of this.seats) if (!(sd || id === this.youId)) for (const el of s.zone.els) el.classList.remove('hl-core', 'hl-hi', 'hl-dim');
  }


  /* ---------------------------------------------------------- controles */
  buildControls(host) {
    this.msg = h('div', { class: 'ctl-msg', role: 'status', 'aria-live': 'polite' });
    this.bFold = h('button', { class: 'btn big danger', type: 'button', onclick: () => this.act({ type: 'fold' }) }, 'Retirarse ', h('kbd', {}, 'F'));
    this.bCall = h('button', { class: 'btn big', type: 'button', onclick: () => this.callOrCheck() }, 'Pasar ', h('kbd', {}, 'C'));
    this.slider = h('input', { type: 'range', min: '1', max: '100', step: '1', value: '1', 'aria-label': 'Cuantía de la subida' });
    this.slider.addEventListener('input', () => this.setRaise(+this.slider.value));
    this.amount = h('div', { class: 'amount' }, '0');
    this.bHalf = h('button', { class: 'btn sm', type: 'button', onclick: () => this.setRaise(this.sizeRaise(0.5)) }, '½ bote');
    this.bPot = h('button', { class: 'btn sm', type: 'button', onclick: () => this.setRaise(this.sizeRaise(1)) }, 'Bote');
    this.bAll = h('button', { class: 'btn sm gold', type: 'button', onclick: () => this.act({ type: 'allin' }) }, 'All-in ', h('kbd', {}, 'A'));
    this.bRaise = h('button', { class: 'btn big primary', type: 'button', onclick: () => this.submitRaise() }, 'Subir ', h('kbd', {}, 'R'));
    this.raiseGrp = h('div', { class: 'grp raise' },
      h('div', { class: 'chiprow' }, this.bHalf, this.bPot, this.bAll),
      h('div', { class: 'tbl-sl' }, this.slider, this.amount), this.bRaise);
    this.row = h('div', { class: 'grp acts' }, this.bFold, this.bCall);
    host.append(this.msg, h('div', { class: 'hd-ctl' }, this.row, this.raiseGrp));
    this.rr = { min: 0, max: 0 };
    this.raise = 0;
  }
  callOrCheck() {
    const lg = this.view?.you?.legal || {};
    if (lg.check) return this.act({ type: 'check' });
    if (lg.call) return this.act({ type: 'call' });
  }
  sizeRaise(frac) {
    const v = this.view, lg = v.you.legal;
    const call = typeof lg.call === 'number' ? lg.call : 0;
    return Math.round((v.currentBet || 0) + (v.pot + call) * frac);
  }
  setRaise(v) {
    const { min, max } = this.rr;
    this.raise = clamp(Math.round(v), min, Math.max(min, max));
    this.slider.value = this.raise;
    this.amount.textContent = fmt(this.raise);
    this.bRaise.firstChild.textContent = this.raise >= max && max > 0 ? 'All-in ' : `Subir a ${fmt(this.raise)} `;
  }
  submitRaise() {
    const lg = this.view?.you?.legal;
    if (!lg?.raise) return;
    this.act({ type: 'raise', amount: clamp(this.raise, lg.raise.min, lg.raise.max) });
  }
  renderControls(view) {
    const you = view.you;
    const lg = you?.legal || {};
    const rr = lg.raise && typeof lg.raise === 'object' ? lg.raise : null;
    this.bFold.disabled = !lg.fold;
    const callN = typeof lg.call === 'number' ? lg.call : 0;
    this.bCall.disabled = !(lg.check || lg.call);
    this.bCall.firstChild.textContent = lg.check || !lg.call ? 'Pasar ' : `Igualar ${fmt(callN)} `;
    this.bCall.classList.toggle('pri', !!lg.call && !lg.check);
    this.bRaise.disabled = !rr;
    this.slider.disabled = !rr;
    this.bHalf.disabled = !rr;
    this.bPot.disabled = !rr;
    this.bAll.disabled = !(typeof lg.allin === 'number' ? lg.allin > 0 : !!lg.allin);
    if (rr) {
      const changed = rr.min !== this.rr.min || rr.max !== this.rr.max;
      this.rr = { min: rr.min, max: rr.max };
      this.slider.min = rr.min; this.slider.max = rr.max;
      this.setRaise(changed || this.raise < rr.min ? rr.min : this.raise);
    } else {
      this.rr = { min: 0, max: 0 };
      this.amount.textContent = '—';
      this.bRaise.firstChild.textContent = 'Subir ';
    }
    const myTurn = view.turn === this.youId;
    const any = lg.fold || lg.check || lg.call || rr || lg.allin;
    const me = (view.players || []).find((p) => p.id === this.youId);
    let t;
    if (myTurn && any) t = callN ? `Tu turno · ${fmt(callN)} para igualar` : 'Tu turno';
    else if (view.phase === 'showdown' || view.winners) t = 'Mano resuelta';
    else if (view.phase === 'waiting') t = 'Esperando la siguiente mano…';
    else if (me?.folded) t = 'Te has retirado · esperas la próxima mano';
    else if (me?.allIn) t = 'Estás all-in · la mesa decide';
    else if (me?.out) t = 'Esperas la próxima mano';
    else {
      const tp = (view.players || []).find((p) => p.id === view.turn);
      t = tp ? `Turno de ${tp.name}` : 'Espera tu turno';
    }
    this.msg.textContent = t;
    this.msg.classList.toggle('hot', !!(myTurn && any));
    this.root.classList.toggle('my-turn', !!(myTurn && any));
    this.root.classList.toggle('ctl-idle', !(myTurn && any)); // fuera de tu turno la barra se queda en un estado compacto (solo mensaje)
  }
  onKey(k, e) {
    if (!this.view?.you) return false;
    const click = (b) => { if (b && !b.disabled) { b.click(); return true; } return false; };
    switch (k) {
      case 'f': return click(this.bFold);
      case 'c': case ' ': if (k === ' ' && e.target?.tagName === 'BUTTON') return false; return click(this.bCall);
      case 'r': return click(this.bRaise);
      case 'a': return click(this.bAll);
      case 'arrowup': case 'arrowright': if (this.slider.disabled) return false; this.setRaise(this.raise + this.step()); return true;
      case 'arrowdown': case 'arrowleft': if (this.slider.disabled) return false; this.setRaise(this.raise - this.step()); return true;
      default: return false;
    }
  }
  step() { return Math.max(1, Math.round((this.view?.minRaise || 10) / 2)); }
}

export function createHoldemRenderer(root, ctx) {
  const t = new HoldemTable(root, ctx);
  return { render: (v) => t.render(v), events: (e) => t.onEvents(e), chat: (m) => t.panel.addChat(m), room: (r) => t.setRoom(r), toast: (m) => t.toast(m), wait: (m) => t.setWait(m), destroy: () => t.destroy(), table: t };
}
