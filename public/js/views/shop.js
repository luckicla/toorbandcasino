// Tienda: sobres en 2.5D (CSS 3D) y apertura épica.
import { A } from '../api.js';
import { store } from '../store.js';
import { packSVG, svgMask } from '../assets.js';
import { playOpening, forceCloseOpening } from '../opening.js';
import { h, fromHTML, tilt, gyroTilt, toast, toastError, loading, errorState, fmt, obolos } from '../ui.js';
import { icon, coin } from '../icons.js';

export const title = 'Tienda';

const RAR = [['comun', 'Común'], ['raro', 'Rara'], ['epico', 'Épica'], ['mitico', 'Mítica']];

function oddsPct(odds = {}) {
  const vals = RAR.map(([k]) => Math.max(0, Number(odds[k]) || 0));
  const sum = vals.reduce((a, b) => a + b, 0) || 1;
  return vals.map((v) => (v / sum) * 100);
}

export async function mount(root) {
  const cleanups = [];
  const host = h('div.page');
  root.append(host);
  host.append(h('div.page-title', h('h1', 'Tienda del Arcano'), h('p', 'Cada sobre guarda un fragmento del destino.')), loading('Desempolvando los sobres…'));

  let packs = [], balance = store.user?.balance ?? 0, rendered = false;
  const buyBtns = new Map();

  async function load() {
    try {
      const r = await A.shop();
      packs = r.packs || []; balance = r.balance ?? balance;
      store.setBalance(balance);
      paint();
    } catch (e) {
      host.replaceChildren(h('div.page-title', h('h1', 'Tienda del Arcano')), errorState(e, load));
    }
  }

  function paint() {
    const grid = h('div.packs');
    const tiltTargets = [];
    packs.forEach((p, i) => {
      const svg = packSVG(p.id);
      const mask = svgMask(svg);
      const face = h('div.pack3d-face', fromHTML(svg, 'pack3d-art'), h('div.pack3d-holo'), h('div.pack3d-glare'));
      const layers = [3, 2, 1].map((k) => h('div.pack3d-layer', { style: { transform: `translateZ(${-k * 4}px)`, filter: `brightness(${1 - k * .18})` } }));
      const pack3d = h('div.pack3d', { style: { '--pack-mask': mask, '--fd': -i * 1.1 + 's' }, role: 'img', 'aria-label': p.name },
        h('div.pack3d-float', h('div.pack3d-tilt', ...layers, face)), h('div.pack3d-shadow'));
      cleanups.push(tilt(pack3d, { max: 18 }));
      tiltTargets.push(pack3d);
      pack3d.addEventListener('click', () => buy(p));

      const pct = oddsPct(p.odds);
      const odds = h('div.odds',
        h('div.odds-bar', RAR.map(([k], j) => pct[j] > 0 && h('i', { class: 'r-' + k, style: { flexGrow: Math.max(pct[j], 2) }, title: `${RAR[j][1]} ${pct[j].toFixed(pct[j] < 10 ? 1 : 0)}%` }))),
        h('div.odds-legend', RAR.map(([k, l], j) => pct[j] > 0 && h('span', { class: 'r-' + k }, h('i'), `${l} ${pct[j].toFixed(pct[j] < 10 ? 1 : 0)}%`))));

      const btn = h('button.btn.gold.block', { type: 'button', onClick: () => buy(p) });
      buyBtns.set(p.id, { btn, pack: p });

      grid.append(h('article.pack-card', { style: { '--i': i } },
        pack3d,
        h('div.pack-info.noir',
          h('h3', p.name),
          h('div.pack-sub', h('span.chip', `${p.cards} cartas`)),
          h('p.pack-desc', p.desc || ''),
          odds, btn)));
    });
    host.replaceChildren(h('div.page-title', h('h1', 'Tienda del Arcano'), h('p', 'Cada sobre guarda un fragmento del destino.')),
      h('div.shop-wallet', h('span.dim', 'Tienes'), obolos(store.user?.balance ?? balance, { size: 24 })), grid,
      h('p.center.faint.small', { style: 'margin-top:2rem' }, 'Los Óbolos son moneda ficticia del juego. No tienen valor real.'));
    rendered = true;
    paintButtons();
    cleanups.push(gyroTilt(() => tiltTargets));
  }

  function paintButtons() {
    const bal = store.user?.balance ?? balance;
    for (const { btn, pack } of buyBtns.values()) {
      const can = bal >= pack.price;
      btn.disabled = false;
      btn.classList.toggle('is-poor', !can);
      btn.replaceChildren(h('span.coin-ico', { html: coin(20) }), fmt(pack.price), can ? ' · Comprar' : ' · Faltan ' + fmt(pack.price - bal));
    }
  }
  cleanups.push(store.subscribe(() => { if (rendered) { paintButtons(); const w = host.querySelector('.shop-wallet'); if (w) w.replaceChildren(h('span.dim', 'Tienes'), obolos(store.user?.balance ?? 0, { size: 24 })); } }));

  let buying = false;
  async function buy(p) {
    if (buying) return;
    if ((store.user?.balance ?? 0) < p.price) { toast(`Te faltan ${fmt(p.price - (store.user?.balance ?? 0))} Óbolos para este sobre.`, 'warn'); return; }
    buying = true;
    const entry = buyBtns.get(p.id);
    entry?.btn.classList.add('is-busy');
    try {
      const r = await A.open(p.id);
      store.setBalance(r.balance);
      entry?.btn.classList.remove('is-busy');
      await playOpening(p, r.items);
    } catch (e) {
      toastError(e);
    } finally {
      entry?.btn.classList.remove('is-busy');
      buying = false;
      if (rendered) paintButtons();
    }
  }

  load();
  return () => { forceCloseOpening(); cleanups.forEach((c) => c && c()); };
}
