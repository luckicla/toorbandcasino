// Tooltip rico de arcanos por delegación global (se instala solo al importarse; ui.js lo importa).
//   · Ratón: pasar ~200 ms por una carta → aparece; pasar a otra carta la cambia al instante; salir de la carta
//     (sin entrar en la ficha) → se va; clic (en un elemento no interactivo) o Mayús+clic → se fija; otro clic o Esc → se quita.
//     Sin fichas «huérfanas»: se cancela la apertura pendiente al salir, y un vigilante cierra la ficha si la carta
//     se elimina/re-renderiza bajo el puntero, si el ratón ya no está encima, al hacer scroll o al perder el foco.
//   · Teclado: foco en la carta → aparece; «?» la fija; Esc cierra.
//   · Táctil: pulsación larga de 350 ms (el menú contextual usa 500 ms) o toque en una insignia «?» (.tbc-q).
// Detecta cartas por [data-arcana] o, si no existe, por un <svg role="img" aria-label="Nombre del arcano"> (arcanaSVG),
// subiendo por los ancestros mientras el contenedor siga siendo «del tamaño de una carta».
// Niveles: [data-level] > texto de .fc-lv (mesa) > colección del usuario (consulta perezosa, 20 s de caché).
// Modo: clase tbl-blackjack / tbl-holdem del ancestro, o [data-mode].
import { ARCANA } from '../shared/arcana.js';

const DELAY = 200, HIDE_DELAY = 60, WATCH_MS = 160, LONG_PRESS = 350, MOVE_TOL = 10;
const CSS_HREF = new URL('../css/explain.css', import.meta.url).href;
const NAME2ID = new Map(ARCANA.map((a) => [a.name, a.id]));
const IDS = new Set(ARCANA.map((a) => a.id));
const ROMAN2N = { I: 1, II: 2, III: 3 };

let tipEl = null, cur = null, showT = 0, hideT = 0, lib = null, cssP = null;
let gen = 0, pendingEl = null, watchT = 0; // gen: invalida aperturas asíncronas; pendingEl: carta con apertura en espera
let swallowNext = false, lpTimer = 0, lpStart = null, lastLP = 0;
let levels = null, levelsAt = 0, levelsBusy = false;
let shadow = null;
const inRect = (r, x, y) => !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// Móvil táctil: la ficha fijada es una hoja inferior (CSS .xtip.sheet) con las acciones del menú contextual (mismo MQ que css/mobile-shop.css)
const SHEET_MQ = '(pointer: coarse) and (max-width: 820px), (pointer: coarse) and (max-height: 520px)';
const sheetMode = () => !!window.matchMedia?.(SHEET_MQ).matches;

/* ── carga perezosa ── */
function ensureCss() {
  if (cssP) return cssP;
  cssP = new Promise((res) => {
    if ([...document.styleSheets].some((s) => (s.href || '').includes('/css/explain.css'))) return res();
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = CSS_HREF;
    l.onload = l.onerror = () => res();
    document.head.append(l);
    setTimeout(res, 2500);
  });
  return cssP;
}
export const ensureExplainCss = ensureCss;
async function ensureLib() {
  if (!lib) lib = await import('./explain/arcana.js');
  await ensureCss();
  return lib;
}

/* ── detección ── */
const interactive = (el) => !!el.closest('button,a[href],input,select,textarea,[role="button"],summary,label');
function cardLike(box, svgBox) {
  if (!svgBox.width || !svgBox.height) return false;
  return box.width <= svgBox.width * 1.7 + 12 && box.height <= svgBox.height * 1.9 + 12;
}
export function findAnchor(t) {
  if (!(t instanceof Element)) return null;
  if (t.closest('.xtip,.xa,[data-notip],.tbl-fx,.cast,.op-cards .dim,.oc:not(.flipped),.cz-card:not(.revealed)')) return null; // nada de spoilers en cartas sin revelar
  const q = t.closest('[data-arcana],.ctile[data-arc]');
  const qid = q && (q.dataset.arcana || q.dataset.arc);
  if (q && IDS.has(qid)) return { el: q, id: qid, rectEl: q };
  let el = t.closest('svg[role="img"][aria-label]') || t; // las escenas del arte anidan muchos <g>
  for (let d = 0; el && el !== document.body && d < 8; d++, el = el.parentElement) {
    let svg = el.matches?.('svg[role="img"][aria-label]') ? el : el.querySelector?.('svg[role="img"][aria-label]');
    // primer svg de arcano dentro de este ancestro
    if (svg && !NAME2ID.has(svg.getAttribute('aria-label'))) {
      svg = [...el.querySelectorAll('svg[role="img"][aria-label]')].find((s) => NAME2ID.has(s.getAttribute('aria-label'))) || null;
    }
    if (!svg) continue;
    const id = NAME2ID.get(svg.getAttribute('aria-label'));
    if (!id) continue;
    const sb = svg.getBoundingClientRect(), eb = el.getBoundingClientRect();
    if (!cardLike(eb, sb)) return null;
    return { el, id, rectEl: svg.parentElement && cardLike(svg.parentElement.getBoundingClientRect(), sb) ? el : svg };
  }
  return null;
}
function modeOf(el) {
  const m = el.closest('[data-mode]')?.dataset.mode;
  if (m) return m === 'blackjack' ? 'bj' : m;
  if (el.closest('.tbl-blackjack')) return 'bj';
  if (el.closest('.tbl-holdem')) return 'holdem';
  return null;
}
function levelOf(el, id) {
  const d = el.closest('[data-level]')?.dataset.level;
  if (d && +d >= 1 && +d <= 3) return +d;
  const lv = el.querySelector?.('.fc-lv')?.textContent?.trim();
  if (lv && ROMAN2N[lv]) return ROMAN2N[lv];
  return levels?.[id] || null;
}
async function loadLevels() {
  if (levelsBusy || (levels && Date.now() - levelsAt < 20000)) return;
  levelsBusy = true;
  try {
    const { store } = await import('./store.js');
    if (!store.user) return;
    const { A } = await import('./api.js');
    const c = await A.collection();
    levels = Object.fromEntries((c.cards || []).map((x) => [x.id, x.level || 1]));
    levelsAt = Date.now();
  } catch { /* sin sesión o sin red: no se resalta el nivel */ } finally { levelsBusy = false; }
}

/* ── tooltip ── */
function build() {
  if (tipEl) return tipEl;
  tipEl = document.createElement('div');
  tipEl.className = 'xtip';
  tipEl.id = 'xtip';
  tipEl.setAttribute('role', 'tooltip');
  tipEl.addEventListener('pointerenter', () => clearTimeout(hideT));
  tipEl.addEventListener('pointerleave', () => { if (cur && !cur.pinned) scheduleHide(); }); // (sin fijar, la ficha no recibe el ratón: ver explain.css)
  document.body.append(tipEl);
  return tipEl;
}

function place(a) {
  const tip = tipEl, vw = document.documentElement.clientWidth, vh = window.innerHeight, M = 8;
  tip.style.maxHeight = vh - 2 * M + 'px';
  const ar = (a.rectEl || a.el).getBoundingClientRect();
  const w = tip.offsetWidth, hgt = tip.offsetHeight;
  let x, y, side = 'r';
  if (vw < 640) { // móvil: centrada, encima o debajo de la carta
    x = (vw - w) / 2;
    const below = ar.bottom + 10, above = ar.top - 10 - hgt;
    if (below + hgt <= vh - M) { y = below; side = 'b'; } else if (above >= M) { y = above; side = 't'; } else { y = Math.max(M, (vh - hgt) / 2); side = 'c'; }
  } else {
    const room = { r: vw - ar.right - M, l: ar.left - M };
    if (room.r >= w + 10) { x = ar.right + 10; side = 'r'; } else if (room.l >= w + 10) { x = ar.left - 10 - w; side = 'l'; } else {
      x = ar.left + ar.width / 2 - w / 2; side = 'b';
    }
    if (side === 'b') {
      const below = ar.bottom + 10, above = ar.top - 10 - hgt;
      y = below + hgt <= vh - M ? below : above >= M ? above : (vh - hgt) / 2;
      if (y === above) side = 't';
    } else y = ar.top + ar.height / 2 - hgt / 2;
  }
  x = Math.min(Math.max(M, x), Math.max(M, vw - w - M));
  y = Math.min(Math.max(M, y), Math.max(M, vh - hgt - M));
  tip.style.left = Math.round(x) + 'px';
  tip.style.top = Math.round(y) + 'px';
  tip.dataset.side = side;
}

async function open(a, { pinned = false, force = false, src = 'mouse' } = {}) {
  clearTimeout(showT); clearTimeout(hideT); pendingEl = null;
  if (!force && cur && cur.el === a.el && cur.pinned === pinned && tipEl?.classList.contains('on')) return;
  const my = ++gen;
  const lb = await ensureLib();
  // Mientras se cargaba el módulo el ratón pudo salir, o la carta desaparecer: no abrir fichas huérfanas.
  if (my !== gen || !a.el.isConnected) return;
  if (!pinned && src === 'mouse' && !hoverOk(a.el)) return;
  if (cur?.el && cur.el !== a.el) { cur.el.removeAttribute?.('aria-describedby'); cur.el.removeAttribute?.('data-tip-open'); }
  const mode = modeOf(a.el);
  const level = levelOf(a.el, a.id);
  const omen = !!a.el.closest('.omen');
  const tip = build();
  cur = { ...a, pinned, src };
  const sheet = pinned && sheetMode();
  tip.className = 'xtip' + (pinned ? ' pinned' : '') + (sheet ? ' sheet' : '');
  tip.style.transform = '';
  tip.setAttribute('role', pinned ? 'dialog' : 'tooltip');
  tip.replaceChildren();
  const body = document.createElement('div');
  lb.renderArcanaExplainer(body, a.id, { level, mode, omen });
  tip.append(body);
  if (pinned) {
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'xtip-x'; x.setAttribute('aria-label', 'Cerrar');
    x.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    x.addEventListener('click', (e) => { e.stopPropagation(); hide(true); });
    tip.append(x);
    if (sheet) { tip.prepend(sheetGrip(tip)); addActions(tip, body, a); }
  } else {
    const pin = document.createElement('button');
    pin.type = 'button'; pin.className = 'xtip-pin'; pin.title = 'Fijar (clic · Mayús+clic · tecla «?»)'; pin.setAttribute('aria-label', 'Fijar explicación');
    pin.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6l-1 6 3 3H7l3-3zM12 12v9"/></svg>';
    pin.addEventListener('click', (e) => { e.stopPropagation(); if (cur) open(cur, { pinned: true }); });
    tip.append(pin);
  }
  a.el.setAttribute?.('aria-describedby', 'xtip');
  a.el.setAttribute?.('data-tip-open', '');
  tip.style.visibility = 'hidden';
  tip.classList.add('on');
  tip.style.left = '0px'; tip.style.top = '0px';
  place(cur);
  tip.style.visibility = '';
  watch();
  if (!levelOf(a.el, a.id)) loadLevels().then(() => { if (cur && cur.el === a.el && levels?.[a.id]) open({ el: a.el, id: a.id, rectEl: a.rectEl }, { pinned: cur.pinned, force: true, src: cur.src }); });
  if (pinned) tip.focus?.({ preventScroll: true });
}

/* ── vigilante anti-huérfanas ── */
const tipHot = () => !!tipEl && tipEl.matches(':hover');
function hoverOk(el) { try { return el.isConnected && (el.matches(':hover') || tipHot()); } catch { return true; } }
function watch() {
  if (watchT) return;
  watchT = setInterval(() => {
    if (!cur || !tipEl?.classList.contains('on')) { clearInterval(watchT); watchT = 0; return; }
    if (!cur.el.isConnected) { hide(true); return; } // la carta se eliminó o se volvió a pintar bajo el ratón
    if (!cur.pinned && cur.src === 'mouse' && !hoverOk(cur.el)) hide(); // el ratón ya no está sobre la carta ni sobre la ficha
  }, WATCH_MS);
}

/** Asa de la hoja: arrastrar hacia abajo la cierra. */
function sheetGrip(tip) {
  const g = document.createElement('div');
  g.className = 'xtip-grip'; g.setAttribute('aria-hidden', 'true'); g.innerHTML = '<i></i>';
  let y0 = null, dy = 0, t0 = 0;
  g.addEventListener('pointerdown', (e) => { y0 = e.clientY; dy = 0; t0 = performance.now(); tip.style.transition = 'none'; try { g.setPointerCapture(e.pointerId); } catch { /* sin captura */ } });
  g.addEventListener('pointermove', (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); tip.style.transform = `translateY(${dy}px)`; });
  const end = () => {
    if (y0 == null) return;
    const fast = dy / Math.max(1, performance.now() - t0) > 0.6;
    y0 = null; tip.style.transition = '';
    if (dy > 90 || fast) hide(true); else tip.style.transform = '';
  };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  return g;
}

/** Acciones del menú contextual de esa carta dentro de la ficha táctil (la pulsación larga ya no abre el menú aparte). */
async function addActions(tip, body, a) {
  try {
    const { contextSpecFor } = await import('./contextmenu.js');
    const spec = await contextSpecFor(a.el);
    if (!spec || !tip.isConnected || cur?.el !== a.el) return;
    const items = spec.items.filter((it) => it && !it.separator && !it.heading && !it.submenu);
    if (!items.length) return;
    const box = document.createElement('div');
    box.className = 'xtip-acts';
    const h = document.createElement('div');
    h.className = 'xtip-acts-h'; h.textContent = 'Acciones'; if (spec.subtitle) { const s = document.createElement('small'); s.textContent = spec.subtitle; h.append(s); }
    box.append(h);
    for (const it of items) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'xtip-act' + (it.danger ? ' danger' : ''); b.disabled = !!it.disabled;
      const lab = document.createElement('span'); lab.textContent = it.label; b.append(lab);
      if (it.hint) { const sm = document.createElement('small'); sm.textContent = it.hint; b.append(sm); }
      b.addEventListener('click', async (e) => { e.stopPropagation(); hide(true); try { await it.onSelect?.(); } catch (err) { console.error('[tooltip acción]', err); } });
      box.append(b);
    }
    body.after(box);
  } catch (e) { /* sin menú: solo la ficha */ }
}

export function hide(force = false) {
  clearTimeout(showT); clearTimeout(hideT); pendingEl = null; gen++;
  if (!cur || !tipEl) return;
  if (cur.pinned && !force) return;
  cur.el?.removeAttribute?.('aria-describedby');
  cur.el?.removeAttribute?.('data-tip-open');
  const was = cur;
  cur = null;
  tipEl.classList.remove('on', 'pinned');
  clearInterval(watchT); watchT = 0;
  if (was.pinned && was.el?.isConnected && document.activeElement && tipEl.contains(document.activeElement)) { try { was.el.focus?.({ preventScroll: true }); } catch { /* nada */ } }
}
const scheduleHide = () => { clearTimeout(hideT); hideT = setTimeout(() => hide(), HIDE_DELAY); };
const cancelShow = () => { clearTimeout(showT); pendingEl = null; gen++; };
const scheduleShow = (a, ms = DELAY) => { clearTimeout(showT); clearTimeout(hideT); pendingEl = a.el; showT = setTimeout(() => open(a), ms); };

/** API pública para código que quiera abrir el tooltip a mano (p. ej. insignias «?»). */
export function showArcanaTip(el, id, opts = {}) {
  if (!IDS.has(id)) return;
  return open({ el, id, rectEl: el }, { pinned: !!opts.pinned });
}
export const hideArcanaTip = () => hide(true);

/** Insignia «?» táctil para una carta: <span class="tbc-q" data-arcana-q="id">. Visible solo en pantallas táctiles (CSS). */
export function explainBadge(id) {
  const b = document.createElement('span');
  b.className = 'tbc-q'; b.dataset.arcanaQ = id; b.setAttribute('role', 'button'); b.setAttribute('aria-label', 'Qué hace este arcano'); b.title = 'Qué hace este arcano';
  b.textContent = '?';
  return b;
}

/* ── eventos ── */
let installed = false;
export function installTooltips() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  const fine = (e) => e.pointerType !== 'touch';

  document.addEventListener('pointerover', (e) => {
    if (!fine(e)) return;
    const t = e.target;
    if (t instanceof Element && t.closest('.xtip')) { if (cur?.pinned) clearTimeout(hideT); return; }
    if (shadow && inRect(shadow, e.clientX, e.clientY)) { cancelShow(); return; }
    const a = findAnchor(t);
    if (!a) { cancelShow(); if (cur && !cur.pinned) scheduleHide(); return; }
    if (cur && cur.el === a.el) { clearTimeout(hideT); return; }
    if (cur?.pinned) { cancelShow(); return; }
    if (cur) { cancelShow(); open(a); return; } // de una carta a otra: cambio al instante
    scheduleShow(a);
  }, true);

  // Comprobación geométrica en cada movimiento: si el ratón ya no está dentro de la carta de la ficha (aunque la ficha la tape
  // o tape otra carta), la ficha se quita al momento y, si debajo hay otra carta, se abre la suya tras la espera normal.
  let mvRaf = 0, mv = null;
  const checkMove = () => {
    mvRaf = 0;
    if (!mv) return;
    const { x, y } = mv;
    if (shadow) { // el ratón estaba sobre la ficha: hasta que salga de esa zona no se vuelve a abrir nada
      if (inRect(shadow, x, y)) return;
      shadow = null;
      const under = document.elementFromPoint(x, y);
      const a = under ? findAnchor(under) : null;
      if (a) scheduleShow(a);
      return;
    }
    if (!cur || cur.pinned || cur.src !== 'mouse') return;
    if (tipEl?.classList.contains('on')) { // ratón encima de la placa de info → se quita, aunque tape su propia carta
      const tr = tipEl.getBoundingClientRect();
      if (inRect(tr, x, y)) { shadow = tr; hide(); return; }
    }
    if (inRect(cur.el.getBoundingClientRect(), x, y)) return;
    hide();
    const under = document.elementFromPoint(x, y);
    const a = under && !under.closest('.xtip') ? findAnchor(under) : null;
    if (a) scheduleShow(a);
  };
  document.addEventListener('pointermove', (e) => { if (!fine(e)) return; mv = { x: e.clientX, y: e.clientY }; if (!mvRaf) mvRaf = requestAnimationFrame(checkMove); }, { capture: true, passive: true });

  // Salir de la carta: cancela la apertura pendiente y programa el cierre (salvo que el puntero pase a la ficha o a otra parte de la carta).
  document.addEventListener('pointerout', (e) => {
    if (!fine(e)) return;
    const from = e.target, to = e.relatedTarget instanceof Element ? e.relatedTarget : null;
    if (!(from instanceof Element)) return;
    if (pendingEl && pendingEl.contains(from) && !(to && pendingEl.contains(to))) cancelShow();
    if (cur && !cur.pinned && cur.el.contains(from) && !(to && cur.el.contains(to))) scheduleHide();
  }, true);

  document.addEventListener('pointerleave', (e) => { if (e.target === document.documentElement) { cancelShow(); if (cur && !cur.pinned) scheduleHide(); } }, true);
  window.addEventListener('blur', () => { cancelShow(); if (cur && !cur.pinned && cur.src === 'mouse') hide(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelShow(); if (cur && !cur.pinned) hide(); } });

  // Teclado (los oyentes de captura van en window: corren antes que los de document, p. ej. contextmenu.js)
  document.addEventListener('focusin', (e) => {
    const t = e.target;
    if (!(t instanceof Element) || t.closest('.xtip')) return;
    if (!t.matches(':focus-visible')) return;
    const a = findAnchor(t);
    if (a) { clearTimeout(showT); clearTimeout(hideT); pendingEl = a.el; showT = setTimeout(() => open(a, { src: 'kb' }), 150); } else if (cur && !cur.pinned) scheduleHide();
  });
  document.addEventListener('focusout', (e) => { if (cur && !cur.pinned && cur.el.contains(e.target)) { clearTimeout(showT); scheduleHide(); } });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && cur) { hide(true); return; }
    if ((e.key === '?' || (e.key === '/' && e.shiftKey)) && cur && !cur.pinned && !e.ctrlKey && !e.metaKey) { e.preventDefault(); open({ ...cur }, { pinned: true, src: cur.src }); }
  }, true);

  // Clic: insignias, Mayús+clic y fijado; clic fuera cierra lo fijado
  window.addEventListener('click', (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (swallowNext) { swallowNext = false; e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); return; } // el clic que cierra una pulsación larga
    const q = t.closest('.tbc-q');
    if (q) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      const host = q.closest('[data-arcana]') || q.parentElement;
      const id = q.dataset.arcanaQ || host?.dataset.arcana || findAnchor(host)?.id;
      if (id && IDS.has(id)) open({ el: host, id, rectEl: host }, { pinned: true });
      return;
    }
    if (t.closest('.xtip')) return;
    const a = findAnchor(t);
    if (a && e.shiftKey) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); open(a, { pinned: true }); return; }
    if (a && !interactive(t) && cur && cur.el === a.el && !cur.pinned) { open(a, { pinned: true }); return; }
    if (cur?.pinned) {
      const was = cur;
      hide(true);
      if (a && a.el === was.el && !interactive(t) && fine(e) && e.pointerType !== '') open(a); // desfijar: sigue visible mientras el ratón esté encima
    }
  }, true);

  // Táctil: pulsación larga
  window.addEventListener('pointerdown', (e) => {
    swallowNext = false; // gesto nuevo
    if (e.pointerType !== 'touch') { if (cur?.pinned && e.target instanceof Element && !e.target.closest('.xtip')) { /* el clic lo cierra */ } return; }
    clearTimeout(lpTimer);
    const t = e.target;
    if (!(t instanceof Element) || t.closest('.xtip,.tbc-q')) return;
    if (cur?.pinned && !t.closest('.xtip')) { hide(true); }
    const a = findAnchor(t);
    if (!a) return;
    lpStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    lpTimer = setTimeout(() => {
      lpTimer = 0; lastLP = performance.now();
      swallowNext = true;
      open(a, { pinned: true });
      // Cancela el temporizador del menú contextual (500 ms) y cualquier gesto en curso.
      try { a.el.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: e.pointerId, pointerType: 'touch' })); } catch { /* nada */ }
      navigator.vibrate?.(12);
    }, LONG_PRESS);
  }, true);
  const cancelLP = () => { clearTimeout(lpTimer); lpTimer = 0; };
  // Chrome puede emitir pointercancel nada más empezar el toque (y otra vez al saltar el menú nativo):
  // el fin real del gesto lo marcan pointerup / touchend / touchcancel, y el movimiento, touchmove o scroll.
  window.addEventListener('pointerup', cancelLP, true);
  window.addEventListener('touchend', cancelLP, true);
  window.addEventListener('touchcancel', cancelLP, true);
  window.addEventListener('scroll', (e) => { if (lpTimer && (e.target === document || e.target === document.scrollingElement)) cancelLP(); }, true);
  const moved = (x, y) => lpTimer && lpStart && Math.hypot(x - lpStart.x, y - lpStart.y) > MOVE_TOL;
  window.addEventListener('pointermove', (e) => { if (moved(e.clientX, e.clientY)) cancelLP(); }, true);
  window.addEventListener('touchmove', (e) => { const t = e.touches[0]; if (t && moved(t.clientX, t.clientY)) cancelLP(); }, { capture: true, passive: true });
  // El menú nativo/contextual que algunos navegadores lanzan tras una pulsación larga no debe pisar al tooltip.
  window.addEventListener('contextmenu', (e) => {
    if (performance.now() - lastLP < 1200 || (lpTimer && findAnchor(e.target))) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  window.addEventListener('resize', () => { if (cur) place(cur); });
  window.addEventListener('scroll', (e) => {
    if (!cur || (e.target instanceof Element && e.target.closest('.xtip'))) return;
    if (!cur.el.isConnected || !cur.pinned) hide(true); else place(cur); // al desplazar, la ficha de ratón se va; la fijada se recoloca
  }, true);
  window.addEventListener('hashchange', () => hide(true));
}

installTooltips();
