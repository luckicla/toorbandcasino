// Piezas visuales de las barajas, compartidas por tienda y colección:
// abanico 2.5D con tilt, silueta bloqueada de la versión exótica, visor grande y confirmación de compra.
import { h, fromHTML, tilt, fmt, openModal, toastError } from './ui.js';
import { icon, coin } from './icons.js';
import { svgMask, arcanaOf } from './assets.js';
import { DEFAULT_DECK, EXOTIC_ODDS, deckCard, deckBack, deckPreview, exoticRange, pct } from './decks.js';

export const FAN = [
  { card: { r: 'A', s: 'S' }, a: -17, z: 0 },
  { card: null, a: 17, z: 12 },
  { card: { r: 'K', s: 'H' }, a: 0, z: 26 },
];
const SAMPLE = [null, { r: 'A', s: 'S' }, { r: '10', s: 'H' }, { r: 'J', s: 'C' }, { r: 'Q', s: 'D' }, { r: 'K', s: 'S' }];
const PACK_NAMES = { moon: 'La Luna', star: 'La Estrella', sun: 'El Sol', world: 'El Mundo' };
const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };

/** Abanico de tres cartas en capas (parallax al inclinar). `silhouette`: sombra bloqueada con destello, sin revelar el arte. */
export function deckFan(id, { exotic = false, silhouette = false, index = 0, still = false, tiltMax = 16 } = {}) {
  const root = h('div.deck3d' + (exotic ? '.exo' : '') + (silhouette ? '.sil' : '') + (still ? '.still' : ''), { style: { '--fd': -index * 0.9 + 's' } });
  const tl = h('div.deck3d-tilt');
  if (silhouette) {
    const svg = deckPreview(id, false);
    tl.append(h('div.deck3d-silwrap', { style: { '--sil-mask': svgMask(svg) } }, fromHTML(svg, 'deck3d-silart'), h('div.deck3d-sheen')),
      h('span.deck3d-lock', { html: icon('lock', 30) }));
  } else {
    for (const f of FAN) {
      tl.append(h('div.dk3-card', { style: { '--a': f.a + 'deg', '--z': f.z + 'px' } },
        fromHTML(deckCard(id, f.card, exotic), 'dk3-art'), h('div.dk3-glare')));
    }
  }
  root.append(h('div.deck3d-float', tl), h('div.deck3d-shadow'));
  const off = still ? () => {} : tilt(root, { max: tiltMax });
  return { el: root, dispose: off };
}

/** Texto «Solo en sobres · probabilidad 0,3 % – 3 %». */
export const exoticLine = () => `Solo en sobres · probabilidad ${exoticRange()}`;

function oddsList() {
  const name = (pid) => PACK_NAMES[pid] || arcanaOf(pid).name;
  return h('ul.exo-odds', Object.entries(EXOTIC_ODDS).map(([pid, v]) => h('li', h('span', name(pid)), h('b', pct(v)))));
}

/** Confirmación de compra con vista previa. Devuelve Promise<boolean>. */
export function confirmBuyDeck(d, balance) {
  return new Promise((resolve) => {
    const fan = deckFan(d.id, { still: true });
    const left = balance - d.price;
    openModal({
      title: 'Comprar baraja', className: 'deck-confirm',
      content: h('div.dc', h('div.dc-fan', fan.el),
        h('div.dc-text', h('h3', d.name), h('p.dim', d.desc),
          h('p.dc-price', h('span.coin-ico', { html: coin(22) }), h('b', fmt(d.price)), h('small.faint', ` · te quedarán ${fmt(left)}`)))),
      onClose: (r) => { fan.dispose(); resolve(r === true); },
      actions: [{ label: 'Cancelar', kind: 'ghost', value: false }, { label: `Comprar · ${fmt(d.price)}`, kind: 'gold', value: true }],
    });
  });
}

/**
 * Visor grande de una baraja.
 *  getState() → { owned, exoticOwned, equipped:{id,exotic}, balance }
 *  onBuy(deck) / onEquip(deck, exotic): async, devuelven cuando ya se aplicó el cambio (el visor se repinta solo).
 *  shopHref: enlace si no se puede comprar aquí.
 */
export function openDeckViewer({ deck, getState, onBuy, onEquip, packs = [], shopHref = null, startExotic = false }) {
  const wrap = h('div.dv');
  let view = startExotic ? 'exotic' : 'normal';
  let disposers = [];
  const hasExotic = deck.id !== DEFAULT_DECK;
  const m = openModal({ title: '', content: wrap, wide: true, className: 'deck-view', onClose: () => { disposers.forEach((d) => d()); disposers = []; } });

  function render() {
    disposers.forEach((d) => d()); disposers = [];
    const st = getState();
    const showExo = view === 'exotic' && st.exoticOwned;
    const isEq = (exo) => st.equipped?.id === deck.id && !!st.equipped?.exotic === exo;
    const fan = deckFan(deck.id, { exotic: showExo, tiltMax: 14 });
    disposers.push(fan.dispose);

    const own = showExo ? st.exoticOwned : st.owned;
    const chips = h('div.row', { style: 'gap:.5rem;justify-content:flex-start' },
      h('span.chip', deck.theme),
      own ? h('span.chip.ok', showExo ? 'Conseguida' : 'Comprada') : h('span.chip.crimson', 'Sin comprar'),
      isEq(showExo) && h('span.chip.crimson.eq', { html: icon('check', 12) + ' Equipada' }),
      showExo && h('span.chip.r-mitico', 'Exótica'));

    const actions = h('div.dv-actions');
    const act = (label, kind, fn, ico) => {
      const b = h('button.btn.' + kind, { type: 'button' }, ico && h('span', { html: icon(ico, 16) }), label);
      b.addEventListener('click', async () => { b.disabled = true; b.classList.add('is-busy'); try { await fn(); } catch (e) { toastError(e); } finally { render(); } });
      return b;
    };
    if (!own) {
      if (onBuy) {
        const poor = st.balance < deck.price;
        const b = act(`${poor ? 'Faltan ' + fmt(deck.price - st.balance) : 'Comprar · ' + fmt(deck.price)}`, poor ? 'ghost' : 'gold', () => onBuy(deck));
        if (poor) { b.disabled = true; }
        actions.append(b);
      } else if (shopHref) actions.append(h('a.btn.gold', { href: shopHref, onClick: () => m.close(null) }, 'Ver en la tienda'));
    } else if (isEq(showExo)) actions.append(h('button.btn.ghost', { type: 'button', disabled: true }, 'Equipada en tu mesa'));
    else if (onEquip) actions.append(act(showExo ? 'Equipar la exótica' : 'Equipar', 'gold', () => onEquip(deck, showExo), 'check'));

    const toggle = hasExotic && st.exoticOwned && h('div.seg', { style: 'justify-self:start' },
      [['normal', 'Normal'], ['exotic', 'Exótica']].map(([k, l]) => h('button', { type: 'button', class: view === k ? 'on' : '', onClick: () => { view = k; render(); } }, l)));

    // cartas sueltas
    const row = h('div.dv-cards', SAMPLE.map((c) => h('figure.dv-card',
      fromHTML(c ? deckCard(deck.id, c, showExo) : deckBack(deck.id, showExo), 'dv-art'),
      h('figcaption', c ? c.r + SUIT[c.s] : 'Dorso'))));

    // adelanto de la exótica
    let teaser = null;
    if (hasExotic) {
      if (st.exoticOwned && !showExo) {
        const f2 = deckFan(deck.id, { exotic: true, still: true });
        teaser = h('section.dv-exo.owned', h('div.dv-exo-fan', f2.el),
          h('div.dv-exo-text', h('small.caps', 'Variante exótica · conseguida'), h('h4', deck.exoticName || deck.name),
            h('p.dim', 'La tienes. Cámbiala arriba con «Exótica» para verla en grande.')));
      } else if (!st.exoticOwned) {
        const f2 = deckFan(deck.id, { silhouette: true, still: true });
        teaser = h('section.dv-exo', h('div.dv-exo-fan', f2.el),
          h('div.dv-exo-text', h('small.caps', 'Variante exótica'), h('h4', deck.exoticName || '???'),
            h('p.exo-line', h('span', { html: icon('lock', 15) }), exoticLine()),
            h('small.faint', 'Probabilidad de que un sobre traiga una baraja exótica al azar:'), oddsList()));
      }
    }

    wrap.replaceChildren(
      h('div.dv-top',
        h('div.dv-stage', fan.el, toggle),
        h('div.dv-info',
          h('span.caps.dim.small', hasExotic ? 'Baraja' : 'Baraja de la casa'),
          h('h2', showExo ? (deck.exoticName || deck.name) : deck.name), chips,
          h('p.dv-desc', deck.desc || ''),
          deck.price > 0 && !own && h('p.dv-price', h('span.coin-ico', { html: coin(22) }), h('b', fmt(deck.price))),
          actions)),
      h('h3.dv-h', 'Cartas'), row, ...(teaser ? [teaser] : []));
  }
  render();
  return { close: m.close, refresh: render };
}
