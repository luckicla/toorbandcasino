// Tienda: sobres en 2.5D (CSS 3D) y apertura épica.
import { A } from '../api.js';
import { store } from '../store.js';
import { packImg } from '../assets.js';
import { whenVisible } from '../lazy.js';
import { playOpening, forceCloseOpening } from '../opening.js';
import { confirmBuyPack } from '../quickopen.js';
import { h, fromHTML, tilt, gyroTilt, toast, toastError, loading, errorState, fmt, obolos, openModal } from '../ui.js';
import { icon, coin } from '../icons.js';
import { packRig } from '../tiltrig.js';
import { loadDecks, DECKS, DEFAULT_DECK, DECK_BOX_EXOTIC_ODDS, equippedDeck, equipDeck, normDeck, pct } from '../decks.js';
import { deckBox3D, openDeckViewer, confirmBuyDeck } from '../deckui.js';
import { playBoxOpening } from '../boxopening.js';
import { createCosmeticsShop } from '../shopcosmetics.js';
import { isMob, carousel, swipeTabs, packSheet } from '../mobile.js';   // móvil: carrusel, pestañas deslizables y hoja de detalle

export const title = 'Tienda';

const RAR = [['comun', 'Común'], ['raro', 'Rara'], ['epico', 'Épica'], ['mitico', 'Mítica']];

function oddsPct(odds = {}) {
  const vals = RAR.map(([k]) => Math.max(0, Number(odds[k]) || 0));
  const sum = vals.reduce((a, b) => a + b, 0) || 1;
  return vals.map((v) => (v / sum) * 100);
}

export async function mount(root, { query = {} } = {}) {
  const cleanups = [];
  const host = h('div.page');
  root.append(host);
  host.append(h('div.page-title', h('h1', 'Tienda del Arcano'), h('p', 'Cada sobre guarda un fragmento del destino.')), loading('Desempolvando los sobres…'));

  let packs = [], balance = store.user?.balance ?? 0, rendered = false;
  let decks = [], tab = ['barajas', 'perfil'].includes(query.tab) ? query.tab : 'sobres';
  let decksPanel = null, packsPanel = null, tabsEl = null;
  const cosShop = createCosmeticsShop({ cleanups });     // pestaña «Perfil» (marcos, retratos, fondos, títulos y Sobre del Espejo)
  let shopData = null;
  const buyBtns = new Map();
  const deckCards = new Map();   // id → { refresh() }
  const deckBoxes = [];          // cajas 3D del panel (giroscopio)

  async function load() {
    try {
      const r = await A.shop();
      packs = r.packs || []; balance = r.balance ?? balance; shopData = r;
      await loadDecks();
      decks = mergeDecks(r.decks);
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
      const artBox = h('div.pack3d-art');   // el arte (≈1.000 nodos) se construye al acercarse a la pantalla: con otra pestaña activa no se construye
      const face = h('div.pack3d-face', artBox, h('div.pack3d-holo', h('i')), h('div.pack3d-glare', h('i')));
      const layers = [3, 2, 1].map((k) => h('div.pack3d-layer', { style: { transform: `translateZ(${-k * 4}px)`, '--k': k } }));   // el tono por capa lo calcula el CSS (sin filter por capa)
      const pack3d = h('div.pack3d.pack-pending', { style: { '--fd': -i * 1.1 + 's' }, role: 'img', 'aria-label': p.name },
        h('div.pack3d-float', h('div.pack3d-tilt', ...layers, h('div.pack3d-dshadow', h('i')), face)), h('div.pack3d-shadow'));
      cleanups.push(whenVisible(pack3d, () => {
        const art = packImg(p.id);   // dibujo + silueta (blob compartida) para la máscara de las capas 3D, el brillo y el holo
        artBox.append(art.el);
        pack3d.style.setProperty('--pack-mask', art.mask);
        pack3d.classList.remove('pack-pending');
      }));
      cleanups.push(tilt(pack3d, { max: 18, rig: packRig(pack3d) }));
      tiltTargets.push(pack3d);
      pack3d.addEventListener('click', () => (isMob() ? packSheet(card) : buy(p)));   // en móvil el toque abre el detalle (no compra a ciegas)

      const pct = oddsPct(p.odds);
      const odds = h('div.odds',
        h('div.odds-bar', RAR.map(([k], j) => pct[j] > 0 && h('i', { class: 'r-' + k, style: { flexGrow: Math.max(pct[j], 2) }, title: `${RAR[j][1]} ${pct[j].toFixed(pct[j] < 10 ? 1 : 0)}%` }))),
        h('div.odds-legend', RAR.map(([k, l], j) => pct[j] > 0 && h('span', { class: 'r-' + k }, h('i'), `${l} ${pct[j].toFixed(pct[j] < 10 ? 1 : 0)}%`))));

      const btn = h('button.btn.gold.block', { type: 'button', onClick: () => buy(p) });
      buyBtns.set(p.id, { btn, pack: p });

      const card = h('article.pack-card', { style: { '--i': i } },
        pack3d,
        h('div.pack-info.noir',
          h('h3', p.name),
          h('div.pack-sub', h('span.chip', `${p.cards} cartas`)),
          h('p.pack-desc', p.desc || ''),
          odds, h('div.pack-buy', btn, h('button.pack-more', { type: 'button', 'aria-label': `Detalles y probabilidades: ${p.name}`, html: icon('info', 22), onClick: () => packSheet(card) }))));
      grid.append(card);
    });
    const packCar = carousel(grid, { label: 'Sobres' }); cleanups.push(packCar.dispose);
    packsPanel = h('div.shop-panel#panel-sobres', { role: 'tabpanel' }, packCar.el);
    decksPanel = h('div.shop-panel#panel-barajas', { role: 'tabpanel', hidden: true });
    tabsEl = h('div.tabs.shop-tabs', { role: 'tablist' },
      [['sobres', 'Sobres'], ['barajas', 'Barajas'], ['perfil', 'Perfil']].map(([k, l]) => h('button', { type: 'button', role: 'tab', dataset: { tab: k }, onClick: () => setTab(k) }, l)));
    host.replaceChildren(h('div.page-title', h('h1', 'Tienda del Arcano'), h('p', 'Sobres de destino, barajas para tu mesa y adornos para tu perfil.')),
      h('div.shop-wallet', h('span.dim', 'Tienes'), obolos(store.user?.balance ?? balance, { size: 24 })), tabsEl, packsPanel, decksPanel, cosShop.el,
      h('p.center.faint.small', { style: 'margin-top:2rem' }, 'Los Óbolos son moneda ficticia del juego. No tienen valor real.'));
    cleanups.push(swipeTabs(tabsEl, host));
    rendered = true;
    paintButtons();
    cleanups.push(gyroTilt(() => tiltTargets));
    setTab(tab, false);
  }

  function setTab(k, push = true) {
    tab = k;
    for (const b of tabsEl.children) { const on = b.dataset.tab === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }
    packsPanel.hidden = k !== 'sobres';
    decksPanel.hidden = k !== 'barajas';
    cosShop.el.hidden = k !== 'perfil';
    if (k === 'barajas' && !decksPanel.firstChild) paintDecks();
    if (k === 'perfil') { cosShop.setData(shopData); cosShop.activate(); }
    if (push) { try { history.replaceState(null, '', k === 'barajas' ? '#/shop?tab=barajas' : k === 'perfil' ? '#/shop?tab=perfil' : '#/shop'); } catch { /* sin history */ } }
  }

  /* ───── Barajas ───── */
  function mergeDecks(server) {
    const byId = new Map((server || []).map((d) => [d.id, d]));
    const list = (server && server.length ? server : DECKS.map((d) => ({ ...d, owned: d.price === 0, exoticOwned: false })));
    return list.map((d) => ({ ...(DECKS.find((x) => x.id === d.id) || {}), ...(byId.get(d.id) || d) })).filter((d) => d.id !== DEFAULT_DECK && !(d.price === 0));
  }
  const deckOf = (id) => decks.find((d) => d.id === id);
  const isEquipped = (id, exo = false) => { const e = equippedDeck(); return e.id === id && e.exotic === exo; };

  function paintDecks() {
    deckCards.clear(); deckBoxes.length = 0;
    const grid = h('div.decks');
    decks.forEach((d, i) => grid.append(deckCard(d, i)));
    const n = decks.filter((d) => d.owned).length;
    decksPanel.replaceChildren(
      h('p.center.dim.decks-intro', `${n} de ${decks.length} barajas en tu poder. Cada baraja se vende en su caja: al abrirla, ${pct(DECK_BOX_EXOTIC_ODDS)} de probabilidad de que salga también su versión exótica.`),
      (() => { const dcar = carousel(grid, { label: 'Barajas' }); cleanups.push(dcar.dispose); return dcar.el; })());
    refreshDecks();
    cleanups.push(gyroTilt(() => deckBoxes));
  }

  function deckCard(d, i) {
    const fan = deckBox3D(d.id, { index: i, lazy: true });   // lazy: el arte de la caja se construye al acercarse a la pantalla
    cleanups.push(fan.dispose);
    deckBoxes.push(fan.el);
    fan.el.addEventListener('click', () => view(d));
    fan.el.setAttribute('role', 'button'); fan.el.tabIndex = 0;
    fan.el.setAttribute('aria-label', `Ver la caja de la baraja ${d.name}`);
    fan.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); view(d); } });
    const badges = h('div.deck-badges');
    const btn = h('button.btn.gold.block', { type: 'button' });
    const exo = h('div.deck-exo');
    const peek = h('button.btn.ghost.sm', { type: 'button', onClick: () => view(d) }, 'Ver baraja');
    const el = h('article.deck-card', { style: { '--i': Math.min(i, 12) }, dataset: { deck: d.id } },
      fan.el,
      h('div.deck-info.noir', h('h3', d.name), badges, h('p.deck-desc', d.desc || ''), exo, h('div.deck-actions', btn, peek)));
    const entry = {
      refresh() {
        const cur = deckOf(d.id) || d;
        const eq = isEquipped(cur.id, false), eqX = isEquipped(cur.id, true);
        el.classList.toggle('owned', !!cur.owned); el.classList.toggle('equipped', eq || eqX);
        badges.replaceChildren(...[h('span.chip', cur.theme),
          cur.owned ? h('span.chip.ok', 'Comprada') : null,
          (eq || eqX) ? h('span.chip.crimson', { html: icon('check', 12) + (eqX ? ' Equipada · exótica' : ' Equipada') }) : null].filter(Boolean));
        exo.replaceChildren(h('span', { html: icon(cur.exoticOwned ? 'sparkle' : 'lock', 14) }),
          cur.exoticOwned ? h('span', 'Exótica: ', h('b', cur.exoticName || '')) : h('span', `Exótica: ${pct(DECK_BOX_EXOTIC_ODDS)} al abrir la caja · también en sobres`));
        exo.classList.toggle('got', !!cur.exoticOwned);
        btn.disabled = false; btn.classList.remove('is-poor', 'ghost', 'crimson'); btn.classList.add('gold');
        let showPeek = true;
        if (!cur.owned) {
          const bal = store.user?.balance ?? balance, can = bal >= cur.price;
          btn.classList.toggle('is-poor', !can);
          btn.replaceChildren(h('span.coin-ico', { html: coin(20) }), fmt(cur.price), can ? ' · Comprar' : ' · Faltan ' + fmt(cur.price - bal));
          btn.onclick = () => buyDeck(cur);
        } else if (eq && !cur.exoticOwned) {
          btn.classList.replace('gold', 'ghost'); btn.disabled = true; btn.replaceChildren('Equipada');
        } else if (!eq) {
          btn.replaceChildren('Equipar'); btn.onclick = () => equip(cur, false);
        } else { btn.replaceChildren('Ver baraja'); btn.onclick = () => view(cur); showPeek = false; }
        peek.hidden = !showPeek;
      },
    };
    deckCards.set(d.id, entry);
    return el;
  }

  function refreshDecks() { for (const e of deckCards.values()) e.refresh(); }

  async function buyDeck(d) {
    const bal = store.user?.balance ?? balance;
    if (bal < d.price) { toast(`Te faltan ${fmt(d.price - bal)} Óbolos para esta baraja.`, 'warn'); return false; }
    if (!(await confirmBuyDeck(d, bal))) return false;
    try {
      const r = await A.buyDeck(d.id);
      if (typeof r.balance === 'number') { balance = r.balance; store.setBalance(r.balance); }
      if (Array.isArray(r.decks)) decks = mergeDecks(r.decks); else { const x = deckOf(d.id); if (x) { x.owned = true; if (r.deck?.exotic) x.exoticOwned = true; } }
      const got = normDeck(r.deck ?? { id: d.id });
      // comprar = abrir la caja (con animación; si toca la exótica, escena épica)
      await playBoxOpening({ deckId: d.id, exotic: got.exotic, onEquip: (exo) => equipDeck(d.id, exo).then(() => { refreshDecks(); }) });
      refreshDecks();
      toast(got.exotic ? `¡Exótica! «${d.exoticName}» se une a «${d.name}».` : `«${d.name}» ya es tuya. Equípala para verla en la mesa.`, 'ok');
      return true;
    } catch (e) { toastError(e); return false; }
  }

  async function equip(d, exotic) {
    try {
      await equipDeck(d.id, exotic);
      refreshDecks();
      toast(`«${exotic ? d.exoticName : d.name}» equipada: así lucirán tus cartas en la mesa.`, 'ok');
    } catch (e) { toastError(e); }
  }

  function view(d) {
    openDeckViewer({
      deck: d, packs,
      getState: () => { const x = deckOf(d.id) || d; return { owned: !!x.owned, exoticOwned: !!x.exoticOwned, equipped: equippedDeck(), balance: store.user?.balance ?? balance }; },
      onBuy: (dk) => buyDeck(deckOf(dk.id) || dk),
      onEquip: (dk, exo) => equip(deckOf(dk.id) || dk, exo),
    });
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
  cleanups.push(store.subscribe(() => { if (rendered) { paintButtons(); refreshDecks(); const w = host.querySelector('.shop-wallet'); if (w) w.replaceChildren(h('span.dim', 'Tienes'), obolos(store.user?.balance ?? 0, { size: 24 })); } }));

  let buying = false;
  async function buy(p, confirmed = false) {
    if (buying) return;
    if ((store.user?.balance ?? 0) < p.price) { toast(`Te faltan ${fmt(p.price - (store.user?.balance ?? 0))} Óbolos para este sobre.`, 'warn'); return; }
    buying = true;
    if (!confirmed && !(await confirmBuyPack(p, store.user?.balance ?? 0, openModal))) { buying = false; return; }
    const entry = buyBtns.get(p.id);
    entry?.btn.classList.add('is-busy');
    let again = false;
    try {
      const r = await A.open(p.id);
      store.setBalance(r.balance);
      entry?.btn.classList.remove('is-busy');
      const res = await playOpening(p, r.items);
      again = !!res?.again;      // «Abrir otro» del resumen
    } catch (e) {
      toastError(e);
    } finally {
      entry?.btn.classList.remove('is-busy');
      buying = false;
      if (rendered) paintButtons();
    }
    if (again && rendered) setTimeout(() => buy(p, true), 80);
  }

  load();
  return () => { forceCloseOpening(); cleanups.forEach((c) => c && c()); };
}
