// Toorband Casino · mesa · piezas de interfaz: asiento, presagio, tirada (abanico + invocación), panel, aviso.
import { decorateSeat } from '../cosmeticsart.js';
import { richInto } from '../arcanarich.js';
import { h, clamp, fmt, countTo, avatarNode, chipStack, setStack, CardZone, centerOf, cardEl, cardKey, reduced, SVGNS } from './kit.js';

const RR = 44; // radio del anillo en el viewBox (100); el tamaño real lo fija el CSS para quedar fuera del avatar
const RING = 2 * Math.PI * RR;
const GOLD = '#f0d283', CRIM = '#d3405a';

const REST_BY_LEVEL = [3, 2, 1]; // manos que descansa un arcano tras usarlo (nivel I, II, III): igual que shared/arcana.js
const restTxt = (n) => `${n} ${n === 1 ? 'mano' : 'manos'}`;
const MARKS = { noDouble: 'Sin doblar', mustReach: 'Debe llegar', hitLimit: 'Cartas limitadas', surrendered: 'Rendido' };
const ACT = { fold: 'Se retira', check: 'Pasa', call: 'Iguala', raise: 'Sube', allin: 'All-in', hit: 'Pide', stand: 'Se planta', double: 'Dobla', bet: 'Apuesta', arcana: 'Invoca' };
export function fmtAction(a, art) {
  if (!a) return '';
  if (typeof a === 'string') {
    const m = a.trim().match(/^([a-z]+)\s*[: ]?\s*(\d+)?$/i);
    if (m && ACT[m[1].toLowerCase()]) return ACT[m[1].toLowerCase()] + (m[2] ? ' ' + fmt(m[2]) : '');
    return a;
  }
  if (typeof a === 'object') {
    const t = String(a.type || a.action || '').toLowerCase();
    const base = ACT[t] || a.text || '';
    if (t === 'arcana' && a.id && art) return 'Invoca ' + art.name(a.id);
    const amt = a.amount ?? a.total;
    return base + (amt ? ' ' + fmt(amt) : '');
  }
  return '';
}

/* ============================================================ INSIGNIA DE TOTAL */
/**
 * Insignia junto a una mano. spec: null | { n:number|null, soft, st:''|'t21'|'bj'|'bust' } (blackjack; n null → «?")
 *                                  | { text } (hold'em: nombre de la mejor jugada).
 * El número sube contando; los cambios se aplazan hasta que aterriza la carta (holdUntil).
 */
export class Badge {
  constructor(cls = '') {
    this.el = h('div', { class: 'tot ' + cls, hidden: true });
    this.n = h('b', { class: 'tot-n' });
    this.spark = h('i', { class: 'tot-spark' });
    this.el.append(this.spark, this.n);
    this.cur = null; this.want = null; this.hold = 0; this.queued = false;
  }
  holdUntil(t) { this.hold = Math.max(this.hold, t); }
  set(spec) {
    const key = spec ? JSON.stringify(spec) : '';
    if (key === this._wk) return;
    this._wk = key; this.want = spec;
    if (!spec) { this.hold = 0; clearTimeout(this._to); this.queued = false; this.apply(null); return; }
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => this.commit()); // tras flushDeals: ya sabemos cuándo aterriza la carta
  }
  commit() {
    this.queued = false;
    clearTimeout(this._to);
    const wait = this.hold - performance.now();
    if (wait > 16 && this.want) this._to = setTimeout(() => { this.apply(this.want); }, wait);
    else this.apply(this.want);
  }
  apply(spec) {
    const el = this.el;
    if (!spec) { el.hidden = true; this.cur = null; el.className = el.className.replace(/\b(st-\w+|wide)\b/g, '').trim(); cancelAnimationFrame(this.n._cnt); return; }
    const was = this.cur;
    el.hidden = false;
    const wide = spec.text != null;
    el.classList.toggle('wide', wide);
    for (const c of ['t21', 'bj', 'bust', 'hid']) el.classList.toggle('st-' + c, !wide && (spec.n == null ? c === 'hid' : spec.st === c));
    if (wide) {
      cancelAnimationFrame(this.n._cnt);
      this.n.textContent = spec.text;
      if (!was || was.text !== spec.text) this.pop();
    } else if (spec.n == null) {
      cancelAnimationFrame(this.n._cnt);
      this.n.textContent = '?';
      if (!was || was.n != null) this.pop();
    } else {
      const f = (v) => { const x = Math.round(v); return spec.soft && x > 11 && x < 21 ? `${x - 10}/${x}` : String(x); };
      if (was && typeof was.n === 'number' && was.n !== spec.n && !reduced()) {
        countTo(this.n, was.n, spec.n, 520, f);
        this.pop();
      } else {
        cancelAnimationFrame(this.n._cnt);
        this.n.textContent = f(spec.n);
        if (!was || was.n == null || was.text != null) this.pop();
      }
      if ((spec.st === 'bj' || spec.st === 't21') && (!was || was.st !== spec.st)) this.flare();
    }
    this.cur = spec;
    this.el.title = wide ? spec.text : spec.n == null ? 'Carta oculta' : `Total ${spec.soft ? (spec.n - 10) + ' o ' : ''}${spec.n}`;
  }
  pop() {
    if (reduced()) return;
    this.el.animate([{ transform: 'var(--bt) scale(.6)', opacity: 0.2 }, { transform: 'var(--bt) scale(1.22)', opacity: 1, offset: 0.55 }, { transform: 'var(--bt) scale(1)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.3,1.4,.5,1)' });
  }
  flare() {
    if (reduced()) return;
    this.spark.animate([{ transform: 'translate(-50%,-50%) scale(.2) rotate(0deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.5) rotate(60deg)', opacity: 1, offset: 0.35 }, { transform: 'translate(-50%,-50%) scale(2.4) rotate(140deg)', opacity: 0 }], { duration: 900, easing: 'ease-out' });
  }
  destroy() { clearTimeout(this._to); cancelAnimationFrame(this.n._cnt); }
}

/* ============================================================ ASIENTO */
export class Seat {
  constructor(table, p, isYou) {
    this.t = table; this.id = p.id; this.isYou = isYou;
    this.chips = null;
    const el = (this.el = h('div', { class: 'seat' + (isYou ? ' you' : ''), 'data-id': p.id }));
    this.cardsBox = h('div', { class: 'seat-cards' });
    this.betBox = h('div', { class: 'seat-bet' });
    this.bet = chipStack(0);
    this.betBox.append(this.bet);
    this.badge = new Badge(isYou ? 'you' : '');
    this.cardsBox.append(this.badge.el);
    this.zone = new CardZone(this.cardsBox, table.art, table, { order: 1, badge: this.badge });
    this.ring = document.createElementNS(SVGNS, 'svg');
    this.ring.setAttribute('viewBox', '0 0 100 100');
    this.ring.setAttribute('class', 'ring');
    // Anillo POR FUERA del avatar. Trazo antihorario desde las 12h: al recortarse su final, lo consumido crece en sentido horario desde arriba.
    this.ring.innerHTML = `<circle class="ring-bg" cx="50" cy="50" r="${RR}"/><g transform="rotate(-90 50 50) translate(0 100) scale(1 -1)"><circle class="ring-gl" cx="50" cy="50" r="${RR}" stroke-dasharray="${RING}" stroke-dashoffset="0"/><circle class="ring-fg" cx="50" cy="50" r="${RR}" stroke-dasharray="${RING}" stroke-dashoffset="0"/></g>`;
    this.fg = this.ring.querySelector('.ring-fg');
    this.gl = this.ring.querySelector('.ring-gl');
    this.avBox = h('div', { class: 'av' });
    this.btnD = h('span', { class: 'btn-d', title: 'Dealer' }, 'D');
    this.nm = h('div', { class: 'nm' });
    this.chipsN = h('span', { class: 'n' }, '0');
    this.stChips = h('div', { class: 'st-chips' }, h('i', { class: 'chip t1' }), this.chipsN);
    this.status = h('div', { class: 'status' });
    this.bubble = h('div', { class: 'bubble' });
    this.marks = h('div', { class: 'marks' });
    this.main = h('div', { class: 'seat-main' }, this.avBox, this.nm, h('div', { class: 'st-row' }, this.stChips), this.status, this.marks);
    el.append(this.cardsBox, this.betBox, this.main, this.bubble);
    el.addEventListener('click', () => { if (el.classList.contains('targetable')) table.pickTarget(this.id); });
    this.setAvatar(p);
  }
  setAvatar(p) {
    this._p = p;
    const cos = p.cosmetics || this.t.roomCos?.get(String(p.id)) || null, c = cos || {};
    const k = (p.avatarUrl || '') + '|' + p.name + '|' + (c.frame || '') + '|' + (c.portrait || '');
    if (k === this._avk) return;
    this._avk = k;
    this.avBox.textContent = '';
    this.avBox.append(this.ring, avatarNode(p), this.btnD);
    decorateSeat(this.avBox, cos);   // retrato exclusivo y marco (si los lleva); el anillo del temporizador va por fuera
  }
  refreshCosmetics() { if (this._p) this.setAvatar(this._p); }
  place(pos) {
    const s = this.el.style;
    s.left = pos.x + '%'; s.top = pos.y + '%';
    s.setProperty('--dx', pos.dx); s.setProperty('--dy', pos.dy);
    s.zIndex = Math.round(pos.y);
    this.el.dataset.side = Math.abs(pos.dx) > 0.55 ? 'side' : pos.dy > 0 ? 'top' : 'bot';
    this.el.dataset.sx = pos.dx < -0.55 ? 'r' : 'c'; // asientos de la derecha: su insignia va al lado exterior (izquierdo) de las cartas
  }
  update(p, view, o = {}) {
    this.setAvatar(p);
    const el = this.el;
    if (this.nm.textContent !== p.name) this.nm.textContent = p.name || '';
    if (this.chips !== p.chips) {
      if (this.chips == null || Math.abs(p.chips - this.chips) < 1) this.chipsN.textContent = fmt(p.chips);
      else countTo(this.chipsN, this.chips, p.chips, 700);
      this.chips = p.chips;
    }
    setStack(this.bet, o.bet ?? p.bet ?? 0);
    this.betBox.classList.toggle('on', (o.bet ?? p.bet ?? 0) > 0);
    el.classList.toggle('bot', !!p.bot);
    el.classList.toggle('folded', !!o.folded);
    el.classList.toggle('allin', !!p.allIn);
    el.classList.toggle('dealer', !!o.isDealer);
    el.classList.toggle('winner', !!o.winner);
    el.classList.toggle('busted', !!o.busted);
    this.status.textContent = o.status?.text || '';
    this.status.dataset.k = o.status?.cls || '';
    const mk = (p.marks || []).join(',');
    if (mk !== this._mk) {
      this._mk = mk;
      this.marks.textContent = '';
      for (const m of p.marks || []) this.marks.append(h('i', { class: 'mark', title: MARKS[m] || m }, MARKS[m] || m));
    }
    this.badge.set((o.cards || []).length ? (o.badge ?? (o.handName ? { text: o.handName } : null)) : null);
    this.zone.sync(o.cards || [], { animate: !o.noAnim, ash: !o.folded });
    this.cardsBox.dataset.n = (o.cards || []).length;
    // burbuja de acción
    const la = fmtAction(p.lastAction, this.t.art);
    const key = view.handNo + '|' + la;
    if (la && key !== this._bk) {
      this._bk = key;
      if (!this.t.firstRender) this.say(la);
    } else if (!la) this._bk = null;
  }
  say(text, ms = 2600) {
    this.bubble.textContent = text;
    this.bubble.classList.remove('on'); void this.bubble.offsetWidth; this.bubble.classList.add('on');
    clearTimeout(this._bt);
    this._bt = setTimeout(() => this.bubble.classList.remove('on'), ms);
  }
  setTurn(on, deadline, total) {
    const key = on ? deadline + ':' + total : '';
    this.el.classList.toggle('turn', !!on);
    if (key === this._tkey) return;
    this._tkey = key;
    clearTimeout(this._urg);
    this.anim?.cancel(); this.anim2?.cancel();
    this.anim = this.anim2 = null;
    this.el.classList.remove('urgent');
    if (!on || !deadline) return;
    const left = Math.max(1, deadline - Date.now());
    const f = clamp(left / Math.max(total, 1), 0, 1);
    const s0 = RING * (1 - f);
    // dorado → carmesí en los últimos 5 s (suave, ~1,2 s de fundido); solo atributos SVG, un círculo
    const at = (o) => ({ offset: o, strokeDashoffset: s0 + (RING - s0) * o });
    const kf = [];
    if (left > 5000) {
      const a = (left - 5000) / left, b = Math.min(0.999, (left - 3800) / left);
      kf.push({ ...at(0), stroke: GOLD }, { ...at(a), stroke: GOLD }, { ...at(b), stroke: CRIM }, { ...at(1), stroke: CRIM });
    } else kf.push({ ...at(0), stroke: CRIM }, { ...at(1), stroke: CRIM });
    const o = { duration: left, easing: 'linear', fill: 'forwards' };
    this.anim = this.fg.animate(kf, o);
    this.anim2 = this.gl.animate(kf, o);
    if (left > 5000) this._urg = setTimeout(() => this.el.classList.add('urgent'), left - 5000);
    else this.el.classList.add('urgent');
  }
  setTarget(on) { this.el.classList.toggle('targetable', !!on); }
  floatNum(text, cls) {
    const f = h('div', { class: 'floatnum ' + cls }, text);
    this.el.append(f);
    setTimeout(() => f.remove(), 2600);
  }
  destroy() { this.badge?.destroy(); clearTimeout(this._bt); clearTimeout(this._urg); this.anim?.cancel(); this.anim2?.cancel(); this.el.remove(); }
}

/* ============================================================ PRESAGIO */
export class Omen {
  constructor(table, host) {
    this.t = table;
    this.el = h('div', { class: 'omen none' });
    this.card = h('div', { class: 'omen-card' });
    this.inner = h('div', { class: 'oc-in' });
    this.face = h('div', { class: 'oc-face' });
    this.back = h('div', { class: 'oc-back', html: table.art.back() });
    this.inner.append(this.face, this.back);
    this.card.append(this.inner);
    this.k = h('div', { class: 'omen-k' }, 'Presagio');
    this.n = h('div', { class: 'omen-n' });
    this.x = h('div', { class: 'omen-t' });
    this.cap = h('div', { class: 'omen-cap' }, this.k, this.n, this.x);
    this.el.append(this.card, this.cap);
    this.el.tabIndex = 0;
    this.el.addEventListener('click', () => this.el.classList.toggle('peek'));
    host.append(this.el);
    this.id = null; this.hand = null;
  }
  update(omen, handNo, phase) {
    const id = omen?.id || null;
    if (!id) { this.id = null; this.hand = handNo; this.el.className = 'omen none'; clearTimeout(this._t); return; }
    const changed = id !== this.id || handNo !== this.hand;
    if (!changed) return;
    this.id = id; this.hand = handNo;
    const def = this.t.art.BY_ID[id];
    this.face.innerHTML = this.t.art.arcana(id);
    this.n.textContent = def?.name || id;
    this.x.textContent = omen.text || this.t.art.omen(id, this.t.mode) || def?.omen?.text || '';
    clearTimeout(this._t);
    const fresh = ['betting', 'preflop', 'waiting'].includes(phase);
    if (this.t.firstRender && !fresh) { this.el.className = 'omen mini'; return; }
    this.el.className = 'omen reveal';
    import('../audio/sfx.js').then((m) => m.sfx?.play?.('presagio')).catch(() => {});
    void this.el.offsetWidth;
    this._t = setTimeout(() => { this.el.classList.remove('reveal'); this.el.classList.add('mini'); }, 4200);
  }
  destroy() { clearTimeout(this._t); }
}

/* ============================================================== TIRADA */
/** ¿Hace falta elegir objetivo? Invertido siempre; derecho si el texto habla de un rival / la banca / «eliges». */
export function needsTarget(def, ori, text) {
  const t = def?.target ?? def?.targets;
  if (t && typeof t === 'object' && ori in t) return !!t[ori];
  if (ori === 'reversed') return true;
  const x = String(text || '');
  if (/todos (los )?rivales|toda la mesa|cada rival|todos los jugadores/i.test(x)) return false;
  return /\b(rival|rivales|banca|eliges|elige|a tu elecci[oó]n)\b/i.test(x);
}

export class Tirada {
  constructor(table, host) {
    this.t = table;
    this.el = h('div', { class: 'tirada' });
    this.label = h('div', { class: 'tir-label' }, h('span', {}, 'La Tirada'));
    this.note = h('span', { class: 'tir-note' });
    this.label.append(this.note);
    this.fan = h('div', { class: 'fan' });
    this.vision = h('div', { class: 'vision', hidden: true }, h('span', {}, 'Visión'), (this.visionCards = h('div', { class: 'vc' })));
    this.el.append(this.label, this.fan, this.vision);
    host.append(this.el);
    this.cards = [];
  }
  update(you) {
    const list = you?.arcana || [];
    const left = you?.legal?.arcanaLeft;
    const note = !list.length || typeof left !== 'number' ? '' : left > 0 ? (left === 1 ? '1 arcano por mano' : `hasta ${left} arcanos por mano`) : 'Ya invocaste esta mano';
    if (this.note.textContent !== note) this.note.textContent = note;
    this.el.classList.toggle('empty', !list.length);
    while (this.cards.length > list.length) this.cards.pop().el.remove();
    list.forEach((a, i) => {
      let c = this.cards[i];
      const def = this.t.art.BY_ID[a.id];
      if (!c) {
        const el = h('button', { class: 'fc', type: 'button' });
        const art = h('div', { class: 'fc-art' });
        const state = h('div', { class: 'fc-state' });
        const lv = h('div', { class: 'fc-lv' });
        const used = h('div', { class: 'fc-used' }, h('span', {}));
        const key = h('div', { class: 'fc-key' }, String(i + 1));
        el.append(art, state, lv, used, key);
        el.addEventListener('click', () => this.t.openInvoke(i));
        this.fan.append(el);
        c = this.cards[i] = { el, art, state, lv, used, id: null };
      }
      if (c.id !== a.id) { c.id = a.id; c.art.innerHTML = this.t.art.arcana(a.id); }
      const rest = Math.max(0, a.rest | 0);
      const legalOk = this.t.arcanaAllowed(a.id);
      const ready = !rest && legalOk;
      c.el.style.setProperty('--i', i);
      c.el.style.setProperty('--n', list.length);
      c.el.classList.toggle('rest', rest > 0);
      c.el.classList.toggle('locked', !rest && !legalOk);
      c.el.classList.toggle('ready', ready);
      c.state.textContent = rest ? '' : 'Lista';
      const ust = c.used.firstChild;
      const utxt = rest ? `Descansa ${rest}` : '';
      if (ust.textContent !== utxt) ust.textContent = utxt;
      c.lv.textContent = ['I', 'II', 'III'][clamp((a.level || 1) - 1, 0, 2)];
      c.el.title = `${def?.name || a.id} · nivel ${a.level || 1} · ${rest ? `descansa ${restTxt(rest)}` : 'lista'}`;
      c.el.setAttribute('aria-label', c.el.title);
      c.el.disabled = false;
    });
  }
  setVision(cards, notes) {
    cards = (cards || []).filter((c) => c !== undefined);
    const key = cards.map(cardKey).join(',') + '|' + (notes || []).join('/');
    if (key === this._vk) return;
    this._vk = key;
    this.vision.hidden = !cards.length;
    this.visionCards.textContent = '';
    for (const c of cards) this.visionCards.append(cardEl(c, this.t.art));
    this.vision.title = (notes || []).join('\n') || 'Cartas que solo tú conoces';
  }
  el_of(i) { return this.cards[i]?.el; }
}

/* Ventana de invocación: derecho / invertido. */
export class InvokeModal {
  constructor(table) {
    this.t = table; this.open = false; this.ori = 'upright';
    this.back = h('div', { class: 'modal-back', hidden: true });
    this.card = h('div', { class: 'inv-card' });
    this.cardIn = h('div', { class: 'inv-card-in' });
    this.card.append(this.cardIn);
    this.title = h('div', { class: 'inv-title' });
    this.sub = h('div', { class: 'inv-sub' });
    this.optU = h('button', { class: 'opt up', type: 'button' });
    this.optR = h('button', { class: 'opt rev', type: 'button' });
    this.optU.onclick = () => this.pick('upright');
    this.optR.onclick = () => this.pick('reversed');
    this.hint = h('div', { class: 'inv-hint' });
    this.ok = h('button', { class: 'btn primary', type: 'button' }, 'Invocar');
    this.no = h('button', { class: 'btn', type: 'button' }, 'Cancelar');
    this.ok.onclick = () => this.confirm();
    this.no.onclick = () => this.close();
    const box = h('div', { class: 'invoke', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'inv-left' }, this.card, this.title, this.sub),
      h('div', { class: 'inv-right' },
        h('div', { class: 'inv-opts' }, this.optU, this.optR), this.hint,
        h('div', { class: 'inv-actions' }, this.no, this.ok)));
    this.back.append(box);
    this.back.addEventListener('mousedown', (e) => { if (e.target === this.back) this.close(); });
    table.root.append(this.back);
  }
  show(index) {
    const a = this.t.view?.you?.arcana?.[index];
    if (!a) return;
    this.index = index; this.a = a;
    const def = this.t.art.BY_ID[a.id];
    const mode = this.t.mode;
    this.def = def;
    this.cardIn.innerHTML = this.t.art.arcana(a.id);
    this.title.textContent = def?.name || a.id;
    const lvl = clamp((a.level || 1), 1, 3);
    this.sub.textContent = `Nivel ${['I', 'II', 'III'][lvl - 1]} · tras usarla descansa ${restTxt(REST_BY_LEVEL[lvl - 1])}`;
    const mk = (btn, ttl, ori) => {
      btn.textContent = '';
      const tx = this.t.art.text(a.id, mode, ori, a.level || 1);
      btn.append(h('span', { class: 'opt-t' }, ttl), richInto(h('span', { class: 'opt-x' }), tx || '—'));
      if (needsTarget(def, ori, tx)) btn.append(h('span', { class: 'opt-tg' }, 'Elige objetivo: asiento' + (mode === 'blackjack' ? ' o banca' : '')));
    };
    mk(this.optU, 'Derecho', 'upright');
    mk(this.optR, 'Invertido', 'reversed');
    const you = this.t.view.you;
    const rest = Math.max(0, a.rest | 0);
    this.canPay = !rest; // «puede pagar» = no está descansando
    this.okU = this.canPay && this.t.orientOk(a.id, 'upright');
    this.okR = this.canPay && this.t.orientOk(a.id, 'reversed');
    this.optU.classList.toggle('off', !this.okU);
    this.optR.classList.toggle('off', !this.okR);
    this.canUse = this.okU || this.okR;
    const myTurn = this.t.view.turn === you.id;
    const left = you.legal?.arcanaLeft;
    this.hint.textContent = rest ? `Descansa ${restTxt(rest)} más.`
      : left === 0 ? 'Ya has invocado un arcano esta mano.'
      : !this.canUse ? (myTurn ? 'Ahora mismo este arcano no tiene efecto posible.' : 'Solo puedes invocar en tu turno.') : '';
    this.pick(this.okU || !this.okR ? 'upright' : 'reversed');
    this.back.hidden = false;
    this.open = true;
    requestAnimationFrame(() => { this.back.classList.add('on'); (this.canUse ? this.ok : this.no).focus({ preventScroll: true }); });
  }
  pick(ori) {
    this.ori = ori;
    this.ok.disabled = !(ori === 'upright' ? this.okU : this.okR);
    this.optU.classList.toggle('sel', ori === 'upright');
    this.optR.classList.toggle('sel', ori === 'reversed');
    this.card.classList.toggle('flipped', ori === 'reversed');
    this.back.dataset.ori = ori;
  }
  confirm() {
    if (!(this.ori === 'upright' ? this.okU : this.okR)) return;
    const { index, ori } = this;
    this.close(true);
    this.t.chooseInvoke(index, ori);
  }
  close(silent) {
    if (!this.open) return;
    this.open = false;
    this.back.classList.remove('on');
    setTimeout(() => { if (!this.open) this.back.hidden = true; }, 220);
    if (!silent) this.t.root.focus?.({ preventScroll: true });
  }
}

/* ===================================================== EFECTO DE INVOCACIÓN */
function runeRing(color) {
  const rnd = (a, b) => a + Math.random() * (b - a);
  let g = '';
  const N = 16;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 360;
    let d = 'M0 -9V9';
    const k = 1 + Math.floor(Math.random() * 3);
    for (let j = 0; j < k; j++) {
      const y = rnd(-8, 4), dir = Math.random() < 0.5 ? -1 : 1;
      d += `M0 ${y.toFixed(1)}l${(dir * rnd(4, 8)).toFixed(1)} ${rnd(3, 6).toFixed(1)}`;
    }
    g += `<path d="${d}" transform="rotate(${a} 0 0) translate(0 -84)"/>`;
  }
  let ticks = '';
  for (let i = 0; i < 72; i++) ticks += `<path d="M0 -${i % 6 ? 96 : 100}V-94" transform="rotate(${i * 5})"/>`;
  return `<svg viewBox="-110 -110 220 220" xmlns="${SVGNS}"><g fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"><circle r="104" stroke-width="1.4"/><circle r="70" stroke-width="1"/><circle r="66" stroke-width=".6" opacity=".6"/>${ticks}${g}<path d="M0 -66L57 33H-57Z M0 66L-57 -33H57Z" stroke-width=".9" opacity=".8"/></g></svg>`;
}

/** Caja de info del arcano (la misma ficha que el tooltip) que aparece al invocarse, en lugar del rótulo animado. */
let castInfoEl = null, castInfoT = 0;
function castInfo(table, id, rev, ms) {
  import('../explain/arcana.js').then((lib) => {
    if (!table.root?.isConnected) return;
    if (!castInfoEl) { castInfoEl = document.createElement('div'); castInfoEl.className = 'xtip cast-info'; castInfoEl.setAttribute('role', 'status'); castInfoEl.setAttribute('aria-live', 'polite'); }
    const body = document.createElement('div');
    lib.renderArcanaExplainer(body, id, { mode: table.mode === 'blackjack' ? 'bj' : table.mode });
    const tag = document.createElement('div'); tag.className = 'cast-info-ori' + (rev ? ' rev' : ''); tag.textContent = rev ? 'Invertido' : 'Derecho';
    castInfoEl.replaceChildren(tag, body);
    castInfoEl.classList.toggle('rev', rev);
    if (!castInfoEl.isConnected) document.body.append(castInfoEl);
    const r = (table.fx || table.root).getBoundingClientRect();
    castInfoEl.style.left = Math.round(r.left + r.width / 2) + 'px';
    castInfoEl.style.top = Math.round(Math.max(8, r.top + 12)) + 'px';
    requestAnimationFrame(() => castInfoEl.classList.add('on'));
    clearTimeout(castInfoT);
    castInfoT = setTimeout(() => castInfoEl?.classList.remove('on'), ms);
  }).catch(() => { /* sin ficha */ });
}

export function castFx(table, id, ori, fromEl, label, opts = {}) {
  const fx = table.fx;
  if (!fx) return;
  const fr = fx.getBoundingClientRect();
  const from = fromEl ? centerOf(fromEl) : { x: fr.left + fr.width / 2, y: fr.bottom };
  const cx = fr.left + fr.width / 2, cy = fr.top + fr.height * 0.46;
  const rev = ori === 'reversed';
  const col = rev ? '#d3405a' : '#f0d283';
  const quick = !!opts.quick; // invocación de un bot: breve, pequeña y sin tocar tus controles
  const T = quick ? 0.42 : 1;
  const wrap = h('div', { class: 'cast ' + (rev ? 'rev' : 'up') + (quick ? ' quick' : '') });
  const flash = h('div', { class: 'cast-flash' });
  const runes = h('div', { class: 'cast-runes', html: runeRing(col) });
  const runes2 = h('div', { class: 'cast-runes r2', html: runeRing(col) });
  const card = h('div', { class: 'cast-card' }, h('div', { class: 'cast-card-in', html: table.art.arcana(id) }));
  wrap.append(flash, runes, runes2, card);
  castInfo(table, id, rev, quick ? 3200 : 4200);
  wrap.style.left = cx - fr.left + 'px';
  wrap.style.top = cy - fr.top + 'px';
  fx.append(wrap);
  const dx = from.x - cx, dy = from.y - cy;
  const rot = rev ? 180 : 0;
  const A = (el, kf, o) => el.animate(kf, { fill: 'both', ...o });
  A(card, [
    { transform: `translate(${dx}px,${dy}px) scale(.45) rotateZ(${rev ? -10 : 8}deg)`, opacity: 0.95, easing: 'cubic-bezier(.2,.85,.25,1)' },
    { transform: 'translate(0,0) scale(1.35) rotateZ(0deg)', opacity: 1, offset: 0.26, easing: 'ease-in-out' },
    { transform: `translate(0,0) scale(1.5) rotateZ(${rot}deg)`, opacity: 1, offset: 0.46 },
    { transform: `translate(0,0) scale(1.52) rotateZ(${rot}deg)`, opacity: 1, offset: 0.74, easing: 'ease-in' },
    { transform: `translate(0,-18px) scale(1.75) rotateZ(${rot}deg)`, opacity: 0, filter: 'blur(7px)' },
  ], { duration: 2300 * T, easing: 'linear' });
  A(flash, [{ transform: 'scale(.1)', opacity: 0 }, { transform: 'scale(.4)', opacity: 0, offset: 0.34 }, { transform: 'scale(1.1)', opacity: 1, offset: 0.46 }, { transform: 'scale(3.4)', opacity: 0 }], { duration: 1500 * T, delay: 250 * T, easing: 'ease-out' });
  A(runes, [{ transform: 'scale(.3) rotate(0)', opacity: 0 }, { transform: 'scale(1) rotate(60deg)', opacity: 0.95, offset: 0.35 }, { transform: 'scale(1.25) rotate(150deg)', opacity: 0 }], { duration: 2000 * T, delay: 200 * T, easing: 'ease-out' });
  A(runes2, [{ transform: 'scale(.2) rotate(0)', opacity: 0 }, { transform: 'scale(.62) rotate(-90deg)', opacity: 0.8, offset: 0.4 }, { transform: 'scale(.8) rotate(-200deg)', opacity: 0 }], { duration: 2000 * T, delay: 260 * T, easing: 'ease-out' });
  if (!quick) {
    table.stage.classList.remove('cast-up', 'cast-rev'); void table.stage.offsetWidth;
    table.stage.classList.add(rev ? 'cast-rev' : 'cast-up');
    setTimeout(() => table.stage.classList.remove('cast-up', 'cast-rev'), 1800);
  }
  setTimeout(() => wrap.remove(), quick ? 1400 : 3200);
}

/* =================================================================== PANEL */
export class SidePanel {
  constructor(table, host, { chat }) {
    this.t = table; this.chatOn = chat; this.tab = 'log';
    this.el = h('aside', { class: 'side' });
    this.tabLog = h('button', { class: 'tab on', type: 'button' }, 'Crónica');
    this.tabChat = chat ? h('button', { class: 'tab', type: 'button' }, 'Cónclave', (this.dot = h('i', { class: 'dot' }))) : null;
    this.tabLog.onclick = () => this.setTab('log');
    if (this.tabChat) this.tabChat.onclick = () => this.setTab('chat');
    this.logEl = h('div', { class: 'log', role: 'log', 'aria-live': 'polite' });
    this.chatEl = h('div', { class: 'chat', hidden: true });
    this.msgs = h('div', { class: 'chat-msgs' });
    this.input = h('input', { type: 'text', maxlength: '200', placeholder: 'Susurra a la mesa…', 'aria-label': 'Mensaje' });
    const send = () => { const v = this.input.value.trim(); if (!v) return; this.input.value = ''; table.ctx.chat?.(v); };
    this.input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') send(); });
    this.chatEl.append(this.msgs, h('div', { class: 'chat-in' }, this.input, h('button', { class: 'btn', type: 'button', onclick: send }, 'Enviar')));
    this.el.append(h('div', { class: 'tabs' }, this.tabLog, this.tabChat), this.logEl, this.chatEl);
    host.append(this.el);
    this.lines = [];
  }
  setTab(t) {
    this.tab = t;
    this.tabLog.classList.toggle('on', t === 'log');
    this.tabChat?.classList.toggle('on', t === 'chat');
    this.logEl.hidden = t !== 'log';
    this.chatEl.hidden = t !== 'chat';
    if (t === 'chat') { this.dot?.classList.remove('on'); this.msgs.scrollTop = this.msgs.scrollHeight; }
  }
  setLog(lines) {
    lines = (lines || []).map(String);
    const same = lines.length === this.lines.length && lines.every((l, i) => l === this.lines[i]);
    if (same) return;
    // alinea por sufijo: añade solo lo nuevo si la lista se desplazó
    let start = 0;
    const old = this.lines;
    if (old.length) {
      for (let k = Math.min(old.length, lines.length); k > 0; k--) {
        if (old.slice(old.length - k).every((l, i) => l === lines[i])) { start = k; break; }
      }
      if (start === 0) this.logEl.textContent = '';
    }
    for (const l of lines.slice(start)) this.pushLine(l, old.length > 0 || !this.t.firstRender);
    this.lines = lines;
    while (this.logEl.children.length > 120) this.logEl.firstChild.remove();
    this.stick();
  }
  /** Baja la crónica al final UNA vez por fotograma (leer scrollHeight tras cada línea forzaba un layout por línea). */
  stick() {
    if (this._stick) return;
    this._stick = requestAnimationFrame(() => { this._stick = 0; this.logEl.scrollTop = this.logEl.scrollHeight; });
  }
  pushLine(text, fresh = true) {
    const cls = /arcano|invoca|presagio|invert|derecho/i.test(text) ? 'arc' : /gana|ganas|bote|blackjack/i.test(text) ? 'win' : /pierde|quema|pasa de|retira/i.test(text) ? 'lose' : '';
    this.logEl.append(h('div', { class: 'ln ' + cls + (fresh ? ' fresh' : '') }, text));
    this.stick();
  }
  addChat(m) {
    const t = new Date(m.at || Date.now());
    const hh = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
    const mine = m.from === this.t.view?.you?.name || m.from === this.t.ctx.username;
    this.msgs.append(h('div', { class: 'msg' + (mine ? ' mine' : '') }, h('b', {}, String(m.from ?? '?')), h('span', {}, String(m.text ?? '')), h('time', {}, hh)));
    while (this.msgs.children.length > 150) this.msgs.firstChild.remove();
    this.msgs.scrollTop = this.msgs.scrollHeight;
    if (this.tab !== 'chat') this.dot?.classList.add('on');
  }
}

/* ================================================================== AVISO */
export class Banner {
  constructor(host) {
    this.el = h('div', { class: 'banner', hidden: true });
    this.k = h('div', { class: 'bn-k' });
    this.num = h('div', { class: 'bn-n' });
    this.sub = h('div', { class: 'bn-s' });
    this.el.append(this.k, this.num, this.sub);
    this.el.addEventListener('click', () => this.hide());
    host.append(this.el);
  }
  show({ kind, title, amount = null, sub = '' }, ms = 3400) {
    clearTimeout(this._t);
    this.el.hidden = false;
    this.el.dataset.kind = kind;
    this.k.textContent = title;
    this.sub.textContent = sub;
    if (amount == null) this.num.textContent = '';
    else {
      const sign = kind === 'win' ? '+' : kind === 'lose' ? '−' : '';
      countTo(this.num, 0, Math.abs(amount), 1100, (v) => sign + fmt(v));
    }
    this.el.classList.remove('on'); void this.el.offsetWidth; this.el.classList.add('on');
    this._t = setTimeout(() => this.hide(), ms);
  }
  hide() { clearTimeout(this._t); this.el.classList.remove('on'); this.el.hidden = true; }
}
