// Colección: rejilla de los 22 Arcanos, detalle con tilt 3D, mejorar/crear y editor de Tirada.
import { A } from '../api.js';
import { store } from '../store.js';
import { ARCANA, BY_ID, arcanaSVG, arcanaImg, svgMask, rarityLabel, RARITY_ORDER, arcanaOf } from '../assets.js';
import { h, fromHTML, tilt, gyroTilt, toast, toastError, openModal, loading, errorState, fmt, debounce, busy } from '../ui.js';
import { icon } from '../icons.js';
import { loadDecks, DECKS, DEFAULT_DECK, normDeck, equippedDeck, equipDeck, deckName } from '../decks.js';
import { deckBox3D, openDeckViewer } from '../deckui.js';
import { isMob, swipeTabs, touchDrag, variantPager } from '../mobile.js';   // móvil: pestañas deslizables, arrastre con el dedo, variantes en carrusel
import { explainBadge, showArcanaTip } from '../tooltip.js';
import { whenVisible } from '../lazy.js';
import { arcanaRest } from '../../shared/arcana.js';
import { arcanaTextInto } from '../arcanarich.js';

const restTxt = (lv) => { const n = arcanaRest(lv); return `${n} ${n === 1 ? 'mano' : 'manos'}`; };

export const title = 'Colección';

const CRAFT_COST = { comun: 40, raro: 100, epico: 250, mitico: 600 };
const UPGRADE = { 2: { copies: 2, item: 'glifo_menor', qty: 3, label: 'glifos menores' }, 3: { copies: 3, item: 'glifo_mayor', qty: 2, label: 'glifos mayores' } };
const ROMAN_LV = ['', 'I', 'II', 'III'];

export async function mount(root, { query = {} } = {}) {
  let tab = query.tab === 'barajas' ? 'barajas' : 'arcanos';
  let decksPanel = null, arcanaPanel = null, tabsEl = null, deckGrids = null;
  let data = null;               // { cards:Map, items, loadout:[] }
  let rarityFilter = 'all', onlyOwned = false;
  const cleanups = [];
  const deckCleanups = [];
  const host = h('div.page');
  root.append(host);
  host.append(h('div.page-title', h('h1', 'Colección'), h('p', 'Los veintidós Arcanos Mayores.')), loading('Barajando tu colección…'));

  const owned = (id) => data.cards.get(id);

  async function load() {
    try {
      const r = await A.collection();
      await loadDecks();
      data = { cards: new Map((r.cards || []).map((c) => [c.id, c])), items: r.items || {}, loadout: [...(r.loadout || [])],
        decks: new Set((r.decks || []).map((d) => d.id + (d.exotic ? ':x' : ''))) };
      if (r.equippedDeck) store.patchUser({ equippedDeck: normDeck(r.equippedDeck) });
      build();
    } catch (e) { host.replaceChildren(h('div.page-title', h('h1', 'Colección')), errorState(e, load)); }
  }

  /* ───── Estructura ───── */
  let gridEl, statsEl, slotsEl, saveNote, chipsEl;
  function build() {
    statsEl = h('div.coll-stats');
    chipsEl = h('div.filter-chips');
    gridEl = h('div.coll-grid');
    slotsEl = h('div.slots');
    saveNote = h('small.faint.center');
    const panel = h('aside.tirada.noir',
      h('h3.panel-title', 'Tu Tirada'),
      slotsEl,
      h('p.hint.center', { style: 'margin:.8rem 0 0' }, 'Arrastra un Arcano a un hueco, o usa el botón ', h('b', '+'), '. Hasta 3.'),
      saveNote);
    arcanaPanel = h('div.coll-panel', { role: 'tabpanel' }, statsEl,
      h('div.coll-layout', h('div.coll-main', h('p.hint.center.coll-touch-hint', 'Toca ＋ para añadir a la Tirada. Mantén pulsado y arrastra a un hueco, o mantén sin mover para ver la ficha.'), h('div.coll-toolbar', chipsEl, h('label.switch', h('input', { type: 'checkbox', onChange: (e) => { onlyOwned = e.target.checked; paintGrid(); } }), h('span.track'), h('span.small', 'Solo conseguidas'))), gridEl), panel));
    decksPanel = h('div.coll-panel', { role: 'tabpanel', hidden: true });
    tabsEl = h('div.tabs.shop-tabs', { role: 'tablist' }, [['arcanos', 'Arcanos'], ['barajas', 'Barajas']].map(([k, l]) => h('button', { type: 'button', role: 'tab', dataset: { tab: k }, onClick: () => setTab(k) }, l)));
    host.replaceChildren(
      h('div.page-title', h('h1', 'Colección'), h('p', 'Los veintidós Arcanos Mayores y tus barajas.')),
      tabsEl, arcanaPanel, decksPanel);
    paintStats(); paintChips(); paintGrid(); paintSlots();
    cleanups.push(swipeTabs(tabsEl, host));
    cleanups.push(touchDrag(gridEl, {            // táctil: mantener 220 ms + arrastrar una carta a un hueco de la Tirada
      itemOf: (t) => { const el = t.closest('.ctile.owned'); return el ? { el, id: el.dataset.arc } : null; },
      slotOf: (x, y) => { const el = document.elementFromPoint(x, y)?.closest('.slot'); return el ? { el, i: +el.dataset.i } : null; },
      onDrop: (id, i) => dropOnSlot(i, id),
    }));
    setTab(tab, false);
  }

  function setTab(k, push = true) {
    tab = k;
    for (const b of tabsEl.children) { const on = b.dataset.tab === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }
    arcanaPanel.hidden = k !== 'arcanos';
    decksPanel.hidden = k !== 'barajas';
    if (k === 'barajas' && !decksPanel.firstChild) paintDecksTab();
    if (push) { try { history.replaceState(null, '', k === 'barajas' ? '#/collection?tab=barajas' : '#/collection'); } catch { /* sin history */ } }
  }

  /* ───── Barajas ───── */
  const hasDeck = (id, exo = false) => (!exo && id === DEFAULT_DECK) || data.decks.has(id + (exo ? ':x' : ''));
  const isEq = (id, exo) => { const e = equippedDeck(); return e.id === id && e.exotic === !!exo; };
  const deckList = () => DECKS.filter((d) => d.id === DEFAULT_DECK || d.price > 0 || data.decks.has(d.id));

  function paintDecksTab() {
    const list = deckList();
    const normal = list.filter((d) => hasDeck(d.id)).length, exo = list.filter((d) => d.id !== DEFAULT_DECK && hasDeck(d.id, true)).length;
    const totalExo = list.filter((d) => d.id !== DEFAULT_DECK).length;
    const eq = equippedDeck();
    const eqDeck = list.find((d) => d.id === eq.id);
    decksPanel.replaceChildren(
      h('div.coll-stats',
        h('div.stat', h('b', `${normal}/${list.length}`), h('small', 'Barajas')),
        h('div.stat', h('b', `${exo}/${totalExo}`), h('small', 'Exóticas')),
        h('div.stat.wide', h('b', eqDeck ? (eq.exotic ? eqDeck.exoticName : eqDeck.name) : '—'), h('small', 'En tu mesa'))),
      h('h2.coll-h', 'Barajas'), (deckGrids = { normal: h('div.dtiles'), exotic: h('div.dtiles') }).normal,
      h('h2.coll-h.exo-h', 'Exóticas ', h('small', 'al abrir la caja (2 %) y en sobres')), deckGrids.exotic);
    list.forEach((d, i) => deckGrids.normal.append(deckTile(d, false, i)));
    list.filter((d) => d.id !== DEFAULT_DECK).forEach((d, i) => deckGrids.exotic.append(deckTile(d, true, i)));
  }

  function deckTile(d, exo, i) {
    const have = hasDeck(d.id, exo), eq = isEq(d.id, exo);
    const fan = deckBox3D(d.id, { exotic: exo && have, silhouette: !have, index: i, tiltMax: 12, lazy: true });
    deckCleanups.push(fan.dispose);
    const name = exo ? (d.exoticName || d.name) : d.name;
    const open = () => viewDeck(d, exo);
    fan.el.addEventListener('click', () => (have || !exo ? open() : (location.hash = '#/shop?tab=barajas')));
    const btn = have
      ? (eq ? null   // la baraja equipada ya lo indica el chip «Equipada»: sin botón repetido
        : h('button.btn.sm.gold', { type: 'button', onClick: (e) => { e.stopPropagation(); equip(d, exo); } }, 'Equipar'))
      : exo ? null : h('a.btn.sm.ghost', { href: '#/shop?tab=barajas' }, `Comprar · ${fmt(d.price)}`);
    return h('article.dtile' + (have ? '.owned' : '.locked') + (exo ? '.exo' : '') + (eq ? '.equipped' : ''), { dataset: { deck: d.id } },
      fan.el,
      h('div.dtile-info', h('h3', have || !exo ? name : '???'),
        h('div.dtile-sub', eq ? h('span.chip.crimson', { html: icon('check', 12) + ' Equipada' }) : have ? h('span.chip.ok', exo ? 'Conseguida' : 'Tuya') : (exo ? h('a.chip', { href: '#/shop?tab=barajas', title: '2 % al abrir la caja de la baraja · también en sobres' }, '2 % en su caja · sobres') : h('span.chip', 'Sin comprar'))),
        btn));
  }

  function viewDeck(d, exo) {
    openDeckViewer({
      deck: d, startExotic: exo,
      shopHref: exo ? '#/shop' : '#/shop?tab=barajas',
      getState: () => ({ owned: hasDeck(d.id), exoticOwned: d.id !== DEFAULT_DECK && hasDeck(d.id, true), equipped: equippedDeck(), balance: store.user?.balance ?? 0 }),
      onEquip: (dk, x) => equip(dk, x),
    });
  }

  async function equip(d, exo) {
    try {
      await equipDeck(d.id, !!exo);
      for (const g of deckCleanups.splice(0)) g && g();
      decksPanel.replaceChildren(); paintDecksTab();
      toast(`«${exo ? d.exoticName : d.name}» equipada: así lucirán tus cartas en la mesa.`, 'ok');
    } catch (e) { toastError(e); }
  }

  function paintStats() {
    const have = [...data.cards.values()].length;
    const it = data.items;
    statsEl.replaceChildren(
      h('div.stat', h('b', `${have}/${ARCANA.length}`), h('small', 'Arcanos')),
      h('div.stat', h('span', { html: icon('dust', 22) }), h('b', fmt(it.polvo || 0)), h('small', 'Polvo')),
      h('div.stat', h('span', { html: icon('glyph', 22) }), h('b', fmt(it.glifo_menor || 0)), h('small', 'Glifos menores')),
      h('div.stat', h('span.gl2', { html: icon('glyph', 22) }), h('b', fmt(it.glifo_mayor || 0)), h('small', 'Glifos mayores')));
  }

  function paintChips() {
    chipsEl.replaceChildren(...[['all', 'Todas'], ...RARITY_ORDER.map((r) => [r, rarityLabel(r)])].map(([k, l]) =>
      h('button.chip' + (k !== 'all' ? '.r-' + k : '') + (rarityFilter === k ? '.on' : ''), { type: 'button', onClick: () => { rarityFilter = k; paintChips(); paintGrid(); } }, l)));
  }

  /* ───── Rejilla ───── */
  function tileEl(a) {
    const c = owned(a.id);
    const inTirada = data.loadout.includes(a.id);
    // arte como <img> (+ numeral y nombre en línea) construido al acercarse a la pantalla: ver arcanaImg y lazy.js
    const art = h('div.ctile-art');
    tileOffs.push(whenVisible(art, () => art.append(arcanaImg(a.id, { foil: !!c?.foil }))));
    const el = h('div.ctile.r-' + a.rarity + (c ? '.owned' : '.locked') + (inTirada ? '.in-tirada' : ''),
      { tabindex: '0', role: 'button', 'aria-label': c ? `${a.name}, nivel ${c.level}` : `${a.name}, sin conseguir`, draggable: c && !isMob() ? 'true' : 'false', dataset: { arc: a.id } },
      art,
      c && h('div.ctile-lv', ROMAN_LV[c.level] || c.level),
      c && c.copies > 0 && h('div.ctile-copies', { title: c.copies + ' copias extra' }, '+' + c.copies),
      c?.foil && h('div.ctile-foil'),
      inTirada && h('div.ctile-badge', { title: 'En tu Tirada', html: icon('star', 14) }),
      c && h('button.ctile-add', { type: 'button', title: inTirada ? 'Quitar de la Tirada' : 'Añadir a la Tirada', 'aria-label': inTirada ? 'Quitar de la Tirada' : 'Añadir a la Tirada', html: icon(inTirada ? 'minus' : 'plus', 16),
        onClick: (e) => { e.stopPropagation(); toggleLoadout(a.id); } }),
      explainBadge(a.id),
      h('div.ctile-name', c ? a.name : h('span', a.roman, ' · ???')));
    el.addEventListener('click', () => openDetail(a.id));
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') openDetail(a.id); });
    if (c) {
      el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', a.id); e.dataTransfer.effectAllowed = 'copy'; el.classList.add('dragging'); document.body.classList.add('is-dragging'); });
      el.addEventListener('dragend', () => { el.classList.remove('dragging'); document.body.classList.remove('is-dragging'); });
    }
    return el;
  }

  let tileOffs = [];
  function paintGrid() {
    tileOffs.forEach((f) => f()); tileOffs = [];
    const list = ARCANA.filter((a) => (rarityFilter === 'all' || a.rarity === rarityFilter) && (!onlyOwned || owned(a.id)));
    gridEl.replaceChildren(...(list.length ? list.map(tileEl) : [h('p.dim.center', { style: 'grid-column:1/-1;padding:2rem' }, 'Ningún Arcano coincide con el filtro.')]));
  }

  /* ───── Tirada ───── */
  const saveLoadout = debounce(async () => {
    try { const r = await A.loadout(data.loadout); data.loadout = r.loadout || data.loadout; saveNote.textContent = 'Tirada guardada.'; setTimeout(() => { if (saveNote.textContent === 'Tirada guardada.') saveNote.textContent = ''; }, 2200); }
    catch (e) { toastError(e); saveNote.textContent = 'No se pudo guardar.'; await load(); }
  }, 450);

  function setLoadout(next) {
    data.loadout = next.slice(0, 3);
    saveNote.textContent = 'Guardando…';
    saveLoadout();
    paintSlots(); paintGrid();
    refreshDetail?.();
  }
  function toggleLoadout(id) {
    if (data.loadout.includes(id)) { setLoadout(data.loadout.filter((x) => x !== id)); return; }
    if (data.loadout.length >= 3) { toast('Tu Tirada está llena. Quita un Arcano antes.', 'warn'); return; }
    setLoadout([...data.loadout, id]);
    toast(`${arcanaOf(id).name} entra en tu Tirada (${data.loadout.length}/3).`, 'ok', 2200);
  }
  function dropOnSlot(i, id) {
    if (!owned(id)) return;
    const cur = data.loadout.filter((x) => x !== id);
    const old = data.loadout[i];
    const arr = [...data.loadout];
    if (arr.includes(id)) { const j = arr.indexOf(id); arr[j] = old ?? undefined; }
    arr[i] = id;
    setLoadout(arr.filter(Boolean));
  }

  function paintSlots() {
    slotsEl.replaceChildren(...[0, 1, 2].map((i) => {
      const id = data.loadout[i];
      const slot = h('div.slot' + (id ? '.full' : ''), { 'data-i': i });
      if (id) {
        const a = arcanaOf(id), c = owned(id);
        const lv = c?.level || 1;
        slot.append(
          h('div.slot-card.r-' + a.rarity, h('div.slot-art', arcanaImg(id, { foil: !!c?.foil }))),
          h('div.slot-info', h('b', a.name), h('small', `Nivel ${ROMAN_LV[lv]} · `, h('span.rest-n', 'descansa ' + restTxt(lv)))),
          h('button.icon-btn.slot-x', { type: 'button', 'aria-label': 'Quitar de la Tirada', html: icon('close', 18), onClick: () => setLoadout(data.loadout.filter((x) => x !== id)) }));
        slot.addEventListener('click', (e) => { if (!e.target.closest('.slot-x')) openDetail(id); });
      } else slot.append(h('div.slot-empty', h('span', { html: icon('plus', 24) }), h('small', `Hueco ${['I', 'II', 'III'][i]}`)));
      slot.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; slot.classList.add('over'); });
      slot.addEventListener('dragleave', () => slot.classList.remove('over'));
      slot.addEventListener('drop', (e) => { e.preventDefault(); slot.classList.remove('over'); const did = e.dataTransfer.getData('text/plain'); if (did) dropOnSlot(i, did); });
      return slot;
    }));
  }

  /* ───── Detalle ───── */
  let refreshDetail = null;
  function openDetail(id) {
    const a = arcanaOf(id);
    let game = 'bj', orient = 'upright';
    const wrap = h('div.detail');
    const m = openModal({ title: '', content: wrap, wide: true, className: 'detail-modal', onClose: () => { refreshDetail = null; disposeTilt?.(); } });
    let disposeTilt = null;

    function render() {
      disposeTilt?.();
      const c = owned(id);
      const lv = c?.level || 0;
      const inT = data.loadout.includes(id);
      const svg = arcanaSVG(id, { foil: !!c?.foil });
      const big = h('div.big-card.r-' + a.rarity + (c ? '' : '.locked') + (orient === 'reversed' ? '.rev' : ''), { style: { '--pmask': svgMask(svg) } },
        h('div.big-tilt', h('div.big-art', { html: svg }), c?.foil && h('div.big-foil'), h('div.big-glare')));
      const offT = tilt(big, { max: 16 }), offG = gyroTilt(() => [big]);
      disposeTilt = () => { offT(); offG(); };

      const orientSeg = h('div.seg.fill', [['upright', 'Derecho'], ['reversed', 'Invertido']].map(([k, l]) => h('button', { type: 'button', class: orient === k ? 'on' : '', onClick: () => { orient = k; big.classList.toggle('rev', k === 'reversed'); paintFx(); orientSeg.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', ['upright', 'reversed'][i] === k)); } }, l)));
      const gameSeg = h('div.seg.fill', [['bj', 'Blackjack'], ['holdem', "Hold'em"]].map(([k, l]) => h('button', { type: 'button', class: game === k ? 'on' : '', onClick: () => { game = k; paintFx(); gameSeg.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', ['bj', 'holdem'][i] === k)); } }, l)));
      const fx = h('div.fx-box');
      function paintFx() {
        fx.className = 'fx-box ' + orient;
        fx.replaceChildren(h('div.fx-head', h('span', { html: icon(orient === 'upright' ? 'arrowup' : 'swap', 18) }), orient === 'upright' ? 'Derecho: te beneficia' : 'Invertido: maldice a un rival o a la banca'), arcanaTextInto(h('p'), id, game, orient, lv || 1));
      }
      paintFx();

      const restRow = h('div.rests', { title: 'Manos que descansa el arcano tras usarlo' }, [1, 2, 3].map((n) => h('div.rest-lv' + (lv === n ? '.cur' : ''), h('small', 'Nivel ' + ROMAN_LV[n]), h('b', 'Descansa ' + restTxt(n)))));

      const actions = h('div.detail-actions');
      if (c && lv < 3) {
        const up = UPGRADE[lv + 1];
        const haveGl = data.items[up.item] || 0;
        const okC = c.copies >= up.copies, okG = haveGl >= up.qty;
        const upBtn = h('button.btn.gold', { type: 'button', disabled: !(okC && okG) }, h('span', { html: icon('arrowup', 18) }), `Mejorar a ${ROMAN_LV[lv + 1]}`);
        upBtn.addEventListener('click', busy(upBtn, async () => {
          try { const r = await A.upgrade(id); applyResult(r); toast(`${a.name} asciende al nivel ${ROMAN_LV[r.card?.level ?? lv + 1]}.`, 'ok'); }
          catch (e) { toastError(e); }
        }));
        const need = (ok, txt) => h('span.need' + (ok ? '.ok' : '.no'), h('span', { html: icon(ok ? 'check' : 'close', 14) }), txt);
        actions.append(h('div.req', h('small.dim', 'Mejora a ' + ROMAN_LV[lv + 1] + ':'),
          h('div.needs', need(okC, `${c.copies}/${up.copies} copias extra`), need(okG, `${fmt(haveGl)}/${up.qty} ${up.label}`))), upBtn);
      } else if (c) actions.append(h('p.dim.center', { style: 'margin:0' }, 'Este Arcano está en su nivel máximo. Las copias sobrantes se convierten en polvo.'));
      const cost = CRAFT_COST[a.rarity] ?? 0, polvo = data.items.polvo || 0;
      const craftBtn = h('button.btn' + (c ? '' : '.crimson'), { type: 'button', disabled: polvo < cost }, h('span', { html: icon('dust', 18) }), c ? `Crear una copia: ${cost} de polvo` : `Crear con polvo: ${cost}`);
      craftBtn.addEventListener('click', busy(craftBtn, async () => {
        try { const r = await A.craft(id); applyResult(r); toast(c ? `Nueva copia de ${a.name}.` : `${a.name} se materializa entre el polvo.`, 'ok'); }
        catch (e) { toastError(e); }
      }));
      actions.append(h('div.req', h('small.dim', 'Polvo: '), h('span', `${fmt(polvo)} disponible`), polvo < cost && h('small', { style: 'color:#ff8d95' }, ` · faltan ${cost - polvo}`)), craftBtn);
      if (c) actions.append(h('button.btn.sm' + (inT ? '.ghost' : ''), { type: 'button', onClick: () => toggleLoadout(id) }, h('span', { html: icon(inT ? 'minus' : 'plus', 16) }), inT ? 'Quitar de la Tirada' : 'Añadir a la Tirada'));

      // móvil: las 4 variantes (juego × orientación) en pestañas + carrusel; la carta se voltea con las invertidas
      const pager = variantPager(a, { level: lv || 1, start: (game === 'bj' ? 0 : 2) + (orient === 'upright' ? 0 : 1), onChange: (g, o) => { game = g; orient = o; big.classList.toggle('rev', o === 'reversed'); } });
      const qBtn = h('button.detail-q', { type: 'button', 'aria-label': 'Ficha del Arcano', title: 'Ficha del Arcano', onClick: () => showArcanaTip(big, id, { pinned: true }) }, '?');
      wrap.replaceChildren(
        h('div.detail-art', big, qBtn, h('p.hint.center', matchMedia('(pointer: coarse)').matches ? 'Arrastra sobre la carta para inclinarla' : 'Mueve el cursor sobre la carta')),
        h('div.detail-info',
          h('div.detail-head', h('span.caps.dim.small', `${a.roman} · Arcano Mayor`), h('h2', a.name),
            h('div.row', { style: 'gap:.5rem' }, h('span.chip.r-' + a.rarity, rarityLabel(a.rarity)),
              c ? h('span.chip', 'Nivel ' + ROMAN_LV[lv]) : h('span.chip.crimson', 'Sin conseguir'), c?.foil && h('span.chip', 'Foil'), c && c.copies > 0 && h('span.chip', `${c.copies} ${c.copies === 1 ? 'copia extra' : 'copias extra'}`))),
          a.flavor && h('p.flavor', `«${a.flavor}»`),
          restRow,
          h('div.grid-2.fx-desktop', orientSeg, gameSeg), h('div.fx-desktop', fx), pager.el,
          a.omen?.text && h('div.omen', h('small.caps', 'Como Presagio (opcional)'), h('p', h('b', 'Blackjack: '), a.omen.bj), h('p', h('b', "Hold'em: "), a.omen.holdem)),
          actions));
    }
    refreshDetail = render;
    render();
    return m;
  }

  function applyResult(r) {
    if (r.items) data.items = { ...data.items, ...r.items };
    if (r.card) data.cards.set(r.card.id, r.card);
    paintStats(); paintGrid(); paintSlots(); refreshDetail?.();
  }

  load();
  return () => { cleanups.forEach((c) => c && c()); deckCleanups.forEach((c) => c && c()); tileOffs.forEach((f) => f()); };
}
