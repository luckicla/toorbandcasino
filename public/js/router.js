// Router por hash. Cada vista exporta { title?, fullscreen?, mount(root, ctx) -> cleanup? }.
import { store } from './store.js';
import { checkLeave, setLeaveGuard } from './leaveguard.js';

const ROUTES = [
  { pattern: '/login', view: 'login', public: true },
  { pattern: '/', view: 'home' },
  { pattern: '/play', view: 'play' },
  { pattern: '/rooms', view: 'rooms' },
  { pattern: '/shop', view: 'shop' },
  { pattern: '/collection', view: 'collection' },
  { pattern: '/profile', view: 'profile' },
  { pattern: '/u/:username', view: 'user' },
  { pattern: '/friends', view: 'friends' },
  { pattern: '/table/:roomId', view: 'table' },
  { pattern: '/offline/:mode', view: 'offline' },
  { pattern: '/slots', view: 'slots' },
].map((r) => ({ ...r, re: new RegExp('^' + r.pattern.replace(/:[a-zA-Z]+/g, '([^/]+)') + '/?$'), keys: [...r.pattern.matchAll(/:([a-zA-Z]+)/g)].map((m) => m[1]) }));

const listeners = new Set();
let current = null;     // { route, module, cleanup, token }
let token = 0;
let lastHash = location.hash; // último hash resuelto (para volver si se cancela la salida)
let skipHash = null;
let root = null;

export function parseHash(hash = location.hash) {
  const raw = hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs));
  return { path: path || '/', query };
}

export function navigate(to, { replace = false } = {}) {
  const target = to.startsWith('#') ? to : '#' + to;
  if (location.hash === target) { resolve(); return; }
  if (replace) location.replace(target); else location.hash = target;
}

export const onRoute = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const currentRoute = () => current?.info || null;

function match(path) {
  for (const r of ROUTES) {
    const m = r.re.exec(path);
    if (m) return { route: r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}

async function resolve() {
  if (skipHash !== null && location.hash === skipHash) { skipHash = null; return; } // vuelta tras cancelar la salida
  const my = ++token;
  const { path, query } = parseHash();
  let hit = match(path);
  if (!hit) { navigate('/', { replace: true }); return; }
  // Guardas de sesión
  if (!hit.route.public && !store.user) { navigate('/login', { replace: true }); return; }
  if (hit.route.public && store.user) { navigate('/', { replace: true }); return; }

  // ¿La vista actual deja salir? (p. ej. la mesa pide confirmación)
  if (current && location.hash !== lastHash) {
    if (!(await checkLeave())) {
      if (my !== token) return;
      skipHash = lastHash;
      location.hash = lastHash;
      return;
    }
    setLeaveGuard(null);
    if (my !== token) return;
  }
  lastHash = location.hash;

  // Salir de la vista actual
  if (current) {
    try { await current.cleanup?.(); } catch (e) { console.error(e); }
    current = null;
  }
  root.replaceChildren();
  root.className = 'view-host';

  let mod;
  try {
    mod = await import(`./views/${hit.route.view}.js`);
  } catch (e) {
    console.error(e);
    root.append(Object.assign(document.createElement('div'), { className: 'state state-error', textContent: 'No se pudo cargar esta sección. Recarga la página.' }));
    return;
  }
  if (my !== token) return;

  const info = { path, query, params: hit.params, route: hit.route, mod };
  const fullscreen = !!mod.fullscreen;
  document.body.dataset.screen = hit.route.view;
  document.body.classList.toggle('is-fullscreen', fullscreen);
  const titleBase = 'Toorband Casino';
  const t = typeof mod.title === 'function' ? mod.title(info) : mod.title;
  document.title = t ? `${t} · ${titleBase}` : titleBase;
  for (const fn of listeners) fn(info);

  const host = document.createElement('div');
  host.className = 'view view-' + hit.route.view + (fullscreen ? ' view-full' : '');
  root.append(host);
  current = { info, cleanup: null };
  try {
    const cleanup = await mod.mount(host, { params: hit.params, query, navigate });
    if (my !== token) { await cleanup?.(); return; }
    current.cleanup = cleanup;
    requestAnimationFrame(() => host.classList.add('view-in'));
  } catch (e) {
    console.error(e);
    host.replaceChildren(Object.assign(document.createElement('div'), { className: 'state state-error', textContent: e?.message || 'Algo se rompió al abrir esta sección.' }));
  }
  root.scrollTop = 0;
  window.scrollTo(0, 0);
}

export function startRouter(viewRoot) {
  root = viewRoot;
  window.addEventListener('hashchange', resolve);
  resolve();
}
export const refreshRoute = () => resolve();
