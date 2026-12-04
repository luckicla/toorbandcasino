// Toorband Casino · tutorial · «director»: foco (spotlight), flecha, narrador y progreso (una vela por paso).
// Sin lógica de juego: recibe pasos con say({ text, target, next, click, until }) y devuelve una promesa que
// se cumple cuando el jugador HACE lo pedido. Saltar rechaza la promesa pendiente con SKIP.
import { h } from '../ui.js';
import { dealerSVG } from '../table/figures.js';

export const SKIP = Symbol('tutorial-skip');
export const isSkip = (e) => e === SKIP;

const CSS_HREF = new URL('../../css/tutorial.css', import.meta.url).href;

export function ensureCss() {
  if ([...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => /\/css\/tutorial\.css(\?|$)/.test(l.getAttribute('href') || ''))) return Promise.resolve();
  return new Promise((res) => {
    const l = h('link', { rel: 'stylesheet', href: CSS_HREF });
    l.onload = l.onerror = () => res();
    document.head.append(l);
    setTimeout(res, 1800);
  });
}

const CANDLE = '<svg viewBox="0 0 24 44" aria-hidden="true"><path class="fl" d="M12 1c5 6 5.600 11 0 16c-5.600-5-5-10 0-16z"/><path class="fl2" d="M12 7c2.200 3 2.400 6 0 9c-2.400-3-2.200-6 0-9z"/><path class="wk" d="M12 17v3"/><rect class="wx" x="7.500" y="20" width="9" height="19" rx="1.500"/><rect class="bs" x="4.500" y="39" width="15" height="3.200" rx="1.200"/></svg>';
const ARROW = '<svg viewBox="0 0 40 52" aria-hidden="true"><path d="M20 4v34M7 27l13 15 13-15" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const merge = (rects) => {
  const out = rects.map((r) => ({ ...r }));
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < out.length && !again; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i], b = out[j];
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) {
        const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
        out[i] = { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
        out.splice(j, 1); again = true; break;
      }
    }
  }
  return out;
};
const visibleRect = (el, pad) => {
  if (!el || !el.isConnected) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const cs = getComputedStyle(el);
  if (cs.visibility === 'hidden' || cs.display === 'none') return null;
  return { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
};

export class Director {
  /** @param {{chapters:number, onSkip:()=>void}} o */
  constructor(o) {
    this.total = o.chapters;
    this.onSkip = o.onSkip;
    this.cur = null;
    this.dead = false;
    this.key = '';
    this.rings = [];
    this.cells = [];

    this.stage = h('div.tuto-stage');
    this.dim = h('div.tuto-dim');
    this.ringBox = h('div.tuto-rings');
    this.arrow = h('div.tuto-arrow', { html: ARROW, hidden: true });

    this.portrait = h('div.tuto-portrait', { html: dealerSVG() });
    this.portrait.querySelector('svg')?.setAttribute('viewBox', '38 6 124 128');
    this.nameEl = h('div.tuto-name', 'El Cartomante');
    this.textEl = h('p.tuto-text');
    this.extraEl = h('div.tuto-extra');
    this.hintEl = h('div.tuto-hint');
    this.btnNext = h('button.btn.gold.sm.tuto-next', { type: 'button', hidden: true });
    this.card = h('div.tuto-card', { role: 'dialog', 'aria-live': 'polite', 'aria-label': 'El Cartomante' },
      this.portrait, h('div.tuto-body', this.nameEl, this.textEl, this.extraEl, h('div.tuto-foot', this.hintEl, this.btnNext)));
    this.card.hidden = true;

    this.candles = Array.from({ length: this.total }, (_, i) => h('span.tuto-candle', { html: CANDLE, title: 'Paso ' + (i + 1) }));
    this.btnSkip = h('button.btn.ghost.sm.tuto-skip', { type: 'button', onClick: () => this.onSkip?.() }, 'Saltar', h('span.long', ' tutorial'));
    this.top = h('header.tuto-top',
      h('span.tuto-tag', 'Tutorial'), h('div.tuto-progress', { role: 'progressbar', 'aria-valuemin': 1, 'aria-valuemax': this.total }, this.candles), this.btnSkip);

    this.root = h('div.tuto', { dataset: { stage: 'off' } }, this.stage, this.dim, this.ringBox, this.arrow, this.card, this.top);
    document.body.append(this.root);
    document.body.classList.add('tuto-on');

    this._key = (e) => {
      if (this.dead || e.target?.closest?.('.tuto-card, .tuto-top') || e.key === 'Tab') return;
      // Dentro del tutorial las teclas de la mesa (H, S, 1-3, Esc…) no hacen nada: solo manda el foco.
      // Enter/Espacio solo valen sobre lo resaltado (así no se salta un paso con el botón que tiene el foco).
      if ((e.key === 'Enter' || e.key === ' ') && this.targets().some((el) => el.contains(e.target))) return;
      e.stopPropagation();
      if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
    };
    this._resize = () => { this.key = ''; };
    window.addEventListener('keydown', this._key, true);
    window.addEventListener('resize', this._resize);
    this._raf = requestAnimationFrame(() => this.tick());
    requestAnimationFrame(() => this.root.classList.add('in'));
  }

  /* ── progreso ── */
  chapter(i) {
    this.candles.forEach((c, k) => { c.classList.toggle('lit', k <= i); c.classList.toggle('now', k === i); c.classList.toggle('done', k < i); });
    this.top.querySelector('.tuto-progress')?.setAttribute('aria-valuenow', String(i + 1));
  }
  finishProgress() { this.candles.forEach((c) => { c.classList.add('lit', 'done'); c.classList.remove('now'); }); }

  /* ── escenario de la mesa (pantalla completa bajo el foco) ── */
  showStage(on) { this.root.dataset.stage = on ? 'on' : 'off'; this.key = ''; }
  /** Oculta foco y narrador (p. ej. mientras se reproduce la apertura del sobre). */
  pause(on = true) { this.root.classList.toggle('paused', on); }

  /* ── un paso ── */
  say(o) {
    if (this.dead) return Promise.reject(SKIP);
    this.endStep(false);
    return new Promise((resolve, reject) => {
      const step = { ...o, resolve, reject, done: false, listeners: [] };
      this.cur = step;
      const finish = (v) => {
        if (step.done || this.cur !== step) return;
        step.done = true;
        this.endStep(false);
        resolve(v);
      };
      step.finish = finish;
      this.textEl.textContent = o.text || '';
      this.nameEl.textContent = o.title || 'El Cartomante';
      this.extraEl.replaceChildren(...(o.extra ? [].concat(o.extra) : []));
      this.extraEl.hidden = !o.extra;
      this.hintEl.textContent = o.hint || '';
      this.btnNext.hidden = !o.next;
      if (o.next) { this.btnNext.textContent = o.next; this.btnNext.onclick = () => finish('next'); }
      this.card.hidden = false;
      this.card.classList.remove('pop'); void this.card.offsetWidth; this.card.classList.add('pop');
      this.root.classList.toggle('soft', o.tone === 'soft');
      this.key = '';
      if (o.click) {
        const onClick = (e) => {
          const els = this.targets(step);
          if (els.some((el) => el.contains(e.target))) { e.preventDefault(); e.stopPropagation(); finish('click'); }
        };
        window.addEventListener('click', onClick, true);
        step.listeners.push(() => window.removeEventListener('click', onClick, true));
      }
      if (o.until) {
        const p = typeof o.until === 'function' ? o.until() : o.until;
        Promise.resolve(p).then((v) => finish(v ?? 'until'), () => {});
      }
      if (o.next) setTimeout(() => { if (this.cur === step) this.btnNext.focus({ preventScroll: true }); }, 60);
    });
  }

  targets(step = this.cur) {
    if (!step?.target) return [];
    try { return [].concat(typeof step.target === 'function' ? step.target() : step.target).filter(Boolean); } catch { return []; }
  }

  endStep() {
    const s = this.cur;
    if (!s) return;
    for (const off of s.listeners) off();
    s.listeners = [];
    this.cur = null;
  }

  /** Quita foco y narrador y deja la pantalla ligeramente oscurecida (esperas entre pasos). */
  idle(msg = '') {
    this.endStep();
    this.card.hidden = !msg;
    this.textEl.textContent = msg;
    this.btnNext.hidden = true; this.hintEl.textContent = ''; this.extraEl.hidden = true;
    this.root.classList.add('soft');
    this.key = '';
  }

  /** Rechaza el paso pendiente con SKIP. */
  abort() {
    const s = this.cur;
    this.endStep();
    if (s && !s.done) { s.done = true; s.reject(SKIP); }
  }

  /* ── pintado ── */
  tick() {
    if (this.dead) return;
    this._raf = requestAnimationFrame(() => this.tick());
    const W = window.innerWidth, H = window.innerHeight;
    const step = this.cur;
    const pad = step?.pad ?? 7;
    const rects = step ? this.targets(step).map((el) => visibleRect(el, pad)).filter(Boolean) : [];
    const ch = this.card.hidden ? 0 : this.card.offsetHeight;
    const key = rects.map((r) => [r.x, r.y, r.w, r.h].map(Math.round).join(',')).join('|') + `#${W}x${H}#${ch}#${this.card.hidden}`;
    if (key === this.key) return;
    this.key = key;
    this.paint(merge(rects), W, H, ch);
  }

  paint(holes, W, H, ch) {
    // foco: el velo son rectángulos que rodean los huecos; en el hueco no hay nada, así los clics llegan al elemento real
    const cl = (v, max) => Math.max(0, Math.min(max, v));
    const hs = holes.map((r) => ({ x1: cl(r.x, W), y1: cl(r.y, H), x2: cl(r.x + r.w, W), y2: cl(r.y + r.h, H) })).filter((r) => r.x2 - r.x1 > 1 && r.y2 - r.y1 > 1);
    const ys = [...new Set([0, H, ...hs.flatMap((r) => [r.y1, r.y2])])].sort((a, b) => a - b);
    const cells = [];
    for (let i = 0; i < ys.length - 1; i++) {
      const y1 = ys[i], y2 = ys[i + 1];
      if (y2 - y1 < 0.5) continue;
      let x = 0;
      for (const [a, b] of hs.filter((r) => r.y1 < y2 && r.y2 > y1).map((r) => [r.x1, r.x2]).sort((p, q) => p[0] - q[0])) {
        if (a > x) cells.push([x, y1, a, y2]);
        x = Math.max(x, b);
      }
      if (x < W) cells.push([x, y1, W, y2]);
    }
    while (this.cells.length < cells.length) { const el = h('i'); this.dim.append(el); this.cells.push(el); }
    this.cells.forEach((el, i) => {
      const c = cells[i];
      el.hidden = !c;
      if (c) Object.assign(el.style, { left: c[0] + 'px', top: c[1] + 'px', width: c[2] - c[0] + 'px', height: c[3] - c[1] + 'px' });
    });
    while (this.rings.length < holes.length) { const el = h('i.tuto-ring'); this.ringBox.append(el); this.rings.push(el); }
    this.rings.forEach((el, i) => {
      const r = holes[i];
      el.hidden = !r;
      if (r) Object.assign(el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
    });

    // narrador: arriba o abajo, donde no tape el foco
    const topBar = this.top.offsetHeight + 6, margin = 10;
    const cardTop = { y: topBar + margin }, cardBot = { y: H - ch - margin - 6 };
    let place = 'bottom';
    if (holes.length) {
      const bb = holes.reduce((a, r) => ({ x1: Math.min(a.x1, r.x), y1: Math.min(a.y1, r.y), x2: Math.max(a.x2, r.x + r.w), y2: Math.max(a.y2, r.y + r.h) }), { x1: 1e9, y1: 1e9, x2: -1e9, y2: -1e9 });
      const hit = (y) => Math.max(0, Math.min(bb.y2 + 12, y + ch) - Math.max(bb.y1 - 12, y));
      const centerY = (bb.y1 + bb.y2) / 2;
      const oTop = hit(cardTop.y), oBot = hit(cardBot.y);
      place = oTop === oBot ? (centerY > H / 2 ? 'top' : 'bottom') : oTop < oBot ? 'top' : 'bottom';
    }
    this.card.dataset.at = place;
    this.card.style.top = (place === 'top' ? cardTop.y : cardBot.y) + 'px';

    // flecha animada sobre el primer foco
    const f = holes[0];
    const show = !!f && !this.cur?.noArrow && f.w * f.h < W * H * 0.4;
    this.arrow.hidden = !show;
    if (show) {
      const above = f.y > 74;
      const x = Math.max(24, Math.min(W - 24, f.x + f.w / 2));
      this.arrow.dataset.dir = above ? 'down' : 'up';
      this.arrow.style.left = x + 'px';
      this.arrow.style.top = (above ? f.y - 50 : f.y + f.h + 6) + 'px';
    }
  }

  destroy() {
    if (this.dead) return;
    this.dead = true;
    cancelAnimationFrame(this._raf);
    this.endStep();
    window.removeEventListener('keydown', this._key, true);
    window.removeEventListener('resize', this._resize);
    document.body.classList.remove('tuto-on');
    this.root.classList.remove('in');
    this.root.classList.add('out');
    setTimeout(() => this.root.remove(), 380);
  }
}
