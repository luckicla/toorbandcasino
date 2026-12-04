// Arranque de la SPA: arte, sesión, HUD, ambiente, router.
import { A, onUnauthorized } from './api.js';
import { store } from './store.js';
import { startRouter, onRoute, navigate, currentRoute } from './router.js';
import { socket } from './socket.js';
import { loadArt, logoMarkSVG } from './assets.js';
import { h, $, countTo, toast, reducedMotion } from './ui.js';
import { icon, coin } from './icons.js';
import { avatarWithFrame } from './cosmeticsui.js';
import { quality } from './quality.js';
// Audio (≈90 KB) y menús contextuales (≈37 KB) no hacen falta para el primer pintado: se cargan tras él (ver `cargaDiferida`).

/* ───────── Ambiente: estrellas, polvo flotante, resplandor de velas ───────── */
function buildAmbient() {
  const amb = $('#ambient');
  amb.append(h('div.amb-vignette'), h('div.amb-noise'), h('div.amb-glow.l'), h('div.amb-glow.r'));
  const mobile = window.innerWidth < 700;
  const stars = h('div.amb-stars'), dust = h('div.amb-dust');
  amb.append(stars, dust);
  // Estrellas y polvo según la calidad gráfica (Alta: todas · Media: ~40 % · Baja: ninguna; ver js/quality.js).
  const fill = () => {
    const k = quality.fx.ambient;
    stars.replaceChildren(); dust.replaceChildren();
    for (let i = 0, n = Math.round((mobile ? 40 : 80) * k); i < n; i++) {
      stars.append(h('i', { style: { left: Math.random() * 100 + '%', top: Math.random() * 100 + '%', '--s': (Math.random() * 1.8 + 0.6).toFixed(2) + 'px', '--d': (Math.random() * 5 + 3).toFixed(1) + 's', '--dl': (-Math.random() * 6).toFixed(1) + 's', '--o': (Math.random() * 0.6 + 0.25).toFixed(2) } }));
    }
    if (!reducedMotion()) for (let i = 0, n = Math.round((mobile ? 16 : 34) * k); i < n; i++) {
      dust.append(h('i', { style: { left: Math.random() * 100 + '%', '--s': (Math.random() * 3 + 1.2).toFixed(1) + 'px', '--d': (Math.random() * 28 + 22).toFixed(1) + 's', '--dl': (-Math.random() * 40).toFixed(1) + 's', '--x': ((Math.random() - 0.5) * 120).toFixed(0) + 'px', '--o': (Math.random() * 0.45 + 0.2).toFixed(2) } }));
    }
  };
  fill();
  quality.onChange(fill);
}

/* ───────── HUD ───────── */
const NAV = [['/play', 'Jugar', 'play'], ['/shop', 'Tienda', 'pack'], ['/collection', 'Colección', 'cards'], ['/friends', 'Amigos', 'friends']];

function buildHud() {
  const hud = $('#hud');
  const back = h('button.icon-btn.hud-back', { type: 'button', 'aria-label': 'Volver', html: icon('back', 22), onClick: () => {
    const r = currentRoute();
    const fallback = r?.route?.view === 'rooms' ? '/play' : '/';
    if (history.length > 1 && r?.route?.view !== 'rooms') history.back(); else navigate(fallback);
  } });
  const brand = h('a.hud-brand', { href: '#/', 'aria-label': 'Inicio', html: logoMarkSVG() });
  const title = h('div.hud-title');
  const nav = h('nav.hud-nav', NAV.map(([p, label]) => h('a', { href: '#' + p, dataset: { p } }, label)));
  const balNum = h('b', '0');
  const bal = h('a.hud-balance', { href: '#/shop', title: 'Óbolos: ir a la tienda' }, h('span.coin-ico', { html: coin(22) }), balNum);
  const av = h('a.hud-avatar', { href: '#/profile', 'aria-label': 'Tu perfil' });
  hud.replaceChildren(h('div.hud-left', back, brand), title, nav, h('div.hud-right', bal, av));

  const sync = (u) => {
    if (!u) return;
    countTo(balNum, u.balance ?? 0);
    av.replaceChildren(avatarWithFrame(u, u.cosmetics?.frame ? 32 : 40, '', { animate: false }));
  };
  store.subscribe(sync);
  sync(store.user);

  onRoute((info) => {
    const full = !!info.mod.fullscreen || info.route.public;
    hud.hidden = full;
    const t = typeof info.mod.title === 'function' ? info.mod.title(info) : info.mod.title;
    title.textContent = info.route.view === 'home' ? '' : t || '';
    back.hidden = info.route.view === 'home';
    for (const a of nav.children) a.classList.toggle('on', info.path === a.dataset.p || (a.dataset.p === '/play' && info.path === '/rooms'));
  });
}

/* ───────── Arranque ───────── */
/** Módulos que no bloquean el primer pintado: menús contextuales y música (el audio exige un gesto del usuario de todos modos). */
function cargaDiferida() {
  let armed = false;
  const idle = window.requestIdleCallback ? (f) => window.requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 400);
  const go = () => {
    import('./contextmenu.js').catch((e) => console.warn('[contextmenu]', e));   // menús contextuales (clic derecho / pulsación larga)
    import('./audio/music.js').then(({ music, sceneForRoute }) => {
      music.init();
      const cur = currentRoute();
      if (cur) music.setScene(sceneForRoute(cur));
      onRoute((info) => music.setScene(sceneForRoute(info)));
    }).catch((e) => console.warn('[audio]', e));
  };
  onRoute(() => { if (!armed) { armed = true; idle(go); } });
}

async function boot() {
  buildAmbient();
  onUnauthorized(() => {
    if (!store.user) return;
    store.setUser(null);
    toast('Tu sesión se ha cerrado. Vuelve a entrar.', 'warn');
    navigate('/login');
  });
  // La sesión y el arte se piden a la vez (antes iban en serie: −1 viaje de red, mucho más con Supabase).
  const me = A.me().then((r) => ({ user: r.user }), (e) => ({ error: e }));
  await loadArt();
  try {
    const r = await me;
    if (r.error) throw r.error;
    store.setUser(r.user);
  } catch (e) {
    store.setUser(null);
    if (e.status === 0) toast(e.message, 'err', 6000);
  }
  buildHud();
  cargaDiferida();
  // Presencia: aviso discreto cuando un amigo se conecta.
  let first = true; const seen = new Map();
  socket.onPresence((p) => {
    if (!first) for (const [u, s] of p) if (s.online && seen.get(u) === false) toast(`${u} acaba de conectarse.`, 'info', 2600);
    first = false;
    seen.clear(); for (const [u, s] of p) seen.set(u, s.online);
  });
  startRouter($('#view'));
}

boot().catch((e) => {
  console.error(e);
  const v = $('#view');
  v.replaceChildren(h('div.state.state-error', h('p', 'No se pudo iniciar Toorband Casino: ' + (e?.message || e)), h('button.btn', { onClick: () => location.reload() }, 'Recargar')));
});
