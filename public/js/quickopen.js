// Apertura de sobre LIGERA: sin rayos, mandala, canvas de partículas ni sacudidas.
// Un fondo opaco, las cartas aparecen de una en una (solo opacity/transform) y un resumen con los botones de siempre.
// Devuelve { again, collection } igual que la apertura antigua.

import { h, fmt } from './ui.js';
import { arcanaSVG, arcanaOf, rarityLabel, ITEM_INFO } from './assets.js';
import { icon } from './icons.js';
import { deckName } from './decks.js';
import { svgImgHtml } from '../shared/art/cache.js';
import { store } from './store.js';

if (typeof document !== 'undefined' && !document.querySelector('link[href*="quickopen.css"]')) {
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../css/quickopen.css', import.meta.url).href; document.head.append(l);
}

const RANK = { comun: 0, raro: 1, epico: 2, mitico: 3 };
const STING = { comun: 'comun', raro: 'rara', epico: 'epica', mitico: 'mitica' };
const mus = () => (typeof window !== 'undefined' && (window.music || window.toorbandMusic)) || null;
const sfx = (n) => { try { mus()?.sfx?.(n); } catch { /* sin sonido */ } };
const sting = (n) => { try { mus()?.stinger?.(n); } catch { /* sin sonido */ } };
const artCache = new Map();
const artOf = (id, foil, label) => {
  const k = id + (foil ? ':f' : '');
  if (!artCache.has(k)) artCache.set(k, svgImgHtml(arcanaSVG(id, { foil }), { label }));
  return artCache.get(k);
};

function normalize(items) {
  return (items || []).map((it) => {
    if (it.kind === 'deck') {
      const exotic = it.exotic !== false;
      return { ...it, exotic, name: deckName(it.id, exotic), rarity: 'mitico', label: exotic ? 'Baraja exótica' : 'Baraja' };
    }
    if (it.kind === 'arcana') { const a = arcanaOf(it.id); return { ...it, name: a.name, rarity: a.rarity || 'comun', label: rarityLabel(a.rarity || 'comun') }; }
    const info = ITEM_INFO[it.id] || { name: it.id, icon: 'sparkle', rarity: 'comun' };
    return { ...it, kind: 'item', name: info.name, icon: info.icon, rarity: info.rarity || 'comun', label: '×' + fmt(it.qty ?? 1) };
  });
}

function cardEl(it, i) {
  let face;
  if (it.kind === 'arcana') face = h('div.qo-art', { html: artOf(it.id, !!it.foil, it.name) });
  else if (it.kind === 'deck') face = h('div.qo-item', h('span.qo-ico', { html: icon('sparkle', 46) }), h('b', it.name), h('small', it.isNew === false ? `Repetida · +${fmt(it.dust ?? 500)} polvo` : 'Nueva'));
  else face = h('div.qo-item', h('span.qo-ico', { html: icon(it.icon, 46) }), h('b', it.name), h('small', it.label));
  const tags = [
    it.kind === 'arcana' && it.isNew && h('span.qo-tag.new', 'Nueva'),
    it.kind === 'arcana' && !it.isNew && it.dupe && Number(it.dust) > 0 && h('span.qo-tag', `+${fmt(it.dust)} polvo`),
    it.foil && h('span.qo-tag.foil', 'Foil'),
  ].filter(Boolean);
  return h('div.qo-card.r-' + it.rarity, { style: { '--d': (i * 110) + 'ms' } },
    h('div.qo-face', face, tags.length ? h('div.qo-tags', tags) : null),
    h('div.qo-lbl', h('b', it.name), h('i', { class: 'r-' + it.rarity }, it.label)));
}

export function quickOpening(pack, rawItems) {
  return new Promise((resolve) => {
    const items = normalize(rawItems);
    const result = { again: false, collection: false };
    let closed = false;
    const best = items.reduce((m, it) => Math.max(m, RANK[it.rarity] ?? 0), 0);
    const hasExo = items.some((it) => it.kind === 'deck');
    const dust = items.reduce((s, it) => s + (it.kind === 'arcana' && !it.isNew && it.dupe ? Number(it.dust) || 0 : 0)
      + (it.kind === 'item' && it.id === 'polvo' ? Number(it.qty) || 0 : 0) + (it.kind === 'deck' && it.isNew === false ? Number(it.dust ?? 500) : 0), 0);
    const poor = (store.user?.balance ?? 0) < (pack?.price ?? 0);

    const close = () => {
      if (closed) return; closed = true;
      document.removeEventListener('keydown', onKey);
      overlay.classList.add('out');
      setTimeout(() => { overlay.remove(); document.body.classList.remove('modal-open'); resolve({ ...result }); }, 200);
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };

    const btnAgain = h('button.btn.gold', { type: 'button', class: poor ? 'is-poor' : '', title: poor ? 'No tienes Óbolos suficientes' : '', onClick: () => { result.again = true; close(); } }, 'Abrir otro');
    const btnCol = h('button.btn', { type: 'button', onClick: () => { result.collection = true; close(); location.hash = '#/collection'; } }, 'Ver colección');
    const btnOk = h('button.btn', { type: 'button', onClick: close }, 'Cerrar');
    const overlay = h('div.qo', { role: 'dialog', 'aria-modal': 'true', 'aria-label': pack?.name || 'Sobre' },
      h('div.qo-head', h('small', 'Has abierto'), h('h2', pack?.name || 'Sobre')),
      h('div.qo-row', { class: items.length > 5 ? 'many' : '' }, items.map(cardEl)),
      h('div.qo-foot',
        h('div.qo-chips', [
          best >= 2 && h('span.chip.r-' + (best === 3 ? 'mitico' : 'epico'), best === 3 ? '¡Mítica!' : '¡Épica!'),
          hasExo && h('span.chip.r-mitico', '¡Baraja exótica!'),
          dust > 0 && h('span.chip.ok', `+${fmt(dust)} polvo`),
        ].filter(Boolean)),
        h('div.qo-btns', btnAgain, btnCol, btnOk)));
    document.body.append(overlay);
    document.body.classList.add('modal-open');
    document.addEventListener('keydown', onKey);
    sfx('rasgar');
    setTimeout(() => { if (!closed) sting(hasExo ? 'exotica' : STING[Object.keys(RANK)[best]]); }, 250);
    requestAnimationFrame(() => { overlay.classList.add('in'); btnAgain.focus?.({ preventScroll: true }); });
    overlay._close = close;
  });
}

export function forceCloseQuickOpening() { document.querySelectorAll('.qo').forEach((o) => o._close?.()); }
