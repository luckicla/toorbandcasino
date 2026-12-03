// Toorband Casino · mesa · piezas de interfaz: asiento, presagio, tirada (abanico + invocación), panel, aviso.
import { h, clamp, fmt, countTo, avatarNode, candleRow, setCandles, chipStack, setStack, CardZone, centerOf, cardEl, cardKey, SVGNS } from './kit.js';

const RING = 2 * Math.PI * 47;

const MARKS = { silenced: 'Silenciado', noDouble: 'Sin doblar', mustReach: 'Debe llegar', hitLimit: 'Cartas limitadas', surrendered: 'Rendido' };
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
    this.zone = new CardZone(this.cardsBox, table.art, table, { order: 1 });
    this.ring = document.createElementNS(SVGNS, 'svg');
    this.ring.setAttribute('viewBox', '0 0 100 100');
    this.ring.setAttribute('class', 'ring');
    this.ring.innerHTML = `<circle class="ring-bg" cx="50" cy="50" r="47"/><circle class="ring-fg" cx="50" cy="50" r="47" transform="rotate(-90 50 50)" stroke-dasharray="${RING}" stroke-dashoffset="0"/>`;
    this.fg = this.ring.querySelector('.ring-fg');
    this.avBox = h('div', { class: 'av' });
    this.btnD = h('span', { class: 'btn-d', title: 'Dealer' }, 'D');
    this.nm = h('div', { class: 'nm' });
    this.chipsN = h('span', { class: 'n' }, '0');
    this.stChips = h('div', { class: 'st-chips' }, h('i', { class: 'chip t1' }), this.chipsN);
    this.candles = candleRow(6);
    this.status = h('div', { class: 'status' });
    this.bubble = h('div', { class: 'bubble' });
    this.handName = h('div', { class: 'handname' });
    this.marks = h('div', { class: 'marks' });
    this.main = h('div', { class: 'seat-main' }, this.avBox, this.nm, h('div', { class: 'st-row' }, this.stChips, this.candles), this.status, this.marks);
    el.append(this.cardsBox, this.betBox, this.main, this.bubble, this.handName);
    el.addEventListener('click', () => { if (el.classList.contains('targetable')) table.pickTarget(this.id); });
    this.setAvatar(p);
  }
  setAvatar(p) {
    const k = (p.avatarUrl || '') + '|' + p.name;
    if (k === this._avk) return;
    this._avk = k;
    this.avBox.textContent = '';
    this.avBox.append(this.ring, avatarNode(p), this.btnD);
  }
  place(pos) {
    const s = this.el.style;
    s.left = pos.x + '%'; s.top = pos.y + '%';
    s.setProperty('--dx', pos.dx); s.setProperty('--dy', pos.dy);
    s.zIndex = Math.round(pos.y);
    this.el.dataset.side = Math.abs(pos.dx) > 0.55 ? 'side' : pos.dy > 0 ? 'top' : 'bot';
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
    setCandles(this.candles, p.ether ?? 0);
    el.classList.toggle('bot', !!p.bot);
    el.classList.toggle('folded', !!o.folded);
    el.classList.toggle('allin', !!p.allIn);
    el.classList.toggle('dealer', !!o.isDealer);
    el.classList.toggle('winner', !!o.winner);
    el.classList.toggle('busted', !!o.busted);
    const hn = o.handName || '';
    const inline = this.isYou && hn && !o.status?.text; // tu jugada va en la línea de estado
    this.status.textContent = o.status?.text || (inline ? hn : '');
    this.status.dataset.k = o.status?.cls || (inline ? 'hand' : '');
    const mk = (p.marks || []).join(',');
    if (mk !== this._mk) {
      this._mk = mk;
      this.marks.textContent = '';
      for (const m of p.marks || []) this.marks.append(h('i', { class: 'mark', title: MARKS[m] || m }, MARKS[m] || m));
    }
    this.handName.textContent = hn;
    this.handName.classList.toggle('on', !!hn && !inline);
    this.zone.sync(o.cards || [], { animate: !o.noAnim });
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
    this.anim?.cancel();
    this.anim = null;
    this.el.classList.remove('urgent');
    if (!on || !deadline) return;
    const left = Math.max(0, deadline - Date.now());
    const f = clamp(left / Math.max(total, 1), 0, 1);
    this.anim = this.fg.animate([{ strokeDashoffset: RING * (1 - f) }, { strokeDashoffset: RING }], { duration: left, easing: 'linear', fill: 'forwards' });
    if (left > 5000) this._urg = setTimeout(() => this.el.classList.add('urgent'), left - 5000);
    else this.el.classList.add('urgent');
  }
  setTarget(on) { this.el.classList.toggle('targetable', !!on); }
  floatNum(text, cls) {
    const f = h('div', { class: 'floatnum ' + cls }, text);
    this.el.append(f);
    setTimeout(() => f.remove(), 2600);
  }
  destroy() { clearTimeout(this._bt); clearTimeout(this._urg); this.anim?.cancel(); this.el.remove(); }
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
    this.ether = candleRow(6);
    this.label.append(this.ether);
    this.fan = h('div', { class: 'fan' });
    this.vision = h('div', { class: 'vision', hidden: true }, h('span', {}, 'Visión'), (this.visionCards = h('div', { class: 'vc' })));
    this.el.append(this.label, this.fan, this.vision);
    host.append(this.el);
    this.cards = [];
  }
  update(you) {
    const list = you?.arcana || [];
    setCandles(this.ether, you?.ether ?? 0);
    this.el.classList.toggle('empty', !list.length);
    while (this.cards.length > list.length) this.cards.pop().el.remove();
    list.forEach((a, i) => {
      let c = this.cards[i];
      const def = this.t.art.BY_ID[a.id];
      if (!c) {
        const el = h('button', { class: 'fc', type: 'button' });
        const art = h('div', { class: 'fc-art' });
        const cost = h('div', { class: 'fc-cost' });
        const lv = h('div', { class: 'fc-lv' });
        const used = h('div', { class: 'fc-used' }, h('span', {}, 'Usada'));
        const key = h('div', { class: 'fc-key' }, String(i + 1));
        el.append(art, cost, lv, used, key);
        el.addEventListener('click', () => this.t.openInvoke(i));
        this.fan.append(el);
        c = this.cards[i] = { el, art, cost, lv, used, id: null };
      }
      if (c.id !== a.id) { c.id = a.id; c.art.innerHTML = this.t.art.arcana(a.id); }
      const afford = (you.ether ?? 0) >= a.cost;
      const legalOk = this.t.arcanaAllowed(a.id);
      c.el.style.setProperty('--i', i);
      c.el.style.setProperty('--n', list.length);
      c.el.classList.toggle('used', !!a.usedThisHand);
      c.el.classList.toggle('poor', !afford && !a.usedThisHand);
      c.el.classList.toggle('locked', !legalOk && afford && !a.usedThisHand);
      c.el.classList.toggle('ready', legalOk && afford && !a.usedThisHand);
      c.cost.textContent = a.cost;
      c.cost.title = `Coste: ${a.cost} de éter`;
      c.lv.textContent = ['I', 'II', 'III'][clamp((a.level || 1) - 1, 0, 2)];
      c.el.title = `${def?.name || a.id} · nivel ${a.level || 1} · ${a.cost} éter${a.usedThisHand ? ' · ya usada esta mano' : ''}`;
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
    this.sub.textContent = `Nivel ${['I', 'II', 'III'][clamp((a.level || 1) - 1, 0, 2)]} · Coste ${a.cost} de éter`;
    const mk = (btn, ttl, ori) => {
      btn.textContent = '';
      const tx = this.t.art.text(a.id, mode, ori, a.level || 1);
      btn.append(h('span', { class: 'opt-t' }, ttl), h('span', { class: 'opt-x' }, tx || '—'));
      if (needsTarget(def, ori, tx)) btn.append(h('span', { class: 'opt-tg' }, 'Elige objetivo: asiento' + (mode === 'blackjack' ? ' o banca' : '')));
    };
    mk(this.optU, 'Derecho', 'upright');
    mk(this.optR, 'Invertido', 'reversed');
    const you = this.t.view.you;
    this.canPay = (you.ether ?? 0) >= a.cost && !a.usedThisHand;
    this.okU = this.canPay && this.t.orientOk(a.id, 'upright');
    this.okR = this.canPay && this.t.orientOk(a.id, 'reversed');
    this.optU.classList.toggle('off', !this.okU);
    this.optR.classList.toggle('off', !this.okR);
    this.canUse = this.okU || this.okR;
    const myTurn = this.t.view.turn === you.id;
    this.hint.textContent = a.usedThisHand ? 'Ya la invocaste esta mano.'
      : !this.canPay ? `Te falta éter (necesitas ${a.cost}, tienes ${you.ether ?? 0}).`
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

export function castFx(table, id, ori, fromEl, label) {
  const fx = table.fx;
  if (!fx) return;
  const fr = fx.getBoundingClientRect();
  const from = fromEl ? centerOf(fromEl) : { x: fr.left + fr.width / 2, y: fr.bottom };
  const cx = fr.left + fr.width / 2, cy = fr.top + fr.height * 0.46;
  const rev = ori === 'reversed';
  const col = rev ? '#d3405a' : '#f0d283';
  const wrap = h('div', { class: 'cast ' + (rev ? 'rev' : 'up') });
  const flash = h('div', { class: 'cast-flash' });
  const runes = h('div', { class: 'cast-runes', html: runeRing(col) });
  const runes2 = h('div', { class: 'cast-runes r2', html: runeRing(col) });
  const card = h('div', { class: 'cast-card' }, h('div', { class: 'cast-card-in', html: table.art.arcana(id) }));
  const cap = h('div', { class: 'cast-cap' }, h('b', {}, label || table.art.name(id)), h('i', {}, rev ? 'Invertido' : 'Derecho'));
  wrap.append(flash, runes, runes2, card, cap);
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
  ], { duration: 2300, easing: 'linear' });
  A(flash, [{ transform: 'scale(.1)', opacity: 0 }, { transform: 'scale(.4)', opacity: 0, offset: 0.34 }, { transform: 'scale(1.1)', opacity: 1, offset: 0.46 }, { transform: 'scale(3.4)', opacity: 0 }], { duration: 1500, delay: 250, easing: 'ease-out' });
  A(runes, [{ transform: 'scale(.3) rotate(0)', opacity: 0 }, { transform: 'scale(1) rotate(60deg)', opacity: 0.95, offset: 0.35 }, { transform: 'scale(1.25) rotate(150deg)', opacity: 0 }], { duration: 2000, delay: 200, easing: 'ease-out' });
  A(runes2, [{ transform: 'scale(.2) rotate(0)', opacity: 0 }, { transform: 'scale(.62) rotate(-90deg)', opacity: 0.8, offset: 0.4 }, { transform: 'scale(.8) rotate(-200deg)', opacity: 0 }], { duration: 2000, delay: 260, easing: 'ease-out' });
  const capA = A(cap, [{ opacity: 0, transform: 'translate(-50%,10px)' }, { opacity: 1, transform: 'translate(-50%,0)', offset: 0.2 }, { opacity: 1, offset: 0.75 }, { opacity: 0, transform: 'translate(-50%,-8px)' }], { duration: 2300, delay: 500 });
  capA.onfinish = () => wrap.remove();
  table.stage.classList.remove('cast-up', 'cast-rev'); void table.stage.offsetWidth;
  table.stage.classList.add(rev ? 'cast-rev' : 'cast-up');
  setTimeout(() => table.stage.classList.remove('cast-up', 'cast-rev'), 1800);
  setTimeout(() => wrap.remove(), 3200);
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
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }
  pushLine(text, fresh = true) {
    const cls = /arcano|invoca|presagio|éter|invert|derecho/i.test(text) ? 'arc' : /gana|ganas|bote|blackjack/i.test(text) ? 'win' : /pierde|quema|pasa de|retira/i.test(text) ? 'lose' : '';
    this.logEl.append(h('div', { class: 'ln ' + cls + (fresh ? ' fresh' : '') }, text));
    this.logEl.scrollTop = this.logEl.scrollHeight;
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
