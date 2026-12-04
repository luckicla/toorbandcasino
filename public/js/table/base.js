// Toorband Casino · mesa · base compartida del renderer (puro a partir de la View).
import { h, clamp, fmt, centerOf, flyChips, dealFlight, ashBurst, reduced } from './kit.js';
import { Seat, Omen, Tirada, InvokeModal, castFx, SidePanel, Banner, needsTarget } from './parts.js';
import { seatLayout } from './layout.js';
import { engravingSVG } from './figures.js';
import { music } from '../audio/music.js';
import { sfx } from '../audio/sfx.js';
import { mountMobile } from './mobile.js';
import { revealText, revealTitle } from '../reveal.js';

export class TableBase {
  /**
   * ctx: { art, send(action)->{error}|Promise|void, chat(text)|null, exit(), online, label }
   */
  constructor(root, ctx, mode) {
    this.root = root; this.ctx = ctx; this.mode = mode; this.art = ctx.art;
    this.seats = new Map();
    this.view = null; this.youId = null;
    this.firstRender = true; this.compact = false;
    this.dealQ = []; this.target = null; this._total = 0;
    this._listeners = [];
    this.build();
  }

  /* ------------------------------------------------------------- DOM */
  build() {
    const { root, ctx, mode } = this;
    root.textContent = '';
    root.className = `tbl tbl-${mode} connecting`;
    root.tabIndex = -1;

    this.btnExit = h('button', { class: 'btn ghost exit', type: 'button', title: 'Salir de la mesa' }, h('span', { class: 'ico' }, '‹'), ' Salir');
    this.btnExit.onclick = () => ctx.exit?.();
    this.title = h('div', { class: 'tbl-title' },
      h('b', {}, mode === 'blackjack' ? 'Blackjack' : 'Texas Hold’em'),
      h('span', { class: 'tag' }, ctx.label || (ctx.online ? 'En línea' : 'Práctica')),
      this.revealTag = h('span', { class: 'tag reveal-tag', hidden: true }),
      this.omenTag = h('span', { class: 'tag omen-tag', hidden: true, title: 'Cada mano se revela una regla global al azar para toda la mesa.' }, 'Presagios'),
      this.deckTag = h('span', { class: 'tag deck-tag', hidden: true })); // baraja de la sala (chip)
    this.handLbl = h('div', { class: 'tbl-hand' });
    this.btnSide = h('button', { class: 'btn ghost side-toggle', type: 'button', title: 'Crónica y chat', 'aria-pressed': 'true' }, 'Crónica');
    this.btnSide.onclick = () => this.toggleSide();
    const top = h('div', { class: 'tbl-top' }, this.btnExit, this.title, this.handLbl, h('span', { class: 'sp' }), this.btnSide);

    this.stage = h('div', { class: 'tbl-stage' });
    this.inner = h('div', { class: 'tbl-inner' });
    this.oval = h('div', { class: 'tbl-oval' }, h('div', { class: 'tbl-felt' }, h('div', { class: 'tbl-eng', html: engravingSVG() })));
    this.center = h('div', { class: 'tbl-center' });
    this.seatsEl = h('div', { class: 'tbl-seats' });
    this.deckEl = h('div', { class: 'tbl-deck', title: 'Mazo' });
    for (let i = 0; i < 4; i++) this.deckEl.append(h('div', { class: 'dk', style: { '--k': i }, html: (this.art.pback || this.art.back)() }));
    this.omenHost = h('div', { class: 'omen-host' });
    this.hint = h('div', { class: 'tbl-hint', hidden: true });
    this.fx = h('div', { class: 'tbl-fx' });
    this.wait = h('div', { class: 'tbl-wait' }, h('div', { class: 'wait-eye' }), h('div', { class: 'wait-t' }, 'Tomando asiento en la mesa…'));
    this.toastEl = h('div', { class: 'toast', hidden: true });
    this.banner = new Banner(this.inner);
    this.inner.append(this.oval, this.center, this.seatsEl, this.omenHost, this.deckEl, this.hint, this.fx, this.wait, this.toastEl);
    this.stage.append(this.inner);

    this.panel = new SidePanel(this, h('div', { class: 'tbl-side' }), { chat: !!ctx.chat });
    this.sideHost = this.panel.el.parentNode || h('div', { class: 'tbl-side' });
    if (!this.panel.el.parentNode) this.sideHost.append(this.panel.el);
    this.main = h('div', { class: 'tbl-main' }, this.stage, this.sideHost);

    this.dock = h('div', { class: 'tbl-dock' });
    this.ctlHost = h('div', { class: 'ctl' });
    this.omen = new Omen(this, this.omenHost);
    this.tirada = new Tirada(this, this.dock);
    this.dock.append(this.ctlHost);
    this.modal = null;
    root.append(top, this.main, this.dock);
    this.modal = new InvokeModal(this);

    this.buildCenter?.();
    this.buildControls?.(this.ctlHost);

    // responsive
    this.ro = new ResizeObserver(() => this.relayout());
    this.ro.observe(this.stage);
    this.listen(document, 'keydown', (e) => this.keydown(e));
    if (matchMedia('(max-width: 820px)').matches) this.toggleSide(false);
    mountMobile(this); // capa táctil (css/mobile-table.css): clases mob/mob-port/mob-land, Tirada plegable, hojas, háptica, wake lock
    this.relayout();
  }
  listen(t, ev, fn, o) { t.addEventListener(ev, fn, o); this._listeners.push([t, ev, fn, o]); }
  toggleSide(force) {
    const open = force ?? !this.root.classList.contains('side-open');
    this.root.classList.toggle('side-open', open);
    this.btnSide.setAttribute('aria-pressed', String(open));
    if (open) setTimeout(() => this.relayout(), 60);
  }
  relayout() {
    const r = this.stage.getBoundingClientRect();
    const mv = this.mobVariant; // 'port' | 'land' | undefined (mobile.js)
    const compact = mv === 'land' ? false : mv === 'port' ? true : r.width < 700 || r.width / Math.max(1, r.height) < 1.12;
    if (compact !== this.compact) { this.compact = compact; this.root.classList.toggle('compact', compact); }
    this._laykey = null;
    if (this.order) this.placeSeats(this.order);
  }
  toast(msg, ms = 2600) {
    this.toastEl.textContent = msg;
    this.toastEl.hidden = false;
    this.toastEl.classList.remove('on'); void this.toastEl.offsetWidth; this.toastEl.classList.add('on');
    clearTimeout(this._tt);
    this._tt = setTimeout(() => { this.toastEl.hidden = true; }, ms);
  }
  /** Datos de la sala (mensaje {t:'room'}): pone el nombre en la barra. */
  setRoom(r) {
    if (!r) return;
    // cosméticos de perfil de los jugadores (PublicUser.cosmetics, fijados al sentarse): se pintan en sus asientos
    if (Array.isArray(r.players)) {
      this.roomCos ||= new Map();
      for (const p of r.players) if (p && p.id != null) this.roomCos.set(String(p.id), p.cosmetics || null);
      for (const s of this.seats.values()) s.refreshCosmetics?.();
    }
    const tag = this.title.querySelector('.tag');
    if (tag && r.name) tag.textContent = String(r.name);
  }
  setWait(text) {
    this.wait.classList.toggle('on', !!text);
    if (text) this.wait.querySelector('.wait-t').textContent = text;
  }

  /* -------------------------------------------------------- reparto */
  queueDeal(el, idx, order, faceUp, extra = {}) { this.dealQ.push({ el, idx, order, faceUp, ...extra }); }
  /** Lanza las cartas nuevas de este render, una a una, desde el mazo; el Cartomante gesticula hacia cada destino. */
  flushDeals() {
    const q = this.dealQ.splice(0);
    if (!q.length) return;
    q.sort((a, b) => a.idx - b.idx || a.order - b.order);
    const live = q.filter((d) => d.el.isConnected);
    if (!live.length) return;
    // lecturas primero (un solo layout), escrituras después: sin «layout thrashing» al repartir muchas cartas
    const dr = this.deckEl.getBoundingClientRect();
    const deck = { x: dr.left + dr.width / 2, y: dr.top + dr.height / 2, w: dr.width };
    const lr = this.fx.getBoundingClientRect();
    const rects = live.map((d) => d.el.getBoundingClientRect());
    const anchors = live.map((d) => { if (!d.board) return null; const br = d.el.parentNode?.parentNode?.getBoundingClientRect?.(); return br ? { x: br.left + br.width / 2, y: br.top + br.height / 2 } : null; });
    const many = live.length > 8;
    const now = performance.now();
    const calm = reduced();
    live.forEach((d, i) => {
      const board = !!d.board;
      const gap = board && d.n > 1 ? 300 : many ? 130 : 175;
      const delay = i * gap;
      const rect = rects[i];
      sfx.play?.('deal', { delay: delay / 1000, deck: this.ctx.deck });
      const res = dealFlight(d.el, deck, { delay, faceUp: d.faceUp, board, n: d.n, j: d.j, idx: d.idx, anchor: anchors[i], layer: this.fx, lr, rect, trails: many ? 1 : 2 });
      d.zone?.badge?.holdUntil(now + res.land + 40);
      if (!calm) {
        this.cart?.deal({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }, delay);
        if (!many || i === 0) this.deckEl.animate([{ transform: 'none' }, { transform: 'translate(1px,2px) scale(.985)', offset: 0.45 }, { transform: 'none' }], { duration: 200, delay: Math.max(0, delay - 20) });
      }
    });
  }
  flip(el) {
    sfx.play?.('flip', { deck: this.ctx.deck });
    const a = el._inner.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(90deg) ', offset: 0.45 }, { transform: 'rotateY(0deg)' }], { duration: 560, easing: 'cubic-bezier(.3,.7,.2,1)' });
    el.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-12px) scale(1.12)', offset: 0.5 }, { transform: 'none' }], { duration: 560 });
    if (!reduced()) {
      el._sh?.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: 'translate(5px,9px)', opacity: 0.45, offset: 0.5 }, { transform: 'translate(0,0)', opacity: 1 }], { duration: 560 });
      el._sheen?.animate([{ transform: 'translateX(-130%) skewX(-18deg)', opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'translateX(330%) skewX(-18deg)', opacity: 0 }], { duration: 560, delay: 160, easing: 'ease-in-out' });
    }
    return a;
  }
  /** Una carta que desaparece a mitad de mano (quemada/destruida) se deshace en cenizas. */
  ashCard(el) {
    if (!el?.isConnected || !this.fx) return;
    ashBurst(this.fx, el.getBoundingClientRect(), el._face?.innerHTML || '');
  }

  /* --------------------------------------------------------- render */
  seatOf(id) { return this.seats.get(id); }
  seatOpts() { return {}; }

  render(view) {
    if (!view) return;
    const prev = this.view;
    this.view = view;
    const rv = view.config?.reveal; // regla de cartas de los rivales (chip en la cabecera)
    this.omenTag.hidden = !view.config?.omen; // Presagios activos en esta mesa
    if (rv) { this.revealTag.hidden = false; this.revealTag.textContent = revealText(rv); this.revealTag.title = revealTitle(rv); }
    if (this.ctx.deck && !this._deckTagged) { this._deckTagged = true; import('../roomdeck.js').then((m) => m.paintDeckTag(this.deckTag, this.ctx.deck)).catch(() => {}); }
    this.setWait(null);
    this.root.classList.remove('connecting');
    const you = view.you;
    if (you?.id) this.youId = you.id;
    const players = view.players || [];
    const meIdx = players.findIndex((p) => p.id === this.youId);
    const order = meIdx >= 0 ? [players[meIdx], ...players.slice(meIdx + 1), ...players.slice(0, meIdx)] : players.slice();
    this.hasYou = meIdx >= 0;
    if (players.length >= 6) this.root.setAttribute('data-many', ''); else this.root.removeAttribute('data-many');
    this.order = order;
    const newHand = !prev || prev.handNo !== view.handNo;
    this._newHand = newHand;
    if (newHand) { if (prev) sfx.play?.('shuffle', { deck: this.ctx.deck }); this.beforeNewHand?.(view, prev); } // el Cartomante baraja con el sonido de la baraja de la sala

    // asientos
    const ids = new Set(order.map((p) => p.id));
    for (const [id, s] of this.seats) if (!ids.has(id)) { this.seats.delete(id); s.el.classList.add('leaving'); setTimeout(() => s.destroy(), 400); }
    order.forEach((p, i) => {
      let s = this.seats.get(p.id);
      if (!s) { s = new Seat(this, p, i === 0 && this.hasYou); this.seats.set(p.id, s); this.seatsEl.append(s.el); }
      s.zone.order = i;
    });
    this.placeSeats(order);
    for (const p of order) {
      const s = this.seats.get(p.id);
      s.update(p, view, { noAnim: this.firstRender, ...this.seatOpts(p, view) });
    }

    // turno + temporizador
    const tk = view.turn + ':' + view.deadline;
    if (tk !== this._tk) { this._tk = tk; this._total = view.deadline ? Math.max(500, view.deadline - Date.now()) : 0; }
    for (const [id, s] of this.seats) s.setTurn(id === view.turn, view.deadline, this._total);
    if (view.turn !== this._lookKey) { this._lookKey = view.turn; this.cart?.lookAt(this.seats.get(view.turn)?.avBox || null); }

    this.handLbl.textContent = view.handNo ? `Mano ${view.handNo}` : '';
    this.omen.update(view.omen, view.handNo, view.phase);
    this.tirada.update(you);
    this.renderCenter?.(view, prev);
    this.renderControls?.(view);
    if (Array.isArray(view.log)) this.panel.setLog(view.log); else this._noLog = true;
    this.refreshTargets();
    this.onView?.(view, prev, newHand);
    this.flushDeals();
    this.firstRender = false;
  }

  placeSeats(order) {
    const key = order.length + '|' + this.compact + '|' + (this.mobVariant || '');
    if (key !== this._laykey) { this._laykey = key; this._lay = seatLayout(order.length, { mode: this.mode, compact: this.compact, variant: this.mobVariant }); }
    const lay = this._lay;
    // sin asiento propio: se omite la posición 0
    order.forEach((p, i) => {
      const s = this.seats.get(p.id);
      if (!s) return;
      const pos = this.hasYou ? lay[i] : lay[i + 1] || lay[i];
      s.place(pos);
    });
  }

  /* ---------------------------------------------------------- eventos */
  onEvents(events) {
    if (!Array.isArray(events)) return;
    for (const ev of events) {
      if (!ev) continue;
      if (this._noLog && ev.text) this.panel.pushLine(ev.text);
      const actor = ev.playerId ?? ev.player ?? ev.by ?? ev.actor ?? ev.from;
      if ((ev.type === 'win' || ev.type === 'lose') && actor === this.youId) music.stinger(ev.type === 'win' ? 'ganar' : 'perder');
      if (ev.type === 'arcana') {
        music.stinger('arcano');
        const id = ev.id ?? ev.arcana;
        const mine = actor === this.youId;
        if (id && this.art.BY_ID[id] && !mine) {
          const seat = this.seats.get(actor);
          castFx(this, id, ev.orientation === 'reversed' ? 'reversed' : 'upright', seat?.avBox, null, { quick: true });
        }
      }
      if (ev.type === 'burn' || ev.type === 'bust') {
        const s = this.seats.get(ev.playerId ?? ev.to);
        if (s) { s.el.classList.remove('burn'); void s.el.offsetWidth; s.el.classList.add('burn'); }
      }
      this.onEvent?.(ev);
    }
  }

  /** Visión: cartas que solo tú conoces (Sacerdotisa, Eremita…). */
  setVision(cards, notes) {
    this.tirada.setVision(cards, notes);
  }

  /* ---------------------------------------------------------- Tirada */
  /** Entrada de you.legal.arcana para un arcano: objeto | null (existe la lista pero no el arcano) | undefined (sin lista). */
  legalArc(id) {
    const l = this.view?.you?.legal?.arcana;
    if (l === false) return null;
    return Array.isArray(l) ? l.find((x) => x && x.id === id) || null : undefined;
  }
  arcanaAllowed(id) {
    if (!this.view?.you) return false;
    const e = this.legalArc(id);
    if (e === undefined) return true;
    return !!e && !!(e.upright || e.reversed);
  }
  orientOk(id, ori) {
    const e = this.legalArc(id);
    if (e === undefined) return true;
    return !!e && !!e[ori];
  }
  /** Objetivos legales: array (vacío = sin objetivo) o null si el motor no lo dice. */
  targetsFor(id, ori) {
    const e = this.legalArc(id);
    const t = e && (ori === 'reversed' ? e.targets : e.uprightTargets);
    return Array.isArray(t) ? t : null;
  }
  openInvoke(i) {
    if (!this.view?.you?.arcana?.[i]) return;
    this.cancelTarget();
    this.modal.show(i);
  }
  chooseInvoke(i, ori) {
    const a = this.view.you.arcana[i];
    const def = this.art.BY_ID[a.id];
    let ids = this.targetsFor(a.id, ori);
    if (ids === null) { // el motor no informa: heurística por texto
      const need = needsTarget(def, ori, this.art.text(a.id, this.mode, ori, a.level || 1));
      ids = need ? this.fallbackTargets(ori) : [];
    }
    if (ids.length === 1) this.invoke(a.id, ori, ids[0], i);
    else if (ids.length > 1) this.beginTarget({ id: a.id, ori, index: i, ids });
    else this.invoke(a.id, ori, undefined, i);
  }
  fallbackTargets(ori) {
    const ids = [];
    for (const p of this.order || []) { if (p.id === this.youId && ori === 'reversed') continue; if (p.folded || p.out) continue; ids.push(p.id); }
    if (this.mode === 'blackjack') ids.push('dealer');
    return ids;
  }
  beginTarget(t) {
    this.target = t;
    const def = this.art.BY_ID[t.id];
    this.hint.textContent = '';
    const dealer = this.mode === 'blackjack' && t.ids.includes('dealer');
    this.hint.append(h('b', {}, `${def?.name || t.id} · ${t.ori === 'reversed' ? 'Invertido' : 'Derecho'}`), ' — elige un objetivo: clica un asiento resaltado' + (dealer ? ' o a la banca' : '') + '. ', h('kbd', {}, 'Esc'), ' cancela.');
    this.hint.hidden = false;
    this.root.classList.add('targeting');
    this.refreshTargets();
  }
  refreshTargets() {
    const ok = this.target ? new Set(this.target.ids) : null;
    for (const [id, s] of this.seats) s.setTarget(!!ok && ok.has(id));
    this.onTargets?.(ok);
  }
  cancelTarget() {
    if (!this.target) return;
    this.target = null;
    this.hint.hidden = true;
    this.root.classList.remove('targeting');
    this.refreshTargets();
  }
  pickTarget(id) {
    const t = this.target;
    if (!t || !t.ids.includes(id)) return;
    this.cancelTarget();
    this.invoke(t.id, t.ori, id, t.index);
  }
  invoke(id, ori, target, index) {
    const action = { type: 'arcana', id, orientation: ori };
    if (target !== undefined) action.target = target;
    const from = this.tirada.el_of(index);
    const go = () => { this._mine = { id, at: Date.now() }; castFx(this, id, ori, from, null); };
    let r;
    try { r = this.ctx.send(action); } catch (e) { r = { error: 'No se pudo invocar.' }; }
    if (r && typeof r.then === 'function') { go(); r.then((x) => x?.error && this.toast(x.error)).catch(() => {}); }
    else if (r?.error) this.toast(r.error);
    else go();
  }
  act(action) {
    let r;
    try { r = this.ctx.send(action); } catch (e) { r = { error: 'Acción no enviada.' }; }
    if (r && typeof r.then === 'function') r.then((x) => x?.error && this.toast(x.error)).catch(() => {});
    else if (r?.error) this.toast(r.error);
    return r;
  }

  /* ---------------------------------------------------------- teclado */
  keydown(e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const tg = e.target;
    if (tg && (tg.tagName === 'INPUT' && tg.type !== 'range' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable)) return;
    const k = e.key;
    if (this.modal.open) {
      if (k === 'Escape') { this.modal.close(); e.preventDefault(); }
      else if (k === 'ArrowLeft' || k === 'd' || k === 'D') this.modal.pick('upright');
      else if (k === 'ArrowRight' || k === 'i' || k === 'I') this.modal.pick('reversed');
      else if (k === 'Enter' && tg?.tagName !== 'BUTTON') { this.modal.confirm(); e.preventDefault(); }
      return;
    }
    if (k === 'Escape') { if (this.target) { this.cancelTarget(); e.preventDefault(); } return; }
    if (k === '1' || k === '2' || k === '3') { this.openInvoke(+k - 1); e.preventDefault(); return; }
    if (k === 'Tab' || k === 'Shift') return;
    if (this.onKey?.(k.toLowerCase(), e)) e.preventDefault();
  }

  /* ------------------------------------------------------- utilidades */
  /** Fichas de un elemento a otro. */
  fly(from, to, amount, opts) {
    if (!from || !to) return;
    const n = clamp(Math.ceil(Math.log2((amount || 5) / 5 + 1)) + 1, 2, 8);
    flyChips(this.fx, from, to, n, { tier: amount >= 250 ? 2 : amount >= 50 ? 1 : 0, ...opts });
  }

  destroy() {
    for (const [t, ev, fn, o] of this._listeners) t.removeEventListener(ev, fn, o);
    this._listeners = [];
    this.ro?.disconnect();
    this.omen?.destroy();
    this.cart?.destroy();
    for (const s of this.seats.values()) s.destroy();
    this.seats.clear();
    clearTimeout(this._tt);
    this.banner?.hide();
    this.root.textContent = '';
    this.root.className = '';
  }
}

export { fmt };
