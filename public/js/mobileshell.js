// Carcasa de «app nativa»: barra de pestañas inferior (raíl lateral al apaisar), dirección de las transiciones,
// botón atrás de Android coherente con modales/menús, teclado, «Instalar app» (PWA) y registro del service worker.
// Es un módulo independiente de app.js: solo escucha al router y al DOM. Los estilos están en css/mobile-shell.css.
import { onRoute, currentRoute, navigate } from './router.js';
import { h, toast, $ } from './ui.js';
import { icon } from './icons.js';

const TABS = [['/play', 'Jugar', 'play'], ['/shop', 'Tienda', 'pack'], ['/collection', 'Colección', 'cards'], ['/friends', 'Amigos', 'friends'], ['/profile', 'Perfil', 'user']];
const tabIndexOf = (path) => (path === '/rooms' ? 0 : TABS.findIndex((t) => t[0] === path));
const mq = (q) => window.matchMedia?.(q).matches;
const SHEET_MQ = '(max-width: 820px), (pointer: coarse)';
const LS = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } } };

const DOTS = '<svg class="ico" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5.5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="18.5" r="1.7"/></svg>';
const DOWNLOAD = '<svg class="ico" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5"/><path d="M5 20h14"/></svg>';

/* ───────── Pestañas ───────── */
let nextDir = null;               // 'tab' cuando el cambio lo provoca la barra
let tabbar = null;
const tabEls = [];

function buildTabbar() {
  const ind = h('div.tab-ind', h('i'));
  const inner = h('div.tabbar-in', ind, TABS.map(([path, label, ico]) => {
    const a = h('a.tab', { href: '#' + path, dataset: { p: path }, 'aria-label': label },
      h('span.tab-ico', { html: icon(ico, 25) }), h('span.tab-lbl', label));
    a.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      goTab(path);
    });
    tabEls.push(a);
    return a;
  }));
  tabbar = h('nav#tabbar', { 'aria-label': 'Navegación principal', dataset: { active: '-1' } }, inner);
  document.body.append(tabbar);
}

function goTab(path) {
  const cur = currentRoute();
  try { navigator.vibrate?.(7); } catch { /* sin vibración */ }
  if (cur && cur.path === path) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  // Desde una pestaña raíz a otra se REEMPLAZA la entrada: «atrás» vuelve al hub y luego sale de la app, como en una app nativa.
  const onTabRoot = !!cur && tabIndexOf(cur.path) >= 0 && cur.path !== '/rooms';
  nextDir = 'tab';
  navigate(path, { replace: onTabRoot });
}

/* ───────── Dirección de transición (adelante / atrás / pestaña) ───────── */
let lastIdx = history.state?.tbcIdx ?? 0;
function stampDirection() {
  const st = history.state && typeof history.state === 'object' ? history.state : {};
  let dir = 'forward';
  if (st.tbcIdx == null) { lastIdx += 1; try { history.replaceState({ ...st, tbcIdx: lastIdx }, ''); } catch { /* */ } }
  else { dir = st.tbcIdx < lastIdx ? 'back' : 'forward'; lastIdx = st.tbcIdx; }
  if (dir === 'forward' && nextDir) dir = nextDir;
  nextDir = null;
  return dir;
}

function syncRoute(info) {
  if (!info) return;
  const idx = tabIndexOf(info.path);
  const root = idx >= 0 && info.path !== '/rooms';
  const home = info.route.view === 'home';
  document.documentElement.dataset.nav = stampDirectionSafe();
  document.body.dataset.tab = root ? TABS[idx][0].slice(1) : '';
  document.body.dataset.sub = !home && !root && !info.route.public ? '1' : '0';
  if (!tabbar) return;
  const prev = +tabbar.dataset.active;
  tabbar.dataset.active = String(idx);
  tabbar.style.setProperty('--i', String(Math.max(0, idx)));
  tabEls.forEach((a, i) => {
    const on = i === idx;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    if (on && prev !== idx) { a.classList.remove('pop'); void a.offsetWidth; a.classList.add('pop'); setTimeout(() => a.classList.remove('pop'), 560); }
  });
}
const stampDirectionSafe = () => { try { return stampDirection(); } catch { return 'forward'; } };

/* ───────── Botón atrás de Android: modales y menús se cierran antes de navegar ─────────
   Al abrirse una hoja se apila una entrada de historial con la misma URL; «atrás» la consume y cierra la hoja.
   Si la hoja se cierra con la interfaz, se retira su entrada para no dejar un «atrás» muerto. */
const sheets = [];
let sheetUid = 0, ignorePops = 0;
const SHEET_SEL = '.modal-backdrop, .ctx-layer';

function onSheetOpen(el) {
  if (document.body.classList.contains('is-fullscreen') || !mq(SHEET_MQ)) return;   // la mesa tiene su propia guarda de salida
  const entry = { id: ++sheetUid, el };
  sheets.push(entry);
  try { history.pushState({ ...(history.state || {}), tbcSheet: entry.id }, ''); } catch { sheets.pop(); return; }
  const done = () => { watch.disconnect(); onSheetClose(entry); };
  const watch = new MutationObserver(() => { if (el.classList.contains('out') || !el.isConnected) done(); });
  watch.observe(el, { attributes: true, attributeFilter: ['class'] });
  entry.watch = watch;
}
function onSheetClose(entry) {
  const i = sheets.indexOf(entry);
  if (i < 0) return;
  sheets.splice(i, 1);
  setTimeout(() => {
    // Sigue siendo la entrada actual → se cerró desde la interfaz: la quitamos.
    if (history.state?.tbcSheet === entry.id) { ignorePops++; history.back(); }
  }, 0);
}
window.addEventListener('popstate', () => {
  if (ignorePops > 0) { ignorePops--; return; }
  const curId = history.state?.tbcSheet ?? 0;
  const open = sheets.filter((s) => s.el.isConnected && !s.el.classList.contains('out'));
  const toClose = open.filter((s) => s.id > curId);
  if (toClose.length) {
    const top = toClose[toClose.length - 1];
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    if (!top.el.classList.contains('out') && top.el.isConnected) {
      // No se deja cerrar (p. ej. una confirmación obligatoria): se repone la entrada.
      try { history.pushState({ ...(history.state || {}), tbcSheet: top.id }, ''); } catch { /* */ }
    }
    return;
  }
  // Entrada de hoja huérfana (la hoja ya se cerró): se salta.
  if (!sheets.length && history.state?.tbcSheet) { ignorePops++; history.back(); }
}, true);

function watchSheets() {
  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1 && n.matches?.(SHEET_SEL)) onSheetOpen(n);
  }).observe(document.body, { childList: true });
}

/* ───────── Teclado en pantalla ───────── */
const TEXT_FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]):not([type=file]):not([type=hidden]), textarea, [contenteditable=""], [contenteditable="true"]';
function watchKeyboard() {
  let t = 0;
  document.addEventListener('focusin', (e) => {
    if (!e.target.matches?.(TEXT_FIELD)) return;
    clearTimeout(t);
    document.body.classList.add('kb-open');
    const el = e.target;
    setTimeout(() => { if (document.activeElement === el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 320);
  });
  document.addEventListener('focusout', () => {
    clearTimeout(t);
    t = setTimeout(() => { if (!document.activeElement?.matches?.(TEXT_FIELD)) document.body.classList.remove('kb-open'); }, 120);
  });
}

/* ───────── Mejoras sueltas sobre vistas ajenas (sin tocar sus archivos) ───────── */
function enhance(root) {
  // Amigos: acciones agrupadas en una hoja inferior (reutiliza el menú contextual de la fila).
  for (const row of root.querySelectorAll('.f-row:not([data-more])')) {
    row.dataset.more = '1';
    const right = row.querySelector('.f-right');
    if (!right || !row.querySelector('.pres')) continue;
    row.classList.add('has-more');
    right.append(h('button.icon-btn.f-more', { type: 'button', 'aria-label': 'Más acciones', html: DOTS, onClick: (e) => {
      e.stopPropagation();
      const r = e.currentTarget.getBoundingClientRect();
      row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: Math.round(r.left), clientY: Math.round(r.bottom), button: 2, view: window }));
    } }));
  }
  // Teclado móvil: tecla de acción adecuada.
  const hints = { 'lg-user': 'next', 'lg-pass': 'go', 'lg-pass2': 'go', 'pw-old': 'next', 'pw-new': 'next', 'pw-new2': 'done' };
  for (const el of root.querySelectorAll('input:not([data-eh]), textarea:not([data-eh])')) {
    el.dataset.eh = '1';
    if (el.enterKeyHint) continue;
    if (hints[el.id]) el.enterKeyHint = hints[el.id];
    else if (el.type === 'search') el.enterKeyHint = 'search';
    else if (el.classList.contains('code-in')) el.enterKeyHint = 'go';
  }
  injectInstall(root);
}

/* ───────── Instalar app ───────── */
let deferred = null;
const standalone = () => mq('(display-mode: standalone)') || mq('(display-mode: fullscreen)') || window.navigator.standalone === true;
const installed = () => LS.get('tbc-installed') === '1';
const dismissed = () => { const t = +LS.get('tbc-install-dismissed') || 0; return Date.now() - t < 7 * 864e5; };
const canInstall = () => !!deferred && !standalone();

async function runInstall() {
  if (!deferred) return;
  const ev = deferred; deferred = null; refreshInstall();
  try { await ev.prompt(); const { outcome } = await ev.userChoice; if (outcome === 'accepted') LS.set('tbc-installed', '1'); } catch { /* cancelado */ }
}

function injectInstall(root) {
  const home = root.querySelector('.page.home:not([data-inst])');
  if (home) {
    home.dataset.inst = '1';
    const card = h('div.install-card', { role: 'region', 'aria-label': 'Instalar la app' },
      h('img.install-ico', { src: new URL('../icons/icon-192.png', import.meta.url).href, alt: '', width: '46', height: '46' }),
      h('div.install-txt', h('b', 'Instala la app'), h('small', 'Pantalla completa y arranque directo desde tu móvil.')),
      h('button.btn.gold.sm', { type: 'button', onClick: runInstall }, h('span', { html: DOWNLOAD }), 'Instalar'),
      h('button.install-x', { type: 'button', 'aria-label': 'Ahora no', html: icon('close', 18), onClick: () => { LS.set('tbc-install-dismissed', String(Date.now())); refreshInstall(); } }));
    home.prepend(card);
  }
  const foot = root.querySelector('.login-foot:not([data-inst])');
  if (foot) {
    foot.dataset.inst = '1';
    foot.after(h('button.btn.sm.ghost.login-install', { type: 'button', onClick: runInstall }, h('span', { html: DOWNLOAD }), 'Instalar app'));
  }
  refreshInstall();
}
function refreshInstall() {
  const ok = canInstall();
  document.querySelectorAll('.install-card').forEach((c) => c.classList.toggle('show', ok && !dismissed() && !installed()));
  document.querySelectorAll('.login-install').forEach((c) => c.classList.toggle('show', ok));
}
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; refreshInstall(); });
window.addEventListener('appinstalled', () => {
  deferred = null; LS.set('tbc-installed', '1'); refreshInstall();
  toast('Toorband Casino instalado. Búscalo en tu pantalla de inicio.', 'ok', 5000);
});
window.tbcInstall = { available: canInstall, prompt: runInstall };

/* ───────── Service worker (solo en producción; en local hay que activarlo a propósito) ───────── */
function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const host = location.hostname;
  const local = host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || host.endsWith('.local');
  const forced = LS.get('tbc-sw') === '1';
  if (local && !forced) {
    // Desarrollo: nada de cachés. Limpia lo que hubiera de una prueba anterior.
    navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => { if (r.active?.scriptURL.endsWith('/sw.js')) r.unregister(); })).catch(() => {});
    if (window.caches) caches.keys().then((ks) => ks.filter((k) => k.startsWith('tbc-')).forEach((k) => caches.delete(k))).catch(() => {});
    return;
  }
  const go = () => navigator.serviceWorker.register(new URL('../sw.js', import.meta.url), { updateViaCache: 'none' }).catch((e) => console.warn('[sw]', e?.message || e));
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
}

/* ───────── Arranque ───────── */
function init() {
  document.body.classList.toggle('is-standalone', standalone());
  buildTabbar();
  onRoute(syncRoute);
  const cur = currentRoute();
  if (cur) syncRoute(cur);
  watchSheets();
  watchKeyboard();
  const view = $('#view');
  const mo = new MutationObserver(() => requestAnimationFrame(() => enhance(view)));
  mo.observe(view, { childList: true, subtree: true });
  enhance(view);
  setupServiceWorker();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
