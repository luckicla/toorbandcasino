// Menús contextuales de Toorband Casino (clic derecho y pulsación larga en táctil).
// Motor + proveedores por DELEGACIÓN: un único listener `contextmenu` en document que mira target.closest(selector)
// sobre las clases y data-atributos que ya existen en las vistas y la mesa. No toca ninguna vista.
import { A } from './api.js';
import { store } from './store.js';
import { socket } from './socket.js';
import { navigate, currentRoute, refreshRoute } from './router.js';
import { ARCANA, arcanaOf } from './assets.js';
import { arcanaTextInto } from './arcanarich.js';
import { h, toast, toastError, openModal, confirmDialog, copyText } from './ui.js';
import { icon } from './icons.js';

/* ═════════════════════════════ Iconos (los del juego + algunos propios, mismo trazo) ═════════════════════════════ */
const EXTRA = {
  link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0011 18.7l1-1"/>',
  volume: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 010 6M18 6.5a8 8 0 010 11"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  door: '<path d="M6 21V4h9l3 2v15"/><path d="M4 21h16"/><path d="M12.5 12.5h.01"/>',
  scroll: '<path d="M7 4h11v13a3 3 0 01-3 3H6a3 3 0 003-3V6a2 2 0 00-2-2z"/><path d="M10 8h5M10 11.5h5M10 15h3"/>',
  chat: '<path d="M4 5h16v11H11l-4.5 3.5V16H4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  home: '<path d="M3.5 11.5L12 4l8.5 7.5"/><path d="M6 10.5V20h12v-9.5"/><path d="M10 20v-5h4v5"/>',
  book: '<path d="M4 5.5c3-1.2 5.5-1 8 .8 2.5-1.8 5-2 8-.8V19c-3-1.2-5.5-1-8 .8-2.5-1.8-5-2-8-.8z"/><path d="M12 6.3v13.5"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  odds: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 016 0v2"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
};
const ico = (name, size = 18) => {
  if (!name) return '';
  if (EXTRA[name]) return `<svg class="ico" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${EXTRA[name]}</svg>`;
  return icon(name, size);
};

/* ═════════════════════════════ Motor ═════════════════════════════ */
const LONG_PRESS_MS = 500;
const MARGIN = 8;
const providers = [];        // { selector, build(el, ev) -> items | {items,title,subtitle} | Promise | null, priority }
let layer = null;            // contenedor fijo con escudo + menús
let levels = [];             // [{ el, items, parentItem }]
let openedAt = 0, openedByTouch = false, prevFocus = null, subTimer = 0, gen = 0;
let swallowClickUntil = 0, lastOpenAt = 0, lastOpenXY = [0, 0], nativeTouchAt = 0;

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const isOpen = () => !!layer;

/** Registra un menú por selector. Prioridad mayor = se evalúa antes. */
export function registerContextMenu(selector, build, priority = 0) {
  providers.push({ selector, build, priority });
  providers.sort((a, b) => b.priority - a.priority);
}

export function closeContextMenu({ restoreFocus = true } = {}) {
  gen++;
  clearTimeout(subTimer);
  if (!layer) return;
  const l = layer;
  layer = null; levels = [];
  l.classList.add('out');
  setTimeout(() => l.remove(), reduced() ? 0 : 130);
  document.body.classList.remove('ctx-open');
  if (restoreFocus && prevFocus?.isConnected) { try { prevFocus.focus({ preventScroll: true }); } catch { /* sin foco */ } }
  prevFocus = null;
}

function clean(items) {
  const out = [];
  for (const it of items.flat(Infinity)) {
    if (!it) continue;
    if (it.separator && (!out.length || out[out.length - 1].separator)) continue;
    out.push(it);
  }
  while (out.length && out[out.length - 1].separator) out.pop();
  return out;
}

function buildLevel(items, { title, subtitle, depth }) {
  const el = h('div.ctx-menu', { role: 'menu', tabindex: '-1', dataset: { depth } });
  if (title) el.append(h('div.ctx-title', { role: 'presentation' }, h('span', title), subtitle && h('small', subtitle)));
  const list = h('div.ctx-list');
  let n = 0;
  for (const it of items) {
    if (it.separator) { list.append(h('div.ctx-sep', { role: 'separator' }, h('i'))); continue; }
    if (it.heading) { list.append(h('div.ctx-head', { role: 'presentation' }, it.heading)); continue; }
    const b = h('button.ctx-item' + (it.danger ? '.danger' : '') + (it.disabled ? '.disabled' : '') + (it.checked ? '.checked' : ''), {
      type: 'button', role: 'menuitem', tabindex: '-1', 'aria-disabled': it.disabled ? 'true' : null, 'aria-haspopup': it.submenu ? 'menu' : null,
      title: it.title || null, style: { '--n': n++ },
    },
      h('span.ctx-ico', { html: ico(it.icon) }),
      h('span.ctx-label', it.label),
      it.hint && h('small.ctx-hint', it.hint),
      it.shortcut && h('kbd.ctx-kbd', it.shortcut),
      it.submenu && h('span.ctx-arrow', { html: ico('chev', 14) }));
    b._item = it;
    list.append(b);
  }
  el.append(list);
  return el;
}

function place(el, x, y, anchor) {
  el.style.visibility = 'hidden';
  layer.append(el);
  const vw = window.innerWidth, vh = window.innerHeight;
  const maxH = vh - MARGIN * 2;
  el.style.maxHeight = maxH + 'px';
  const r = el.getBoundingClientRect();
  let left, top;
  if (anchor) {                       // submenú: a la derecha del padre, o a la izquierda si no cabe
    left = anchor.right - 3;
    if (left + r.width > vw - MARGIN) left = anchor.left - r.width + 3;
    top = anchor.top - 8;
  } else {
    left = x; top = y;
    if (left + r.width > vw - MARGIN) left = x - r.width;
  }
  left = Math.min(Math.max(MARGIN, left), Math.max(MARGIN, vw - MARGIN - r.width));
  if (top + r.height > vh - MARGIN) top = anchor ? vh - MARGIN - r.height : y - r.height;
  top = Math.min(Math.max(MARGIN, top), Math.max(MARGIN, vh - MARGIN - Math.min(r.height, maxH)));
  el.style.left = left + 'px';
  el.style.top = top + 'px';
  el.style.transformOrigin = anchor ? `${anchor.left > left ? '100%' : '0'} 20px` : `${Math.max(0, x - left)}px ${Math.max(0, y - top)}px`;
  el.style.visibility = '';
}

function closeAbove(depth) {
  while (levels.length > depth + 1) { const l = levels.pop(); l.el.classList.add('out'); setTimeout(() => l.el.remove(), reduced() ? 0 : 110); }
  for (const b of layer?.querySelectorAll('.ctx-item.open') || []) if (!levels.some((l) => l.parentBtn === b)) b.classList.remove('open');
}

function openSub(btn, depth, focusFirst = false) {
  const it = btn._item;
  if (!it?.submenu || it.disabled) return;
  if (levels[depth + 1]?.parentBtn === btn) { if (focusFirst) focusItem(levels[depth + 1].el, 0); return; }
  closeAbove(depth);
  const el = buildLevel(clean(it.submenu), { title: null, depth: depth + 1 });
  el.classList.add('ctx-sub');
  levels.push({ el, parentBtn: btn });
  btn.classList.add('open');
  place(el, 0, 0, btn.getBoundingClientRect());
  wire(el, depth + 1);
  if (focusFirst) focusItem(el, 0);
}

const enabledItems = (menu) => [...menu.querySelectorAll('.ctx-item:not(.disabled)')];
function focusItem(menu, idx) {
  const list = enabledItems(menu);
  if (!list.length) return;
  const i = idx < 0 ? list.length - 1 : Math.min(idx, list.length - 1);
  list[i].focus({ preventScroll: false });
}

async function activate(btn) {
  const it = btn._item;
  if (!it || it.disabled) return;
  if (it.submenu) { openSub(btn, +btn.closest('.ctx-menu').dataset.depth, true); return; }
  if (openedByTouch && Date.now() - openedAt < 260) return;      // evita activar con el propio gesto que abrió el menú
  closeContextMenu({ restoreFocus: false });
  try { await it.onSelect?.(); } catch (e) { toastError(e); }
}

function wire(menu, depth) {
  menu.addEventListener('click', (e) => { const b = e.target.closest('.ctx-item'); if (b) { e.preventDefault(); e.stopPropagation(); activate(b); } });
  menu.addEventListener('contextmenu', (e) => e.preventDefault());
  menu.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const b = e.target.closest('.ctx-item');
    if (!b || b.classList.contains('disabled') && !b._item?.submenu) { if (b) b.focus({ preventScroll: true }); return; }
    if (document.activeElement !== b) b.focus({ preventScroll: true });
    clearTimeout(subTimer);
    if (b._item?.submenu) subTimer = setTimeout(() => layer && openSub(b, depth), 130);
    else subTimer = setTimeout(() => layer && closeAbove(depth), 220);
  });
}

/** Abre un menú. items: [{label, icon, shortcut, hint, disabled, danger, checked, submenu, separator, heading, onSelect}] */
export function openContextMenu({ x, y, items, title, subtitle, keyboard = false, touch = false }) {
  import('./audio/sfx.js').then((m) => m.sfx?.play?.('menu')).catch(() => {});
  closeContextMenu({ restoreFocus: false });
  items = clean(items || []);
  if (!items.length) return;
  prevFocus = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
  layer = h('div.ctx-layer');
  const shield = h('div.ctx-shield');
  const kill = (e) => { e.preventDefault(); e.stopPropagation(); };
  shield.addEventListener('pointerdown', (e) => { kill(e); closeContextMenu(); });
  shield.addEventListener('contextmenu', (e) => {       // clic derecho en otro sitio: cierra y reabre allí
    kill(e);
    const { clientX: cx, clientY: cy } = e;
    closeContextMenu();
    const under = document.elementFromPoint(cx, cy);
    if (under) handle(under, cx, cy, { source: e });
  });
  shield.addEventListener('wheel', () => closeContextMenu(), { passive: true });
  shield.addEventListener('touchmove', () => closeContextMenu(), { passive: true });
  layer.append(shield);
  document.body.append(layer);
  document.body.classList.add('ctx-open');
  openedAt = Date.now(); openedByTouch = touch;

  const el = buildLevel(items, { title, subtitle, depth: 0 });
  levels = [{ el, parentBtn: null }];
  const ox = touch ? x + 6 : x, oy = touch ? y + 10 : y;
  place(el, ox, oy, null);
  wire(el, 0);
  requestAnimationFrame(() => { if (!layer) return; if (keyboard) focusItem(el, 0); else el.focus({ preventScroll: true }); });
}

/* ───── Teclado ───── */
document.addEventListener('keydown', (e) => {
  if (!layer) return;
  const k = e.key;
  const active = document.activeElement;
  const btn = active?.closest?.('.ctx-item') || null;
  const menu = btn ? btn.closest('.ctx-menu') : levels[levels.length - 1].el;
  const depth = +menu.dataset.depth;
  const stop = () => { e.preventDefault(); e.stopPropagation(); };
  if (k === 'Escape') { stop(); if (depth > 0) { const par = levels[depth].parentBtn; closeAbove(depth - 1); par?.focus(); } else closeContextMenu(); return; }
  if (k === 'Tab') { stop(); closeContextMenu(); return; }
  if (k === 'ArrowDown' || k === 'ArrowUp') {
    stop();
    const list = enabledItems(menu);
    if (!list.length) return;
    const i = btn ? list.indexOf(btn) : -1;
    const next = k === 'ArrowDown' ? (i + 1) % list.length : (i <= 0 ? list.length - 1 : i - 1);
    list[next].focus();
    return;
  }
  if (k === 'Home' || k === 'End') { stop(); focusItem(menu, k === 'Home' ? 0 : -1); return; }
  if (k === 'ArrowRight') { stop(); if (btn?._item?.submenu) openSub(btn, depth, true); return; }
  if (k === 'ArrowLeft') { stop(); if (depth > 0) { const par = levels[depth].parentBtn; closeAbove(depth - 1); par?.focus(); } return; }
  if (k === 'Enter' || k === ' ') { stop(); if (btn) { openedAt = 0; activate(btn); } return; }
  if (!e.ctrlKey && !e.metaKey && !e.altKey && k.length === 1) {       // letra: salta al primer elemento que empieza así
    stop();
    const list = enabledItems(menu), low = k.toLowerCase();
    const start = btn ? list.indexOf(btn) + 1 : 0;
    const hit = [...list.slice(start), ...list.slice(0, start)].find((b) => b.querySelector('.ctx-label').textContent.trim().toLowerCase().startsWith(low));
    hit?.focus();
  }
}, true);

window.addEventListener('hashchange', () => closeContextMenu({ restoreFocus: false }));
window.addEventListener('popstate', () => closeContextMenu({ restoreFocus: false }));
window.addEventListener('resize', () => closeContextMenu({ restoreFocus: false }));
window.addEventListener('blur', () => closeContextMenu({ restoreFocus: false }));
window.addEventListener('scroll', (e) => { if (layer && !layer.contains(e.target)) closeContextMenu({ restoreFocus: false }); }, true);
document.addEventListener('visibilitychange', () => { if (document.hidden) closeContextMenu({ restoreFocus: false }); });

/* ───── Despacho ───── */
const NATIVE = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';
const OVERLAYS = '.modal-backdrop, .opening, [class*="bxo"]';

function selectionHit(target) {
  const s = window.getSelection?.();
  if (!s || s.isCollapsed || !s.toString().trim()) return false;
  try { return s.containsNode(target, true); } catch { return false; }
}

async function handle(target, x, y, { source = null, touch = false, keyboard = false } = {}) {
  if (!(target instanceof Element)) target = target?.parentElement;
  if (!target) return false;
  if (target.closest(NATIVE) || selectionHit(target)) return false;     // clic derecho nativo (copiar/pegar)
  if (target.closest(OVERLAYS)) { source?.preventDefault(); return true; }
  const my = ++gen;
  for (const p of providers) {
    const el = target.closest(p.selector);
    if (!el) continue;
    let res;
    try { res = await p.build(el, source); } catch (e) { console.error('[contextmenu]', e); res = null; }
    if (my !== gen) return true;
    if (!res) continue;
    const spec = Array.isArray(res) ? { items: res } : res;
    if (!spec.items?.length) continue;
    openContextMenu({ x, y, keyboard, touch, ...spec });
    return true;
  }
  return false;
}

document.addEventListener('contextmenu', (e) => {
  if (e.target.closest?.(NATIVE)) return;                                 // inputs: menú del navegador
  if (e.target.closest?.('.ctx-layer')) { e.preventDefault(); return; }
  e.preventDefault();
  if (e.pointerType === 'touch' || e.pointerType === 'pen') { nativeTouchAt = Date.now(); swallowClickUntil = Date.now() + 900; cancelPress(); }
  // El navegador táctil dispara contextmenu en la pulsación larga: ya la gestionamos nosotros.
  if (Date.now() - lastOpenAt < 900 && Math.hypot(e.clientX - lastOpenXY[0], e.clientY - lastOpenXY[1]) < 30) return;
  let x = e.clientX, y = e.clientY, keyboard = false;
  if (!x && !y && e.target instanceof Element) {                           // Shift+F10 / tecla de menú
    const r = e.target.getBoundingClientRect(); x = r.left + Math.min(r.width / 2, 40); y = r.top + Math.min(r.height / 2, 24); keyboard = true;
  }
  handle(e.target, x, y, { source: e, keyboard, touch: e.pointerType === 'touch' });
}, true);

/* ───── Pulsación larga (táctil / lápiz) ───── */
let press = null;
const cancelPress = () => { if (press) { clearTimeout(press.t); press = null; } };
document.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' || !e.isPrimary || layer) return;
  if (e.target.closest?.(NATIVE)) return;
  const x = e.clientX, y = e.clientY, target = e.target;
  cancelPress();
  press = { x, y, t: setTimeout(async () => {
    press = null;
    if (Date.now() - nativeTouchAt < 700 || layer) return;
    swallowClickUntil = Date.now() + 900;
    lastOpenAt = Date.now(); lastOpenXY = [x, y];
    if (await handle(target, x, y, { touch: true })) { try { navigator.vibrate?.(12); } catch { /* sin vibración */ } }
    else swallowClickUntil = 0;
  }, LONG_PRESS_MS) };
}, true);
document.addEventListener('pointermove', (e) => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancelPress(); }, true);
for (const ev of ['pointerup', 'pointercancel', 'dragstart', 'wheel']) document.addEventListener(ev, cancelPress, true);
document.addEventListener('scroll', cancelPress, true);
document.addEventListener('click', (e) => {
  if (Date.now() < swallowClickUntil && !e.target.closest?.('.ctx-layer')) { e.preventDefault(); e.stopPropagation(); swallowClickUntil = 0; }
}, true);

/* ═════════════════════════════ Utilidades de los menús ═════════════════════════════ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const text = (el) => (el?.textContent || '').trim();
const enc = encodeURIComponent;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 1800) { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(50); } }
const copy = async (value, okMsg) => toast((await copyText(value)) ? okMsg : 'No se pudo copiar.', 'ok', 2200);
const me = () => store.user;
const here = () => currentRoute()?.route?.view || document.body.dataset.screen || '';
const inTable = () => ['table', 'offline'].includes(here()) || !!$('.tbl');

/* ───── Música (si existe) ───── */
let musicMod = null, musicTried = false;
async function musicApi() {
  const direct = window.music || window.toorbandMusic || window.audioManager;
  if (direct) return direct;
  if (musicMod) return musicMod;
  if (!musicTried) {
    musicTried = true;
    for (const f of ['./audio/music.js', './music.js', './audio.js']) {
      try { const m = await import(f); musicMod = m.music || m.default || m.audio || m; if (musicMod) break; } catch { /* no existe */ }
    }
  }
  return musicMod || window.music || null;
}
const mediaEls = () => $$('audio, video');
const isMutedNow = (m) => {
  if (m) { const v = typeof m.muted === 'function' ? m.muted() : m.muted ?? (typeof m.isMuted === 'function' ? m.isMuted() : undefined); if (typeof v === 'boolean') return v; }
  const els = mediaEls(); return els.length ? els.every((a) => a.muted || a.paused) : false;
};
async function musicItem() {
  let m = null;
  try { m = await musicApi(); } catch { m = null; }
  const usable = m && (['toggleMute', 'setMuted', 'mute', 'toggle'].some((k) => typeof m[k] === 'function') || 'muted' in m);
  if (!usable && !mediaEls().length) return null;
  const muted = isMutedNow(usable ? m : null);
  return {
    label: muted ? 'Activar la música' : 'Silenciar la música', icon: muted ? 'volume' : 'mute',
    onSelect: () => {
      try {
        if (usable) {
          if (typeof m.toggleMute === 'function') m.toggleMute();
          else if (typeof m.setMuted === 'function') m.setMuted(!muted);
          else if (muted && typeof m.unmute === 'function') m.unmute();
          else if (!muted && typeof m.mute === 'function') m.mute();
          else if (typeof m.toggle === 'function') m.toggle();
          else m.muted = !muted;
        } else mediaEls().forEach((a) => { a.muted = !muted; });
        toast(muted ? 'La música vuelve.' : 'Música en silencio.', 'info', 1800);
      } catch (e) { console.warn('[contextmenu] música', e); }
    },
  };
}

/* ───── Jugadores ───── */
const relCache = { at: 0, data: null };
async function friendsData() {
  if (!relCache.data || Date.now() - relCache.at > 4000) { relCache.data = await A.friends(); relCache.at = Date.now(); }
  return relCache.data;
}
async function relationTo(username) {
  try {
    const d = await friendsData();
    const has = (l) => (l || []).some((u) => u.username.toLowerCase() === username.toLowerCase());
    return has(d.friends) ? 'friends' : has(d.incoming) ? 'incoming' : has(d.outgoing) ? 'outgoing' : 'none';
  } catch { return null; }
}
const afterFriendChange = () => { relCache.data = null; if (['friends', 'user', 'home'].includes(here())) refreshRoute(); };

const nameCache = new Map();
async function usernameFromDisplay(name) {
  const k = name.toLowerCase();
  if (nameCache.has(k)) return nameCache.get(k);
  let found = null;
  try { const { user } = await A.user(name); found = user.username; } catch {
    try { const { users } = await A.users(name); found = (users || []).find((u) => (u.displayName || '').toLowerCase() === k || u.username.toLowerCase() === k)?.username || null; } catch { found = null; }
  }
  nameCache.set(k, found);
  return found;
}

/* Silenciar chat de un jugador (solo en memoria; solo mesa) */
const mutedChat = new Set();
let muteObserver = null;
const hideMuted = (root) => {
  const msgs = root.matches?.('.msg') ? [root] : $$('.msg', root);
  for (const m of msgs) m.classList.toggle('ctx-muted', mutedChat.has(text($('b', m)).toLowerCase()));
};
function setChatMuted(names, on) {
  for (const n of names.filter(Boolean)) on ? mutedChat.add(n.toLowerCase()) : mutedChat.delete(n.toLowerCase());
  if (!muteObserver) {
    muteObserver = new MutationObserver((recs) => { if (!mutedChat.size) return; for (const r of recs) for (const n of r.addedNodes) if (n.nodeType === 1) hideMuted(n); });
    muteObserver.observe(document.body, { childList: true, subtree: true });
  }
  hideMuted(document);
}

async function playerSpec({ username = null, name = null, bot = false, self = false, table = false }) {
  const mine = me();
  name = name || username || '?';
  if (!username && !bot && !self && table) username = await usernameFromDisplay(name);
  if (mine && username && username.toLowerCase() === mine.username.toLowerCase()) self = true;
  if (self && mine) username = mine.username;
  const items = [];
  if (bot) {
    items.push({ label: 'Copiar nombre', icon: 'copy', onSelect: () => copy(name, 'Nombre copiado.') });
    return { title: name, subtitle: 'Autómata de la casa', items };
  }
  if (username) items.push({ label: self ? 'Ver mi perfil' : 'Ver perfil', icon: 'eye', onSelect: () => navigate(self ? '/profile' : '/u/' + enc(username)) });
  if (!self && username) {
    const rel = await relationTo(username);
    const disp = name;
    if (rel === 'none') items.push({ label: 'Añadir amigo', icon: 'plus', onSelect: async () => { await A.friendRequest(username); toast(`Solicitud enviada a ${disp}.`, 'ok'); afterFriendChange(); } });
    if (rel === 'incoming') items.push(
      { label: 'Aceptar amistad', icon: 'check', onSelect: async () => { await A.friendAccept(username); toast(`${disp} es ahora tu amigo.`, 'ok'); afterFriendChange(); } },
      { label: 'Rechazar solicitud', icon: 'close', onSelect: async () => { await A.friendDecline(username); afterFriendChange(); } });
    if (rel === 'outgoing') items.push({ label: 'Cancelar solicitud', icon: 'clock', hint: 'Pendiente', onSelect: async () => { await A.friendRemove(username); toast('Solicitud cancelada.', 'info'); afterFriendChange(); } });
    if (rel === 'friends') items.push({ label: 'Eliminar amigo', icon: 'trash', danger: true, onSelect: async () => {
      if (await confirmDialog({ title: 'Eliminar amigo', text: `¿Quitar a ${disp} de tus amigos?`, confirmLabel: 'Eliminar', danger: true })) { await A.friendRemove(username); toast('Amigo eliminado.', 'info'); afterFriendChange(); }
    } });
  }
  const roomId = username ? socket.presence?.get?.(username)?.roomId : null;
  if (roomId && !self) items.push({ label: 'Unirse a su sala', icon: 'door', onSelect: () => navigate('/table/' + enc(roomId)) });
  items.push({ separator: true }, { label: 'Copiar nombre', icon: 'copy', onSelect: () => copy(username || name, 'Nombre copiado.') });
  if (table && !self) {
    const keys = [name, username].filter(Boolean);
    const on = keys.some((k) => mutedChat.has(k.toLowerCase()));
    items.push({ label: on ? 'Dejar de silenciar su chat' : 'Silenciar su chat', icon: on ? 'volume' : 'mute', onSelect: () => { setChatMuted(keys, !on); toast(on ? `${name} puede volver a hablar.` : `Chat de ${name} silenciado (hasta recargar).`, 'info', 2400); } });
  }
  return { title: self ? `${name} · tú` : name, subtitle: username ? '@' + username : null, items };
}

const userFromHref = (href) => { const m = /#\/u\/([^/?#]+)/.exec(href || ''); return m ? decodeURIComponent(m[1]) : null; };

/* ───── Arcanos ───── */
const ROMAN = ['', 'I', 'II', 'III'];
const arcByName = (name) => {
  const n = (name || '').trim().toLowerCase();
  return ARCANA.find((a) => a.name.toLowerCase() === n) || null;
};
const GAMES = [['bj', 'Blackjack'], ['holdem', "Hold'em"]];
function readEffect(a, orient) {
  const up = orient === 'upright';
  const body = h('div.stack', { style: 'display:grid;gap:.7rem' }, GAMES.map(([k, label]) =>
    h('div.fx-box.' + orient, { style: 'min-height:0' }, h('div.fx-head', h('span', { html: ico(up ? 'arrowup' : 'swap', 16) }), label), arcanaTextInto(h('p'), a.id, k, orient, 1))));
  openModal({ title: `${a.name} · ${up ? 'Derecho' : 'Invertido'}`, content: h('div', h('p.dim.small', { style: 'margin:0 0 .7rem' }, up ? 'Te beneficia a ti.' : 'Maldice a un rival o a la banca.'), body), actions: [{ label: 'Cerrar', kind: 'ghost' }] });
}
const effectItem = (a) => ({ label: 'Leer efecto', icon: 'book', submenu: [
  { label: 'Derecho', icon: 'arrowup', hint: 'te beneficia', onSelect: () => readEffect(a, 'upright') },
  { label: 'Invertido', icon: 'swap', hint: 'maldice', onSelect: () => readEffect(a, 'reversed') },
] });

async function viaDetail(openEl, matcher, failMsg) {
  openEl.click();
  const btn = await waitFor(() => $$('.detail-modal .detail-actions .btn').find((b) => matcher.test(text(b))));
  if (!btn) { toast(failMsg, 'warn'); return; }
  if (btn.disabled) { toast('Aún no cumples los requisitos: míralos en el detalle.', 'warn', 3200); return; }
  btn.click();
}

function tileSpec(tile) {
  const name = (tile.getAttribute('aria-label') || '').split(',')[0] || text($('.ctile-name', tile));
  const a = arcByName(name);
  if (!a) return null;
  const owned = tile.classList.contains('owned'), inT = tile.classList.contains('in-tirada');
  const lv = ROMAN.indexOf(text($('.ctile-lv', tile)));
  const full = $$('.slot.full').length >= 3;
  const items = [{ label: 'Ver detalle', icon: 'eye', shortcut: 'Intro', onSelect: () => tile.click() }];
  if (owned) items.push({ label: inT ? 'Quitar de la Tirada' : 'Añadir a la Tirada', icon: inT ? 'minus' : 'plus', disabled: !inT && full, hint: !inT && full ? 'llena' : null, onSelect: () => $('.ctile-add', tile)?.click() });
  items.push({ separator: true });
  if (owned && lv > 0 && lv < 3) items.push({ label: `Mejorar a ${ROMAN[lv + 1]}`, icon: 'arrowup', onSelect: () => viaDetail(tile, /^Mejorar a/, 'No se abrió el detalle.') });
  items.push({ label: owned ? 'Crear una copia' : 'Crear con polvo', icon: 'dust', onSelect: () => viaDetail(tile, /^Crear/, 'No se abrió el detalle.') });
  items.push({ separator: true }, effectItem(a));
  return { title: owned ? a.name : `${a.roman} · ${a.name}`, subtitle: owned ? `Nivel ${ROMAN[lv] || '?'}` : 'Sin conseguir', items };
}

/* ───── Barajas y sobres ───── */
const numIn = (s) => (/(\d[\d.]*)/.exec(s || '') || [])[1] || null;
function deckSpec(card) {
  const name = text($('h3', card));
  const shop = card.classList.contains('deck-card');
  const owned = card.classList.contains('owned'), equipped = card.classList.contains('equipped');
  const exo = card.classList.contains('exo');
  const box = $('.bx3d', card);
  const btns = shop ? $$('.deck-actions .btn', card) : $$('.dtile-info .btn', card);
  const equipBtn = btns.find((b) => /^Equipar$/.test(text(b)));
  const buyBtn = btns.find((b) => /Comprar|Faltan/.test(text(b)));
  const items = [{ label: 'Ver baraja', icon: 'eye', onSelect: () => (box || card).click() }];
  items.push({ label: 'Equipar', icon: 'check', disabled: !equipBtn, hint: equipped ? 'equipada' : !owned ? 'no la tienes' : null, onSelect: () => equipBtn?.click() });
  if (exo && !owned) items.push({ label: 'Cómo conseguirla', icon: 'sparkle', hint: 'caja o sobres', onSelect: () => navigate('/shop?tab=barajas') });
  else items.push({ label: 'Comprar', icon: 'bag', disabled: owned || !buyBtn, hint: owned ? 'ya la tienes' : numIn(text(buyBtn)) ? numIn(text(buyBtn)) + ' Óbolos' : null, onSelect: () => buyBtn?.click() });
  return { title: name && name !== '???' ? name : 'Baraja exótica', subtitle: exo ? 'Exótica' : null, items };
}
function packSpec(card) {
  const name = text($('h3', card));
  const buy = $('.pack-info .btn.gold', card);
  const legend = $$('.odds-legend span', card).map((s) => {
    const m = /^(.*?)\s+([\d.,]+)\s*%$/.exec(text(s));
    return m ? { label: m[1], pct: parseFloat(m[2].replace(',', '.')), cls: [...s.classList].find((c) => c.startsWith('r-')) || '' } : null;
  }).filter(Boolean);
  const items = [
    { label: 'Abrir uno', icon: 'pack', disabled: !buy || buy.classList.contains('is-busy'), hint: numIn(text(buy)) ? numIn(text(buy)) + ' Óbolos' : null, onSelect: () => buy?.click() },
    { label: 'Ver probabilidades', icon: 'odds', disabled: !legend.length, onSelect: () => {
      const rows = legend.map((r) => h('div.ctx-odd', { class: r.cls }, h('span', r.label), h('div.bar', h('i', { style: { width: Math.max(r.pct, 2) + '%' } })), h('b', r.pct.toLocaleString('es-ES') + ' %')));
      openModal({ title: `Probabilidades · ${name}`, content: h('div.ctx-odds', h('p.dim.small', { style: 'margin:0 0 .8rem' }, text($('.pack-sub .chip', card)) + ' por sobre. Cada carta se tira por separado.'), rows), actions: [{ label: 'Cerrar', kind: 'ghost' }] });
    } },
  ];
  return { title: name, subtitle: text($('.pack-sub .chip', card)), items };
}

/* ───── Salas ───── */
function roomSpec(row) {
  const id = row.dataset.room, code = row.dataset.code;
  const btn = $(':scope > .btn', row) || $$('button', row).pop();
  const link = location.origin + location.pathname + '#/table/' + enc(id || '');
  const items = [{ label: 'Unirse', icon: 'door', disabled: !btn || btn.disabled, hint: btn?.disabled ? 'llena' : null, onSelect: () => btn?.click() }];
  if (code) items.push({ label: 'Copiar código', icon: 'copy', hint: code, onSelect: () => copy(code, 'Código copiado.') });
  if (id) items.push({ label: 'Copiar enlace', icon: 'link', onSelect: () => copy(link, 'Enlace copiado.') });
  return { title: text($('h3', row)), subtitle: text($('.room-name .chip', row)), items };
}

/* ───── Mesa y app ───── */
async function tableSpec() {
  const root = $('.tbl');
  const items = [];
  const side = $('.side-toggle', root);
  const openSide = () => { if (root && !root.classList.contains('side-open')) side?.click(); };
  items.push({ label: 'Crónica', icon: 'scroll', onSelect: () => { openSide(); $$('.tab', root).find((t) => text(t) === 'Crónica')?.click(); } });
  const chatTab = $$('.tab', root).find((t) => /Cónclave/.test(text(t)));
  if (chatTab) items.push({ label: 'Cónclave · chat', icon: 'chat', onSelect: () => { openSide(); chatTab.click(); setTimeout(() => $('.chat-in input', root)?.focus(), 80); } });
  items.push({ label: root?.classList.contains('side-open') ? 'Ocultar panel lateral' : 'Mostrar panel lateral', icon: 'book', onSelect: () => side?.click() });
  const mu = await musicItem(); if (mu) items.push({ separator: true }, mu);
  items.push({ separator: true }, { label: 'Salir de la mesa', icon: 'logout', danger: true, onSelect: () => $('.btn.exit', root)?.click() });
  return { title: text($('.tbl-title b', root)) || 'Mesa', subtitle: text($('.tbl-title .tag', root)), items };
}

async function appSpec() {
  const path = (location.hash.replace(/^#/, '') || '/').split('?')[0];
  const logged = !!me();
  const go = (label, ico, to, extra = {}) => ({ label, icon: ico, disabled: !logged, hint: path === to ? 'aquí' : null, onSelect: () => navigate(to), ...extra });
  const items = [
    go('Menú principal', 'home', '/'), go('Jugar', 'play', '/play'), go('Tienda', 'pack', '/shop'), go('Colección', 'cards', '/collection'),
    go('Amigos', 'friends', '/friends'), go('Perfil', 'eye', '/profile'),
  ];
  const mu = await musicItem(); if (mu) items.push({ separator: true }, mu);
  items.push({ separator: true }, { label: 'Recargar', icon: 'refresh', shortcut: 'F5', onSelect: () => location.reload() });
  return { title: 'Toorband Casino', items };
}

/* ═════════════════════════════ Registro ═════════════════════════════ */
// Jugadores
registerContextMenu('.seat', (el) => {
  const bot = el.classList.contains('bot'), you = el.classList.contains('you');
  const name = text($('.nm', el));
  return playerSpec({ name, bot, self: you, table: true });
}, 90);
registerContextMenu('.msg', (el) => { const n = text($('b', el)); return n ? playerSpec({ username: n, name: n, table: true }) : null; }, 85);
registerContextMenu('.f-row', (el) => {
  const m = /@([\w.-]+)/.exec(text($('.f-main small', el)));
  return m ? playerSpec({ username: m[1], name: text($('.f-main b', el)) || m[1] }) : null;
}, 80);
registerContextMenu('a[href^="#/u/"]', (el) => { const u = userFromHref(el.getAttribute('href')); return u ? playerSpec({ username: u, name: text($('b', el)) || u }) : null; }, 70);
registerContextMenu('.hud-avatar, .home-player .avatar, .home-player .player-name', () => (me() ? playerSpec({ self: true, name: me().displayName || me().username }) : null), 70);
registerContextMenu('.profile-head', () => {
  const r = currentRoute();
  if (r?.route?.view === 'user') return playerSpec({ username: r.params.username, name: text($('.profile-id h2')) || r.params.username });
  return me() ? playerSpec({ self: true, name: me().displayName || me().username }) : null;
}, 60);
// Arcanos
registerContextMenu('.ctile', tileSpec, 80);
registerContextMenu('.slot.full', (el) => {
  const a = arcByName(text($('.slot-info b', el)));
  if (!a) return null;
  return { title: a.name, subtitle: 'En tu Tirada', items: [
    { label: 'Ver detalle', icon: 'eye', onSelect: () => el.click() },
    { label: 'Quitar de la Tirada', icon: 'minus', onSelect: () => $('.slot-x', el)?.click() },
    { separator: true }, effectItem(a)] };
}, 80);
registerContextMenu('.slot:not(.full)', () => ({ title: 'Hueco libre', items: [{ label: 'Elegir un Arcano', icon: 'plus', hint: 'arrastra o usa +', onSelect: () => $('.coll-grid')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }] }), 40);
registerContextMenu('.fc', (el) => {
  const a = arcByName((el.title || el.getAttribute('aria-label') || '').split(' · ')[0]);
  if (!a) return null;
  const used = el.classList.contains('used');
  return { title: a.name, subtitle: el.title.split(' · ').slice(1, 3).join(' · '), items: [
    { label: 'Invocar…', icon: 'sparkle', shortcut: text($('.fc-key', el)), disabled: used, hint: used ? 'ya usada' : null, onSelect: () => el.click() },
    { separator: true }, effectItem(a)] };
}, 85);
registerContextMenu('.spread-slot', (el) => {
  const a = arcByName(el.getAttribute('title'));
  if (!a) return { title: 'Hueco libre', items: [{ label: 'Elegir un Arcano', icon: 'plus', onSelect: () => navigate('/collection') }] };
  return { title: a.name, subtitle: 'En tu Tirada', items: [{ label: 'Ver en la Colección', icon: 'cards', onSelect: () => navigate('/collection') }, { separator: true }, effectItem(a)] };
}, 80);
// Barajas, sobres, salas
registerContextMenu('.deck-card, .dtile', deckSpec, 80);
registerContextMenu('.pack-card', packSpec, 80);
registerContextMenu('.room[data-room]', roomSpec, 80);
// Fondos
registerContextMenu('.tbl', tableSpec, 10);
registerContextMenu('body', appSpec, -10);

/** Menú que correspondería a un elemento, sin abrirlo: { title, subtitle, items } o null. Lo usa la ficha táctil (tooltip.js). */
export async function contextSpecFor(target, { skip = ['body', '.tbl'] } = {}) {
  const t = target instanceof Element ? target : target?.parentElement;
  if (!t) return null;
  for (const p of providers) {
    if (skip.includes(p.selector)) continue;
    const el = t.closest(p.selector);
    if (!el) continue;
    let res = null;
    try { res = await p.build(el, null); } catch (e) { console.error('[contextmenu]', e); }
    const spec = Array.isArray(res) ? { items: res } : res;
    if (spec?.items?.length) return { ...spec, items: clean(spec.items) };
  }
  return null;
}

/** API pública por si otras piezas quieren registrar sus menús. */
window.toorbandContextMenu = { register: registerContextMenu, open: openContextMenu, close: closeContextMenu };
