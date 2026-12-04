// Utilidades de interfaz: hiperscript, toasts, modales, estados de carga/error.
import { icon, coin } from './icons.js';
import { quality } from './quality.js';
import './tooltip.js'; // tooltip rico de arcanos por delegación global (se autoinstala)

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const fmt = (n) => (Number(n) || 0).toLocaleString('es-ES');
export const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const TAG_RE = /^([a-z][a-z0-9-]*)?((?:[.#][\w-]+)*)$/i;

/** h('div.clase#id', {props}, ...hijos) → HTMLElement. Los strings van como texto (seguro). */
export function h(spec, props, ...kids) {
  if (props instanceof Node || typeof props === 'string' || typeof props === 'number' || Array.isArray(props)) {
    kids.unshift(props);
    props = null;
  }
  const m = TAG_RE.exec(spec) || [null, 'div', ''];
  const el = document.createElement(m[1] || 'div');
  for (const part of m[2].match(/[.#][\w-]+/g) || []) {
    if (part[0] === '.') el.classList.add(part.slice(1));
    else el.id = part.slice(1);
  }
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class' || k === 'className') el.className += (el.className ? ' ' : '') + (Array.isArray(v) ? v.filter(Boolean).join(' ') : v);
      else if (k === 'style') {
        if (typeof v === 'string') el.style.cssText += v;
        else for (const [sk, sv] of Object.entries(v)) sk.startsWith('--') ? el.style.setProperty(sk, sv) : (el.style[sk] = sv);
      } else if (k === 'html') el.innerHTML = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  append(el, kids);
  return el;
}

export function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false || k === true) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

/** Convierte una cadena SVG/HTML de confianza (arte propio) en elemento. */
export function fromHTML(html, cls = '') {
  const d = document.createElement('div');
  if (cls) d.className = cls;
  d.innerHTML = html || '';
  return d;
}

export function debounce(fn, ms = 250) {
  let t;
  const f = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  f.cancel = () => clearTimeout(t);
  return f;
}

export function safeImgSrc(url) {
  return typeof url === 'string' && /^(data:image\/(png|jpe?g|webp);base64,|\/|https?:\/\/)/i.test(url) ? url : '';
}

/** Avatar redondo con marco; sin foto muestra la inicial grabada. */
export function avatar(user, size = 48, extraClass = '') {
  const name = (user?.displayName || user?.username || '?').trim();
  const el = h('span.avatar' + (extraClass ? '.' + extraClass : ''), { style: { '--av': size + 'px' } });
  const src = safeImgSrc(user?.avatarUrl);
  if (src) {
    const img = h('img', { src, alt: '', loading: 'lazy', draggable: 'false' });
    img.addEventListener('error', () => { img.remove(); el.append(h('b', name[0]?.toUpperCase() || '?')); });
    el.append(img);
  } else el.append(h('b', name[0]?.toUpperCase() || '?'));
  return el;
}

/** Cuenta animada de un número dentro de un elemento. */
export function countTo(el, to, ms = 700) {
  const from = Number(el.dataset.val ?? to) || 0;
  el.dataset.val = to;
  if (from === to || reducedMotion()) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const step = (t) => {
    const k = clamp((t - t0) / ms, 0, 1);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(Math.round(from + (to - from) * e));
    if (k < 1 && el.isConnected) requestAnimationFrame(step); else el.textContent = fmt(to);
  };
  requestAnimationFrame(step);
}

export function obolos(n, { size = 20, cls = '' } = {}) {
  return h('span.obolos' + (cls ? '.' + cls : ''), h('span.coin-ico', { html: coin(size) }), h('b', fmt(n)));
}

/* ───────── Toasts ───────── */
export function toast(msg, type = 'info', ms = 3800) {
  const host = $('#toasts');
  if (!host) return;
  const ico = { ok: 'check', err: 'skull', info: 'eye', warn: 'info' }[type] || 'eye';
  const t = h('div.toast.t-' + type, { role: 'status' }, h('span.toast-ico', { html: icon(ico, 20) }), h('span.toast-msg', msg));
  host.append(t);
  while (host.children.length > 4) host.firstChild.remove();
  requestAnimationFrame(() => t.classList.add('in'));
  const kill = () => { t.classList.remove('in'); t.classList.add('out'); setTimeout(() => t.remove(), 400); };
  t.addEventListener('click', kill);
  setTimeout(kill, ms);
}
export const toastError = (e, fallback = 'Algo salió mal en el más allá.') => toast(e?.message || fallback, 'err', 5000);

/* ───────── Modales ───────── */
const modalStack = [];
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && modalStack.length) {
    const top = modalStack[modalStack.length - 1];
    if (top.dismissible) top.close(null);
  }
});

export function openModal({ title = '', content = null, actions = [], className = '', dismissible = true, onClose = null, wide = false } = {}) {
  const body = h('div.modal-body', content);
  const xBtn = !title && dismissible ? h('button.icon-btn.modal-x', { type: 'button', 'aria-label': 'Cerrar', html: icon('close', 20), onClick: () => api.close(null) }) : null;
  const foot = h('footer.modal-foot');
  const box = h('div.modal.noir' + (wide ? '.wide' : '') + (className ? '.' + className.split(' ').join('.') : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    title ? h('header.modal-head', h('h2', title), dismissible && h('button.icon-btn', { type: 'button', 'aria-label': 'Cerrar', html: icon('close', 20), onClick: () => api.close(null) })) : null,
    xBtn, body, foot);
  const backdrop = h('div.modal-backdrop', box);
  const prevFocus = document.activeElement;
  let closed = false;
  const api = {
    el: box, body, foot, dismissible,
    close(result = null) {
      if (closed) return;
      closed = true;
      const i = modalStack.indexOf(api);
      if (i >= 0) modalStack.splice(i, 1);
      backdrop.classList.remove('in');
      backdrop.classList.add('out');
      setTimeout(() => backdrop.remove(), 260);
      if (!modalStack.length) document.body.classList.remove('modal-open');
      try { prevFocus?.focus?.({ preventScroll: true }); } catch {}
      onClose?.(result);
    },
    setActions(list) {
      clear(foot);
      for (const a of list) {
        const b = h('button.btn' + (a.kind ? '.' + a.kind : ''), { type: 'button', disabled: a.disabled }, a.label);
        b.addEventListener('click', async () => {
          if (a.onClick) {
            b.disabled = true;
            try { const r = await a.onClick(api); if (r === false) { b.disabled = false; return; } } catch (e) { toastError(e); b.disabled = false; return; }
          }
          if (a.close !== false) api.close(a.value ?? true);
          else b.disabled = false;
        });
        foot.append(b);
      }
      foot.hidden = !list.length;
    },
  };
  api.setActions(actions);
  if (dismissible) backdrop.addEventListener('pointerdown', (e) => { if (e.target === backdrop) api.close(null); });
  document.body.append(backdrop);
  document.body.classList.add('modal-open');
  modalStack.push(api);
  requestAnimationFrame(() => {
    backdrop.classList.add('in');
    (box.querySelector('[autofocus], input, textarea, select') || box.querySelector('.btn') || box).focus?.({ preventScroll: true });
  });
  return api;
}

export function confirmDialog({ title = '¿Seguro?', text = '', confirmLabel = 'Aceptar', cancelLabel = 'Cancelar', danger = false } = {}) {
  return new Promise((resolve) => {
    openModal({
      title, content: h('p.modal-text', text), onClose: (r) => resolve(r === true),
      actions: [{ label: cancelLabel, kind: 'ghost', value: false }, { label: confirmLabel, kind: danger ? 'crimson' : 'gold', value: true }],
    });
  });
}

/* ───────── Estados ───────── */
export function loading(text = 'Consultando los astros…') {
  return h('div.state.state-loading', h('div.loader', { html: '<i></i><i></i><i></i>' }), h('p', text));
}
export function errorState(err, retry) {
  const msg = typeof err === 'string' ? err : err?.message || 'Los espíritus no responden.';
  return h('div.state.state-error', h('div.state-ico', { html: icon('skull', 44) }), h('p', msg),
    retry && h('button.btn.sm', { type: 'button', onClick: retry }, h('span', { html: icon('refresh', 16) }), 'Reintentar'));
}
export function emptyState(text, sub, action) {
  return h('div.state.state-empty', h('div.state-ico', { html: icon('moon', 40) }), h('p', text), sub && h('small', sub), action);
}

/** Botón con estado de "ocupado": envuelve una función async. */
export function busy(btn, fn) {
  return async (...a) => {
    if (btn.disabled) return;
    btn.disabled = true;
    btn.classList.add('is-busy');
    try { return await fn(...a); } finally { btn.disabled = false; btn.classList.remove('is-busy'); }
  };
}

/**
 * Inclinación 3D con brillo especular que sigue al cursor. Devuelve limpiador.
 * Coste casi nulo: la caja del elemento se mide una vez al entrar (no en cada movimiento), todos los pointermove de un
 * fotograma se funden en UNA escritura en rAF, y solo se tocan variables CSS que el CSS usa en `transform`/`opacity`
 * (--rx/--ry giran la capa, --gx/--gy desplazan el brillo ya pintado, --dist su opacidad): nada se repinta.
 * Solo con calidad Alta (quality.fx.tilt); en Media/Baja no hay inclinación continua (el CSS pone un :hover estático).
 */
export function tilt(el, { max = 14, onMove, rig = null } = {}) {
  // `rig` (js/tiltrig.js): escribe transform/opacity directamente en unas pocas capas y NO toca variables CSS del elemento
  // (más barato: no cambia nada heredado). Sin `rig` se mantienen las variables --rx/--ry/--mx/--my/--dist de siempre.
  let raf = 0, rect = null, px = 0, py = 0, active = false, lk = '';
  const put = (k, v) => el.style.setProperty(k, v);
  const set = (nx, ny) => {
    const rx = (-ny * max).toFixed(1), ry = (nx * max).toFixed(1);
    const key = rx + '|' + ry;
    if (key === lk) return;                  // mismo píxel de inclinación: nada que escribir
    lk = key;
    const dist = Math.min(1, Math.hypot(nx, ny));
    if (rig) rig(nx, ny, dist, rx, ry);
    else {
      put('--ry', ry + 'deg'); put('--rx', rx + 'deg');
      put('--gx', nx.toFixed(3)); put('--gy', ny.toFixed(3));
      put('--mx', ((nx + 1) * 50).toFixed(1) + '%'); put('--my', ((ny + 1) * 50).toFixed(1) + '%');
      put('--dist', dist.toFixed(3));
    }
    onMove?.(nx, ny);
  };
  const frame = () => {
    raf = 0;
    if (!active) return;
    if (!rect) rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    set(clamp(((px - rect.left) / rect.width) * 2 - 1, -1.2, 1.2), clamp(((py - rect.top) / rect.height) * 2 - 1, -1.2, 1.2));
  };
  const invalidate = () => { rect = null; };
  const move = (e) => { if (!active) return; px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(frame); };
  const enter = () => {
    if (!quality.fx.tilt) return;
    active = true; rect = el.getBoundingClientRect(); el.classList.add('is-tilting');
    window.addEventListener('scroll', invalidate, { passive: true, capture: true }); window.addEventListener('resize', invalidate, { passive: true });
  };
  const leave = () => {
    if (!active) return;
    active = false; el.classList.remove('is-tilting'); cancelAnimationFrame(raf); raf = 0; rect = null;
    window.removeEventListener('scroll', invalidate, { capture: true }); window.removeEventListener('resize', invalidate);
    lk = ''; set(0, 0);
    if (!rig) { put('--mx', '50%'); put('--my', '40%'); put('--gx', '0'); put('--gy', '0'); }
    else if (!quality.fx.tilt) rig(null);     // calidad bajada: las capas vuelven al CSS (pose de :hover de Media / plano de Baja)
  };
  el.addEventListener('pointermove', move, { passive: true });
  el.addEventListener('pointerenter', enter);
  el.addEventListener('pointerleave', leave);
  const offQ = quality.onChange(() => { if (!quality.fx.tilt) { leave(); rig?.(null); } });   // al bajar la calidad se suelta la inclinación
  if (!rig) { set(0, 0); put('--gx', '0'); put('--gy', '0'); }
  return () => { offQ(); leave(); el.removeEventListener('pointermove', move); el.removeEventListener('pointerenter', enter); el.removeEventListener('pointerleave', leave); cancelAnimationFrame(raf); };
}

/** Giroscopio → inclinación (móvil). Pide permiso en iOS tras un gesto. */
export function gyroTilt(targets) {
  if (!('DeviceOrientationEvent' in window) || !window.matchMedia('(pointer: coarse)').matches) return () => {};
  let on = false;
  const handler = (e) => {
    if (e.gamma == null || !quality.fx.tilt) return;     // Media/Baja: sin inclinación continua
    const nx = clamp(e.gamma / 30, -1, 1);
    const ny = clamp(((e.beta ?? 45) - 45) / 30, -1, 1);
    for (const t of targets()) {
      if (t.classList.contains('is-tilting')) continue;
      t.style.setProperty('--ry', (nx * 12).toFixed(2) + 'deg');
      t.style.setProperty('--rx', (-ny * 12).toFixed(2) + 'deg');
      t.style.setProperty('--mx', ((nx + 1) * 50).toFixed(1) + '%');
      t.style.setProperty('--my', ((ny + 1) * 50).toFixed(1) + '%');
    }
  };
  const start = () => { if (!on) { on = true; window.addEventListener('deviceorientation', handler); } };
  const ask = async () => {
    try {
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r === 'granted') start();
      } else start();
    } catch {}
  };
  window.addEventListener('pointerdown', ask, { once: true });
  if (typeof DeviceOrientationEvent.requestPermission !== 'function') start();
  return () => { window.removeEventListener('deviceorientation', handler); window.removeEventListener('pointerdown', ask); };
}

export function copyText(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text).then(() => true, () => false);
  const ta = h('textarea', { value: text, style: 'position:fixed;opacity:0' });
  document.body.append(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch {}
  ta.remove();
  return Promise.resolve(ok);
}
