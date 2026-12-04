// Apertura de sobre LIGERA (sin rayos, mandala, canvas de partículas ni capas gigantes).
//  1) El sobre aparece. 2) Clic varias veces para cortarlo (la tira se va rasgando). 3) Cada clic al sobre abierto saca
//  UNA carta, que vuela a tu mano y se revela al caer. 4) Resumen con Abrir otro / Ver colección / Cerrar.
// Solo se animan transform y opacity. Devuelve { again, collection } como la apertura antigua.

import { h, fmt, reducedMotion } from './ui.js';
import { arcanaSVG, cardBackSVG, arcanaOf, rarityLabel, ITEM_INFO, packImg } from './assets.js';
import { icon } from './icons.js';
import { deckName } from './decks.js';
import { svgImgHtml } from '../shared/art/cache.js';
import { store } from './store.js';

if (typeof document !== 'undefined' && !document.querySelector('link[href*="quickopen.css"]')) {
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../css/quickopen.css', import.meta.url).href; document.head.append(l);
}

const CUTS = 3;                               // clics para cortar el sobre
const TEAR = 50 / 460;                        // altura de la tira de sellado en el arte del sobre
const RANK = { comun: 0, raro: 1, epico: 2, mitico: 3 };
const STING = ['comun', 'rara', 'epica', 'mitica'];
const mus = () => (typeof window !== 'undefined' && (window.music || window.toorbandMusic)) || null;
const sfx = (n) => { try { mus()?.sfx?.(n); } catch { /* sin sonido */ } };
const sting = (n) => { try { mus()?.stinger?.(n); } catch { /* sin sonido */ } };
const artCache = new Map();
const memo = (k, f) => { if (!artCache.has(k)) artCache.set(k, f()); return artCache.get(k); };
const artOf = (id, foil, label) => memo(id + (foil ? ':f' : ''), () => svgImgHtml(arcanaSVG(id, { foil }), { label }));
const backArt = () => memo('back', () => svgImgHtml(cardBackSVG(), {}));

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

function frontOf(it) {
  if (it.kind === 'arcana') return h('div.qo-art', { html: artOf(it.id, !!it.foil, it.name) });
  if (it.kind === 'deck') return h('div.qo-item', h('span.qo-ico', { html: icon('sparkle', 40) }), h('b', it.name), h('small', it.isNew === false ? `Repetida · +${fmt(it.dust ?? 500)} polvo` : '¡Nueva!'));
  return h('div.qo-item', h('span.qo-ico', { html: icon(it.icon, 40) }), h('b', it.name), h('small', it.label));
}

function cardEl(it) {
  const tags = [
    it.kind === 'arcana' && it.isNew && h('span.qo-tag.new', 'Nueva'),
    it.kind === 'arcana' && !it.isNew && it.dupe && Number(it.dust) > 0 && h('span.qo-tag', `+${fmt(it.dust)} polvo`),
    it.foil && h('span.qo-tag.foil', 'Foil'),
  ].filter(Boolean);
  const inner = h('div.qo-inner',
    h('div.qo-side.qo-back', h('div.qo-art', { html: backArt() })),
    h('div.qo-side.qo-front', frontOf(it), tags.length ? h('div.qo-tags', tags) : null));
  return h('div.qo-card.r-' + it.rarity, h('div.qo-fly', inner), h('div.qo-lbl', h('b', it.name), h('i', { class: 'r-' + it.rarity }, it.label)));
}

export function quickOpening(pack, rawItems) {
  return new Promise((resolve) => {
    // lo mejor al final, como en un sobre de verdad
    const items = normalize(rawItems).map((it, i) => ({ it, i })).sort((a, b) => (RANK[a.it.rarity] ?? 0) - (RANK[b.it.rarity] ?? 0) || a.i - b.i).map((x) => x.it);
    const result = { again: false, collection: false };
    const reduce = reducedMotion();
    let closed = false, cuts = 0, next = 0, busy = 0, opened = false, finished = false;
    const best = items.reduce((m, it) => Math.max(m, RANK[it.rarity] ?? 0), 0);
    const hasExo = items.some((it) => it.kind === 'deck');
    const dust = items.reduce((s, it) => s + (it.kind === 'arcana' && !it.isNew && it.dupe ? Number(it.dust) || 0 : 0)
      + (it.kind === 'item' && it.id === 'polvo' ? Number(it.qty) || 0 : 0) + (it.kind === 'deck' && it.isNew === false ? Number(it.dust ?? 500) : 0), 0);
    const poor = (store.user?.balance ?? 0) < (pack?.price ?? 0);
    const A = (el, kf, o) => el.animate(kf, { fill: 'both', easing: 'ease-out', ...o });

    /* ── sobre: dos copias del arte recortadas por la tira (recorte fijo; solo se mueve con transform) ── */
    const top = h('div.qo-ptop', packImg(pack.id).el), bot = h('div.qo-pbot', packImg(pack.id).el);
    const tear = h('div.qo-tear', h('i'));
    const packEl = h('div.qo-pack', { style: { '--tear': (TEAR * 100) + '%' } }, bot, top, tear);
    const packBtn = h('button.qo-packbtn', { type: 'button', 'aria-label': 'Cortar el sobre', onClick: () => onPack() }, packEl);
    const hint = h('p.qo-hint', 'Haz clic en el sobre para cortarlo');
    const cards = items.map(cardEl);
    const hand = h('div.qo-hand', { class: items.length > 5 ? 'many' : '' }, cards);

    const btnAgain = h('button.btn.gold', { type: 'button', class: poor ? 'is-poor' : '', title: poor ? 'No tienes Óbolos suficientes' : '', onClick: () => { result.again = true; close(); } }, 'Abrir otro');
    const btnCol = h('button.btn', { type: 'button', onClick: () => { result.collection = true; close(); location.hash = '#/collection'; } }, 'Ver colección');
    const btnOk = h('button.btn', { type: 'button', onClick: close }, 'Cerrar');
    const btnSkip = h('button.btn.ghost.sm.qo-skip', { type: 'button', onClick: () => revealAll() }, 'Sacar todas');
    const foot = h('div.qo-foot',
      h('div.qo-chips', [
        best >= 2 && h('span.chip.r-' + (best === 3 ? 'mitico' : 'epico'), best === 3 ? '¡Mítica!' : '¡Épica!'),
        hasExo && h('span.chip.r-mitico', '¡Baraja exótica!'),
        dust > 0 && h('span.chip.ok', `+${fmt(dust)} polvo`),
      ].filter(Boolean)),
      h('div.qo-btns', btnAgain, btnCol, btnOk));
    const overlay = h('div.qo', { role: 'dialog', 'aria-modal': 'true', 'aria-label': pack?.name || 'Sobre' },
      h('div.qo-head', h('h2', pack?.name || 'Sobre')),
      h('div.qo-stage', packBtn, hint),
      hand, h('div.qo-bottom', btnSkip, foot));

    function close() {
      if (closed) return; closed = true;
      document.removeEventListener('keydown', onKey);
      overlay.classList.add('out');
      setTimeout(() => { overlay.remove(); document.body.classList.remove('modal-open', 'pk-bg'); resolve({ ...result }); }, 200);
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); if (finished) close(); else revealAll(); }
    }

    function onPack() {
      if (closed || finished) return;
      if (!opened) cut(); else deal();
    }
    /* ── cortar: cada clic rasga un tercio de la tira; al tercero la solapa sale volando ── */
    function cut() {
      cuts++;
      tear.firstChild.style.transform = `scaleX(${cuts / CUTS})`;
      tear.classList.add('on');
      if (!reduce) A(packEl, [{ transform: 'rotate(0)' }, { transform: `rotate(${cuts % 2 ? -3 : 3}deg) scale(1.03)` }, { transform: 'rotate(0)' }], { duration: 220, fill: 'none' });
      if (cuts < CUTS) { sfx('click'); hint.textContent = cuts === 1 ? 'Sigue…' : '¡Una más!'; return; }
      opened = true;
      sfx('rasgar');
      A(top, [{ transform: 'none', opacity: 1 }, { transform: 'translate(40%, -60%) rotate(24deg)', opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.3,.6,.4,1)' });
      A(tear, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
      packBtn.setAttribute('aria-label', 'Sacar una carta');
      hint.textContent = 'Haz clic en el sobre para sacar una carta';
      btnSkip.classList.add('on');
    }

    /* ── sacar una carta: sale del sobre, vuela a su hueco de la mano y se revela al caer ── */
    function deal(fast = false) {
      if (closed || next >= items.length) return;
      const i = next++, it = items[i], c = cards[i], fly = c.firstChild, inner = fly.firstChild;
      busy++;
      const pr = packEl.getBoundingClientRect(), cr = c.getBoundingClientRect();
      const dx = pr.left + pr.width / 2 - (cr.left + cr.width / 2), dy = pr.top + pr.height * 0.45 - (cr.top + cr.height / 2);
      const s = Math.min(1.2, (pr.width * 0.72) / cr.width);
      c.classList.add('dealt');
      sfx('deal');
      A(fly, [
        { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0 },
        { transform: `translate(${dx}px, ${dy - pr.height * 0.42}px) scale(${s})`, opacity: 1, offset: 0.38 },
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      ], { duration: fast ? 380 : 760, easing: 'cubic-bezier(.35,.1,.25,1)' }).finished.then(() => {
        if (closed) return;
        c.classList.add('landed');
        sfx('flip');
        return A(inner, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], { duration: fast ? 260 : 420, easing: 'cubic-bezier(.3,1.3,.5,1)' }).finished.then(() => {
          if (closed) return;
          c.classList.add('shown');
          const r = RANK[it.rarity] ?? 0;
          if (!fast && (r >= 2 || it.kind === 'deck')) sting(it.kind === 'deck' ? 'exotica' : STING[r]);
          busy--;
          if (next >= items.length && busy === 0) finish(fast);
        });
      }).catch(() => {});
      if (next >= items.length) {
        hint.textContent = ''; packBtn.disabled = true; btnSkip.classList.remove('on');
        A(packEl, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(20px) scale(.9)' }], { duration: 500, delay: 250 });
      }
    }
    function revealAll() {
      if (closed || finished) return;
      while (!opened) cut();
      const left = items.length - next;
      for (let j = 0; j < left; j++) setTimeout(() => deal(true), j * 90);
    }
    function finish(fast) {
      if (finished) return; finished = true;
      foot.classList.add('on');
      if (fast && best >= 2) sting(hasExo ? 'exotica' : STING[best]);
      btnAgain.focus?.({ preventScroll: true });
    }

    document.body.append(overlay);
    document.body.classList.add('modal-open', 'pk-bg');
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(() => {
      overlay.classList.add('in');
      A(packEl, [{ transform: 'translateY(40px) scale(.85)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.2,.9,.3,1.2)', fill: 'backwards' });
    });
    overlay._close = close;
  });
}

/** Confirmación de compra de un sobre. Resuelve true si el jugador confirma. */
export function confirmBuyPack(p, balance, openModal) {
  return new Promise((resolve) => {
    const left = balance - (p.price ?? 0);
    openModal({
      title: 'Comprar sobre', className: 'pack-confirm',
      content: h('div.qo-confirm', h('div.qo-confirm-art', packImg(p.id).el),
        h('div', h('h3', p.name), p.desc && h('p.dim', p.desc), h('p', `${p.cards ?? ''} cartas`),
          h('p.dc-price', h('b', fmt(p.price) + ' Óbolos'), h('small.faint', ` · te quedarán ${fmt(left)}`)))),
      onClose: (r) => resolve(r === true),
      actions: [{ label: 'Cancelar', kind: 'ghost', value: false }, { label: `Abrir · ${fmt(p.price)}`, kind: 'gold', value: true }],
    });
  });
}

export function forceCloseQuickOpening() { document.querySelectorAll('.qo').forEach((o) => o._close?.()); }
