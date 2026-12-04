// Toorband Casino · tutorial inicial interactivo («El Cartomante»). 2–3 minutos, se aprende jugando.
//
//   startTutorial({ navigate, replay })  → lanza el tutorial sobre el hub
//   hubHook(root, { navigate })          → engancho de views/home.js: botón «Cómo se juega» + lanzamiento automático
//   tutorialState(user) / markTutorial(user, 'done'|'skipped')   → localStorage por usuario
//
// Todo es local y de demostración: ni Óbolos ni cartas reales (el sobre es solo una animación con cartas de ejemplo).
import { store } from '../store.js';
import { h, fromHTML, toast } from '../ui.js';
import { icon } from '../icons.js';
import { arcanaSVG, arcanaOf, cardBackSVG } from '../assets.js';
import { Director, SKIP, isSkip, ensureCss } from './director.js';
import { createGuidedGame } from './guided.js';
import { run } from './script.js';

const KEY = (u) => 'tbc_tutorial_' + (u?.id ?? 'anon');
const CHAPTERS = 6;
let active = null;

export function tutorialState(u = store.user) {
  try { return u ? localStorage.getItem(KEY(u)) : null; } catch { return null; }
}
export function markTutorial(u, v) {
  try { if (u) localStorage.setItem(KEY(u), v); } catch { /* sin almacenamiento */ }
}
export const isTutorialActive = () => !!active;

/** Cuenta recién creada (≤ 3 días) y sin tutorial hecho ni saltado. */
function shouldAutostart(u) {
  if (!u || tutorialState(u)) return false;
  let t = u.createdAt;
  if (typeof t === 'string') t = Date.parse(t);
  if (typeof t === 'number' && t < 1e12) t *= 1000;
  return !Number.isFinite(t) || Date.now() - t < 3 * 24 * 3600 * 1000;
}

const sleepFor = (D) => (ms) => new Promise((res, rej) => setTimeout(() => (D.dead ? rej(SKIP) : res()), ms));

/* ── mesa real (renderers de public/js/table) con la partida guionizada ── */
let tableCss = null;
function ensureTableCss() {
  if ([...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => /\/css\/table\.css(\?|$)/.test(l.getAttribute('href') || ''))) return Promise.resolve();
  return (tableCss ||= new Promise((res) => {
    const l = h('link', { rel: 'stylesheet', href: new URL('../../css/table.css', import.meta.url).href });
    l.onload = l.onerror = () => res();
    document.head.append(l);
    setTimeout(res, 1800);
  }));
}

async function openTable(D, mode) {
  const [kit, bj, hd, engine] = await Promise.all([
    import('../table/kit.js'), import('../table/blackjack.js'), import('../table/holdem.js'),
    import(`../../../shared/engine/${mode === 'holdem' ? 'holdem' : 'blackjack'}.js`),
  ]);
  await ensureTableCss();
  const art = await kit.loadArt();
  if (D.dead) throw SKIP;
  const root = h('div.tbl-root');
  D.stage.replaceChildren(root);
  D.showStage(true);
  let G = null;
  const ctx = { art, online: false, exit() {}, label: 'Tutorial', send: (a) => G.act(a), chat: null };
  const R = (mode === 'holdem' ? hd.createHoldemRenderer : bj.createBlackjackRenderer)(root, ctx);
  R.table.toggleSide(false);
  R.wait(null);
  const u = store.user;
  G = createGuidedGame({ mode, engine, youName: u?.displayName || u?.username || 'Tú', youAvatar: u?.avatarUrl || null, onView: (v) => R.render(v), onEvents: (e) => R.events(e) });
  return { R, G, destroy() { G.destroy(); try { R.destroy(); } catch { /* ya cerrada */ } root.remove(); } };
}

/* ── sobre de demostración: reutiliza la animación real de opening.js; si no está, una versión propia ── */
const DEMO_PACK = { id: 'moon', name: 'Sobre de La Luna · demostración' };
const DEMO_ITEMS = [{ kind: 'arcana', id: 'temperance', isNew: true }, { kind: 'arcana', id: 'wheel', isNew: true }, { kind: 'arcana', id: 'tower', isNew: true }];

function miniOpening(items) {
  return new Promise((resolve) => {
    let left = items.length;
    const done = h('button.btn.gold', { type: 'button', hidden: true, onClick: () => { ov.remove(); resolve(); } }, 'Continuar');
    const cards = items.map((it) => {
      const a = arcanaOf(it.id);
      const front = fromHTML(arcanaSVG(it.id), 'tuto-mc-face front'), back = fromHTML(cardBackSVG(), 'tuto-mc-face back');
      const el = h('button.tuto-mc', { type: 'button', 'aria-label': 'Revelar carta' }, h('div.tuto-mc-in', back, front), h('small', a.name));
      el.addEventListener('click', () => { if (el.classList.contains('on')) return; el.classList.add('on'); if (--left === 0) done.hidden = false; });
      return el;
    });
    const ov = h('div.tuto-mini', h('h2', DEMO_PACK.name), h('div.tuto-mc-row', cards), h('p.dim', 'Toca cada carta para revelarla.'), done);
    document.body.append(ov);
  });
}
async function openPack() {
  // El resumen final de opening.js ofrece «Abrir otro» (con precio) y «Ver colección» (navega): en una demostración
  // sobran, así que se sustituyen por un único «Continuar».
  const obs = new MutationObserver(() => {
    const sum = document.querySelector('.opening .pk-summary.on');
    if (!sum || sum.dataset.tuto) return;
    sum.dataset.tuto = '1';
    const box = sum.querySelector('.pk-sum-actions');
    box?.querySelectorAll('.btn').forEach((b) => { b.hidden = true; });
    box?.append(h('button.btn.gold.lg.tuto-continue', { type: 'button', onClick: () => closeOpenings() }, 'Continuar'));
    const t = sum.querySelector('.pk-sum-title');
    if (t) t.textContent = 'Cartas de demostración';
  });
  obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  try {
    const m = await import('../opening.js');
    await m.playOpening(DEMO_PACK, DEMO_ITEMS.map((i) => ({ ...i })));
  } catch (e) {
    console.warn('[tutorial] animación de sobre no disponible, uso la sencilla', e);
    await miniOpening(DEMO_ITEMS);
  } finally { obs.disconnect(); }
}
async function closeOpenings() {
  document.querySelectorAll('.tuto-mini').forEach((n) => n.remove());
  try { (await import('../opening.js')).forceCloseOpening?.(); } catch { /* sin apertura */ }
}

const arcanaThumbs = (ids) => h('div.tuto-thumbs', ids.map((id) => h('figure', fromHTML(arcanaSVG(id), 'tuto-thumb'), h('figcaption', arcanaOf(id).name))));

/* ── ciclo de vida ── */
export async function startTutorial({ navigate, replay = false } = {}) {
  if (active) return false;
  const user = store.user;
  if (!user) return false;
  await ensureCss();
  if (active) return false;
  if (location.hash.replace(/^#/, '').split('?')[0] !== '/' && location.hash !== '') navigate?.('/');

  let ended = false;
  const D = new Director({ chapters: CHAPTERS, onSkip: () => end('skipped') });
  const tables = new Set();
  const onHash = () => { if (location.hash.replace(/^#/, '').split('?')[0] !== '/' && location.hash !== '') end('left'); };
  window.addEventListener('hashchange', onHash);
  active = { D };

  function end(how, go) {
    if (ended) return;
    ended = true;
    window.removeEventListener('hashchange', onHash);
    D.abort();
    for (const t of tables) { try { t.destroy(); } catch { /* ya cerrada */ } }
    closeOpenings();
    if (how === 'done') D.finishProgress();
    D.destroy();
    active = null;
    if (how === 'done' || how === 'skipped') markTutorial(user, how);
    if (how === 'skipped') toast(replay ? 'Tutorial cerrado.' : 'Tutorial saltado. Puedes verlo cuando quieras desde «Cómo se juega».', 'info', 4200);
    if (how === 'done' && go) navigate?.(go);
  }

  const env = {
    D, sleep: sleepFor(D),
    openTable: async (mode) => { const t = await openTable(D, mode); tables.add(t); const d0 = t.destroy; t.destroy = () => { tables.delete(t); d0(); }; return t; },
    openPack, arcanaThumbs,
    finish: (go) => end('done', go),
  };
  // Si se llega aquí con la vista ya montada en el hub, el guion empieza enseguida.
  run(env).catch((e) => {
    if (isSkip(e)) return;
    console.error('[tutorial]', e);
    end('error');
    toast('El Cartomante se ha perdido entre las cartas. Prueba de nuevo desde «Cómo se juega».', 'warn', 5000);
  });
  return true;
}

/** Engancho de views/home.js: botón para relanzar y lanzamiento automático la primera vez. */
export function hubHook(root, { navigate } = {}) {
  const u = store.user;
  if (!u) return;
  const btn = h('button.btn.sm.ghost.tuto-relaunch', { type: 'button', onClick: () => startTutorial({ navigate, replay: true }) },
    h('span', { html: icon('eye', 18) }), 'Cómo se juega');
  (root.querySelector('.home-center') || root).append(btn);
  ensureCss();
  if (shouldAutostart(u)) {
    setTimeout(() => {
      if (!root.isConnected || active || tutorialState(u) || (location.hash && location.hash !== '#/')) return;
      startTutorial({ navigate });
    }, 1100);
  }
}
