// Piezas táctiles para móvil (Android/iOS) de la Tienda y la Colección. Todo es progresivo: en escritorio no hace nada
// (el CSS de css/mobile-shop.css solo se activa con MQ y los oyentes comprueban isMob()).
//   · carousel(list)        carrusel con snap: tarjeta enfocada grande (--f 0..1 por tarjeta) y puntos/contador.
//   · swipeTabs(tabs, root) indicador deslizante bajo las pestañas + cambio de pestaña deslizando (respeta carruseles).
//   · openSheet(opts)       bottom sheet (sobre openModal) que se cierra arrastrando el asa hacia abajo.
//   · packSheet(card)       detalle/probabilidades/compra de un sobre desde su .pack-card.
//   · touchDrag(...)        arrastrar con el dedo (mantener 220 ms y mover) una carta a un hueco.
//   · variantPager(...)     4 variantes de un Arcano (Blackjack/Hold'em × derecho/invertido) en pestañas + carrusel.
import { h, openModal, clamp } from './ui.js';
import { icon } from './icons.js';
import { arcanaTextInto } from './arcanarich.js';

export const MQ = '(pointer: coarse) and (max-width: 820px), (pointer: coarse) and (max-height: 520px)';
const mql = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(MQ) : null;
export const isMob = () => !!mql?.matches;
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ───────────────────────── Carrusel con snap ───────────────────────── */
export function carousel(list, { label = 'Carrusel', maxDots = 5 } = {}) {
  list.classList.add('car-list');
  const dots = h('div.car-dots', { role: 'tablist', 'aria-label': label });
  const count = h('span.car-count');
  const el = h('div.car', list, dots);
  let raf = 0, active = -1;
  const items = () => [...list.children].filter((c) => !c.hidden);

  function goTo(i) {
    const it = items()[i];
    if (!it) return;
    list.scrollTo({ left: it.offsetLeft + it.offsetWidth / 2 - list.clientWidth / 2, behavior: reduced() ? 'auto' : 'smooth' });
  }
  function buildDots() {
    const n = items().length;
    dots.replaceChildren();
    dots.classList.toggle('many', n > maxDots);
    if (n <= 1) { dots.hidden = true; return; }
    dots.hidden = false;
    if (n > maxDots) { dots.append(h('div.car-track', h('i')), count); return; }
    for (let i = 0; i < n; i++) dots.append(h('button.car-dot', { type: 'button', role: 'tab', 'aria-label': `Ir al elemento ${i + 1} de ${n}`, onClick: () => goTo(i) }, h('i')));
  }
  function setActive(i) {
    const list_ = items();
    if (i === active && dots.children.length) return;
    active = i;
    list_.forEach((c, k) => { c.classList.toggle('is-focus', k === i); });
    if (dots.classList.contains('many')) {
      const bar = dots.querySelector('.car-track i');
      if (bar) { bar.style.width = (100 / list_.length) + '%'; bar.style.transform = `translateX(${i * 100}%)`; }
      count.textContent = `${i + 1} / ${list_.length}`;
    } else [...dots.children].forEach((d, k) => { d.classList.toggle('on', k === i); d.setAttribute('aria-selected', k === i); });
  }
  function update() {
    raf = 0;
    const its = items();
    if (!its.length) return;
    if (!isMob()) { for (const c of its) { c.style.removeProperty('--f'); c.classList.remove('is-focus'); } active = -1; return; }
    const lr = list.getBoundingClientRect(), cx = lr.left + lr.width / 2;
    const m = its.map((c) => { const r = c.getBoundingClientRect(); return { c, d: r.left + r.width / 2 - cx, w: r.width }; });
    let best = 0;
    m.forEach((x, i) => { if (Math.abs(x.d) < Math.abs(m[best].d)) best = i; });
    for (const x of m) x.c.style.setProperty('--f', clamp(1 - Math.abs(x.d) / (x.w * 0.95), 0, 1).toFixed(3));
    if (dots.children.length !== (its.length > maxDots ? 2 : its.length)) buildDots();
    setActive(best);
  }
  const sched = () => { if (!raf) raf = requestAnimationFrame(update); };
  list.addEventListener('scroll', sched, { passive: true });
  // tocar una tarjeta lateral la trae al centro antes de actuar sobre ella
  list.addEventListener('click', (e) => {
    if (!isMob() || !(e.target instanceof Element)) return;
    const its = items(), i = its.findIndex((c) => c.contains(e.target));
    if (i < 0 || its[i].classList.contains('is-focus') || e.target.closest('.car-dots')) return;
    e.preventDefault(); e.stopPropagation(); goTo(i);
  }, true);
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sched) : null;
  ro?.observe(list);
  const mo = new MutationObserver(() => { buildDots(); sched(); });
  mo.observe(list, { childList: true });
  mql?.addEventListener?.('change', sched);
  buildDots(); sched();
  return {
    el, goTo, refresh: () => { buildDots(); sched(); },
    dispose() { cancelAnimationFrame(raf); list.removeEventListener('scroll', sched); ro?.disconnect(); mo.disconnect(); mql?.removeEventListener?.('change', sched); },
  };
}

/* ───────────────────────── Pestañas deslizables con indicador ───────────────────────── */
export function swipeTabs(tabsEl, root) {
  const btns = () => [...tabsEl.querySelectorAll('button[role="tab"], button[data-tab]')];
  let prev = -1;
  const panels = () => [...tabsEl.parentElement.children].filter((c) => c !== tabsEl && c.matches('[role="tabpanel"]') && !c.hidden);

  function update() {
    const b = btns(), idx = b.findIndex((x) => x.classList.contains('on'));
    if (idx < 0) return;
    const on = b[idx];
    tabsEl.style.setProperty('--ind-x', on.offsetLeft + 'px');
    tabsEl.style.setProperty('--ind-w', on.offsetWidth + 'px');
    if (isMob() && tabsEl.scrollWidth > tabsEl.clientWidth) tabsEl.scrollTo({ left: on.offsetLeft - (tabsEl.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
    if (prev >= 0 && prev !== idx && isMob() && !reduced()) {
      const cls = idx > prev ? 'tab-in-r' : 'tab-in-l';
      for (const p of panels()) { p.classList.remove('tab-in-r', 'tab-in-l'); void p.offsetWidth; p.classList.add(cls); setTimeout(() => p.classList.remove(cls), 420); }
    }
    prev = idx;
  }
  const mo = new MutationObserver(update);
  mo.observe(tabsEl, { attributes: true, attributeFilter: ['class'], subtree: true });
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
  ro?.observe(tabsEl);
  requestAnimationFrame(update);

  // Deslizar el contenido cambia de pestaña (si el gesto empieza en un carrusel, solo cuando ya está en su borde).
  let g = null;
  const hscroller = (t) => {
    for (let n = t; n && n !== root; n = n.parentElement) {
      if (!(n instanceof Element)) continue;
      const ox = getComputedStyle(n).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && n.scrollWidth > n.clientWidth + 2) return n;
    }
    return null;
  };
  const down = (e) => {
    g = null;
    if (!isMob() || e.touches.length !== 1 || document.body.classList.contains('modal-open')) return;
    const t = e.target;
    if (!(t instanceof Element) || t.closest('input,select,textarea,[data-noswipe],.tabs,.ctx-layer,.xtip')) return;
    const sc = hscroller(t), x = e.touches[0].clientX, y = e.touches[0].clientY;
    g = { x, y, t: performance.now(), sc, atL: sc ? sc.scrollLeft <= 2 : true, atR: sc ? sc.scrollLeft >= sc.scrollWidth - sc.clientWidth - 2 : true };
  };
  const up = (e) => {
    const s = g; g = null;
    if (!s || !isMob() || document.body.classList.contains('modal-open')) return;
    const t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.7 || performance.now() - s.t > 800) return;
    const dir = dx < 0 ? 1 : -1;
    if (s.sc && ((dir === 1 && !s.atR) || (dir === -1 && !s.atL))) return;
    const b = btns(), i = b.findIndex((x) => x.classList.contains('on')), nx = b[i + dir];
    nx?.click();
  };
  root.addEventListener('touchstart', down, { passive: true });
  root.addEventListener('touchend', up, { passive: true });
  return () => { mo.disconnect(); ro?.disconnect(); root.removeEventListener('touchstart', down); root.removeEventListener('touchend', up); };
}

/* ───────────────────────── Bottom sheet ───────────────────────── */
/** Como openModal, pero con asa y arrastre hacia abajo para cerrar. Devuelve la API de openModal. */
export function openSheet({ title = '', content, actions = [], className = '', onClose = null, tall = false } = {}) {
  const grip = h('div.sheet-grip', { 'aria-hidden': 'true' }, h('i'));
  const m = openModal({ title, content, actions, className: 'sheet' + (tall ? ' tall' : '') + (className ? ' ' + className : ''), onClose });
  m.el.prepend(grip);
  let y0 = null, dy = 0, t0 = 0;
  const box = m.el;
  const move = (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); box.style.transform = `translateY(${dy}px)`; box.style.transition = 'none'; };
  const end = () => {
    if (y0 == null) return;
    const fast = dy / Math.max(1, performance.now() - t0) > 0.6;
    y0 = null; box.style.transition = '';
    if (dy > 110 || fast) m.close(null); else box.style.transform = '';
    dy = 0;
  };
  const start = (e) => { y0 = e.clientY; t0 = performance.now(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sin captura */ } };
  for (const g of [grip, m.el.querySelector('.modal-head')].filter(Boolean)) {
    g.style.touchAction = 'none';
    g.addEventListener('pointerdown', start);
    g.addEventListener('pointermove', move);
    g.addEventListener('pointerup', end);
    g.addEventListener('pointercancel', end);
  }
  return m;
}

/* ───────────────────────── Detalle de un sobre ───────────────────────── */
/** Hoja inferior con descripción, probabilidades y botón de compra. Lee todo de la .pack-card (no conoce los datos). */
export function packSheet(card) {
  const buy = card.querySelector('.pack-info .btn.gold');
  const art = card.querySelector('.pack3d-art svg');
  const name = card.querySelector('.pack-info h3')?.textContent || 'Sobre';
  const cards = card.querySelector('.pack-sub .chip')?.textContent || '';
  const desc = card.querySelector('.pack-desc')?.textContent || '';
  const rows = [...card.querySelectorAll('.odds-legend span')].map((s) => {
    const m = /^(.*?)\s+([\d.,]+)\s*%$/.exec((s.textContent || '').trim());
    return m ? { label: m[1], pct: parseFloat(m[2].replace(',', '.')), cls: [...s.classList].find((c) => c.startsWith('r-')) || '' } : null;
  }).filter(Boolean);
  const fmtPct = (n) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' %';
  const buyBtn = h('button.btn.gold.lg.block.sheet-buy', { type: 'button' });
  const syncBuy = () => { buyBtn.replaceChildren(...[...buy.childNodes].map((n) => n.cloneNode(true))); buyBtn.className = buy.className + ' lg sheet-buy'; };
  syncBuy();
  const content = h('div.psheet',
    h('div.psheet-head',
      h('div.psheet-art', art ? art.cloneNode(true) : null),
      h('div.psheet-id', h('h3', name), cards && h('span.chip', cards), desc && h('p.psheet-desc', desc))),
    rows.length && h('div.psheet-odds', h('h4', 'Probabilidad por carta'),
      rows.map((r) => h('div.psheet-odd.' + r.cls, h('span.pl', h('i'), r.label), h('div.pbar', h('i', { style: { width: Math.max(r.pct, 2) + '%' } })), h('b', fmtPct(r.pct))))),
    h('p.psheet-note', 'Cada carta se tira por separado. Los Óbolos son moneda ficticia.'));
  const m = openSheet({ title: '', content, className: 'pack-sheet', actions: [] });
  m.foot.hidden = false;
  m.foot.replaceChildren(buyBtn);
  buyBtn.addEventListener('click', () => { m.close(null); setTimeout(() => buy.click(), 120); });
  return m;
}

/* ───────────────────────── Arrastrar con el dedo ───────────────────────── */
/**
 * Mantén pulsada una carta ≥ 220 ms y arrástrala: crea un fantasma y resalta el hueco bajo el dedo.
 *   opts: { items: () => [{ el, id }]  → resolver por elemento: itemOf(el) → id | null,
 *           slotAt(x, y) → { el, i } | null, onDrop(id, slotIndex), onStart(), onEnd() }
 * Antes de los 220 ms (o sin mantener) el gesto es un desplazamiento normal. Devuelve el limpiador.
 */
export function touchDrag(root, { itemOf, slotOf, onDrop, onStart, onEnd, hold = 220 } = {}) {
  let s = null, ghost = null, hot = null;
  const clear = () => { ghost?.remove(); ghost = null; hot?.classList.remove('over'); hot = null; document.body.classList.remove('is-dragging', 'is-touch-drag'); };
  const cancelOthers = () => {   // la pulsación larga de tooltip.js (350 ms) y la del menú contextual (500 ms) no deben saltar a mitad de arrastre
    try { window.dispatchEvent(new Event('touchcancel')); } catch { /* nada */ }
    try { document.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerType: 'touch' })); } catch { /* nada */ }
  };
  const down = (e) => {
    clear(); s = null;
    if (!isMob() || e.touches.length !== 1) return;
    const t = e.target instanceof Element ? e.target : null;
    if (!t || t.closest('button,a')) return;
    const found = itemOf(t);
    if (!found) return;
    const p = e.touches[0];
    s = { id: found.id, el: found.el, x: p.clientX, y: p.clientY, t: performance.now(), drag: false, armed: false };
    s.timer = setTimeout(() => { if (s) { s.armed = true; found.el.classList.add('pressed'); } }, hold);
  };
  const move = (e) => {
    if (!s) return;
    const p = e.touches[0], dx = p.clientX - s.x, dy = p.clientY - s.y;
    if (!s.drag) {
      if (Math.hypot(dx, dy) < 8) return;
      if (!s.armed) { clearTimeout(s.timer); s = null; return; }   // se movió antes de tiempo: es scroll
      s.drag = true; cancelOthers(); onStart?.(s.id);
      document.body.classList.add('is-dragging', 'is-touch-drag');
      const r = s.el.getBoundingClientRect();
      ghost = s.el.cloneNode(true);
      ghost.classList.add('drag-ghost'); ghost.classList.remove('pressed');
      ghost.removeAttribute('id'); ghost.style.width = r.width + 'px';
      document.body.append(ghost);
      navigator.vibrate?.(10);
    }
    if (e.cancelable) e.preventDefault();
    ghost.style.transform = `translate(${p.clientX - 40}px, ${p.clientY - 90}px) rotate(-4deg) scale(.82)`;
    const sl = slotOf(p.clientX, p.clientY);
    if (hot !== (sl?.el || null)) { hot?.classList.remove('over'); hot = sl?.el || null; hot?.classList.add('over'); }
  };
  const end = (e) => {
    if (!s) return;
    clearTimeout(s.timer);
    s.el.classList.remove('pressed');
    const was = s; s = null;
    if (was.drag) {
      const p = e.changedTouches?.[0], sl = p ? slotOf(p.clientX, p.clientY) : null;
      clear(); onEnd?.();
      if (sl) onDrop(was.id, sl.i);
      // el clic fantasma que sigue al toque no debe abrir el detalle
      const kill = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      window.addEventListener('click', kill, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', kill, true), 450);
    }
  };
  root.addEventListener('touchstart', down, { passive: true });
  root.addEventListener('touchmove', move, { passive: false });
  root.addEventListener('touchend', end, { passive: true });
  root.addEventListener('touchcancel', () => { if (s) { clearTimeout(s.timer); s.el.classList.remove('pressed'); } s = null; clear(); }, { passive: true });
  return () => { clear(); root.removeEventListener('touchstart', down); root.removeEventListener('touchmove', move); root.removeEventListener('touchend', end); };
}

/* ───────────────────────── Variantes de un Arcano ───────────────────────── */
const VARIANTS = [['bj', 'upright', 'Blackjack', 'Derecho'], ['bj', 'reversed', 'Blackjack', 'Invertido'], ['holdem', 'upright', "Hold'em", 'Derecho'], ['holdem', 'reversed', "Hold'em", 'Invertido']];
/**
 * Las 4 variantes de un Arcano: pestañas arriba y carrusel con snap debajo (se sincronizan).
 *   onChange(game, orient) se llama al cambiar de variante (la carta grande se voltea si es invertida).
 */
export function variantPager(a, { onChange, start = 0, level = 1 } = {}) {
  const panes = h('div.vp-panes', { role: 'presentation' });
  const tabs = h('div.vp-tabs', { role: 'tablist', 'aria-label': 'Variantes del Arcano' });
  const tabEls = [], paneEls = [];
  let cur = -1, lock = 0;
  VARIANTS.forEach(([g, o, gl, ol], i) => {
    const up = o === 'upright';
    const t = h('button.vp-tab.' + o, { type: 'button', role: 'tab', onClick: () => go(i, true) }, h('b', gl), h('small', ol));
    const p = h('section.vp-pane.fx-box.' + o, { role: 'tabpanel', 'aria-label': `${gl} · ${ol}` },
      h('div.fx-head', h('span', { html: icon(up ? 'arrowup' : 'swap', 18) }), `${gl} · ${up ? 'Derecho: te beneficia' : 'Invertido: maldice a un rival o a la banca'}`),
      arcanaTextInto(h('p'), a.id, g, o, level));
    tabEls.push(t); paneEls.push(p); tabs.append(t); panes.append(p);
  });
  function mark(i) {
    if (i === cur) return;
    cur = i;
    tabEls.forEach((t, k) => { t.classList.toggle('on', k === i); t.setAttribute('aria-selected', k === i); });
    onChange?.(VARIANTS[i][0], VARIANTS[i][1]);
  }
  function go(i, scroll) {
    mark(i);
    if (scroll) { lock = performance.now(); panes.scrollTo({ left: paneEls[i].offsetLeft, behavior: reduced() ? 'auto' : 'smooth' }); }
  }
  panes.addEventListener('scroll', () => {
    if (performance.now() - lock < 500) return;
    mark(clamp(Math.round(panes.scrollLeft / Math.max(1, panes.clientWidth)), 0, 3));
  }, { passive: true });
  const el = h('div.vp', tabs, panes);
  requestAnimationFrame(() => { mark(start); });
  return { el, go: (i) => go(i, true), current: () => VARIANTS[cur] };
}
