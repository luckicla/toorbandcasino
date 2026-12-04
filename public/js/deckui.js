// Piezas visuales de las barajas, compartidas por tienda y colección:
// caja 2.5D (caras CSS 3D con el arte de shared/art/deckboxes.js), abanico 2.5D, silueta bloqueada de la exótica,
// visor grande y confirmación de compra.
import { h, fromHTML, tilt, fmt, openModal, toastError } from './ui.js';
import { whenVisible } from './lazy.js';
import { icon, coin } from './icons.js';
import { svgMask, arcanaOf } from './assets.js';
import { svgImageUrl } from '../shared/art/cache.js';
import { quality } from './quality.js';
import { boxRig } from './tiltrig.js';
import { DEFAULT_DECK, EXOTIC_ODDS, DECK_BOX_EXOTIC_ODDS, deckCard, deckBack, deckPreview, deckBox, exoticRange, pct } from './decks.js';

export const FAN = [
  { card: { r: 'A', s: 'S' }, a: -17, z: 0 },
  { card: null, a: 17, z: 12 },
  { card: { r: 'K', s: 'H' }, a: 0, z: 26 },
];
const SAMPLE = [null, { r: 'A', s: 'S' }, { r: '10', s: 'H' }, { r: 'J', s: 'C' }, { r: 'Q', s: 'D' }, { r: 'K', s: 'S' }];
const PACK_NAMES = { moon: 'La Luna', star: 'La Estrella', sun: 'El Sol', world: 'El Mundo' };
const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };

/**
 * Arte de una cara de la caja. Alta: SVG en línea (como siempre). Media/Baja: UNA imagen rasterizada una sola vez
 * (blob cacheada; el título usa la tipografía de reserva porque una imagen SVG no ve las fuentes web). En Baja además se quita
 * el CSS animado de la caja exótica (queda quieta). Las exóticas con animación siguen en línea en Media.
 */
function boxArtEl(svg) {
  const d = document.createElement('div');
  d.className = 'bx-art';
  if (!quality.is('high')) {
    let sv = svg;
    if (quality.is('low')) sv = sv.replace(/<style[\s\S]*?<\/style>/g, '');
    if (!/<style[\s>]/.test(sv)) {
      const src = svgImageUrl(sv, { allowText: true });
      if (src) {
        const img = document.createElement('img');
        img.src = src; img.alt = ''; img.decoding = 'async'; img.draggable = false;
        d.append(img);
        return d;
      }
    }
  }
  d.innerHTML = svg || '';
  return d;
}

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


const BOX_CARDS = [{ r: 'A', s: 'S' }, { r: 'K', s: 'H' }, { r: 'Q', s: 'D' }, { r: 'J', s: 'C' }, { r: '10', s: 'H' }, { r: '7', s: 'S' }, { r: '2', s: 'D' }];

/**
 * Caja de baraja 2.5D: seis caras CSS 3D (frente, trasera, dos lomos, fondo y tapa con bisagra) pintadas con deckBoxSVG.
 * Gira con el ratón/giroscopio (tilt), flota y tiene brillo especular (--mx/--my).
 *  opciones: exotic, silhouette (bloqueada), index (desfase de la flotación), still (sin flotar), tiltMax,
 *            cards (n cartas dentro de la caja, para la escena de apertura), full (trasera + interior), spin (arrastrar para girar del todo),
 *            lazy (rejillas largas: el arte de las caras se construye cuando la caja se acerca a la pantalla; mismo resultado final).
 *  devuelve: { el, dispose, parts } — parts: box, tilt, hinge, seal, cards[], setExotic(x), breakSeal(), dims().
 */
export function deckBox3D(id, { exotic = false, silhouette = false, index = 0, still = false, tiltMax = 16, cards = 0, full = false, spin = false, lazy = false } = {}) {
  let exo = !!exotic;
  const openable = cards > 0 || full;
  const root = h('div.bx3d' + (exo ? '.exo' : '') + (silhouette ? '.sil' : '') + (still ? '.still' : '') + (spin ? '.spin' : ''), { style: { '--fd': -index * 0.9 + 's' } });
  const art = (face, o = {}) => boxArtEl(deckBox(id, { exotic: exo, face, ...o }));
  const faces = [];
  const mk = (cls, face, o = {}, glare = false) => {
    const f = h('div.bx-face.' + cls, glare && h('div.bx-glare', h('i')), cls === 'bx-front' && !silhouette && h('i.bx-band'));
    f._art = [face, o];
    faces.push(f);
    return f;
  };
  const front = mk('bx-front', 'front', { noSeal: true }, true);
  const back = openable ? mk('bx-back', 'back', {}, true) : h('div.bx-face.bx-back.plain');
  const left = mk('bx-left', 'side'), right = mk('bx-right', 'side');
  const bottom = h('div.bx-face.bx-bottom');
  const lidOut = mk('bx-lid-out', 'top', {}, true);
  const lidIn = openable ? mk('bx-lid-in', 'inner') : h('div.bx-face.bx-lid-in');
  const lid = h('div.bx-lid', lidOut, lidIn);
  const hinge = h('div.bx-hinge', lid);
  const hole = openable ? mk('bx-hole', 'top', { open: true }) : null;
  const seal = silhouette ? null : h('div.bx-seal');
  // El arte de cada cara (SVG en línea, 20–30 KB) se inserta aquí: de inmediato, o al acercarse a la pantalla si `lazy`.
  let filled = false;
  const fill = () => {
    if (filled) return; filled = true;
    for (const f of faces) f.prepend(art(...f._art));
    seal?.prepend(art('seal'));
  };
  const cardEls = [];
  for (let i = 0; i < cards; i++) {
    const cd = BOX_CARDS[i % BOX_CARDS.length];
    const el = h('div.bx-card', { style: { '--k': i - (cards - 1) / 2 } }, h('div.bx-card-in', h('div.bx-cf.bx-cback', fromHTML(deckBack(id, exo), 'bx-ca')), h('div.bx-cf.bx-cfront', fromHTML(deckCard(id, cd, exo), 'bx-ca'), h('div.bx-csheen'))));
    el._card = cd;
    cardEls.push(el);
  }
  const box = h('div.bx3d-box', back, left, right, bottom, hole, ...cardEls, front, seal, hinge);
  const tl = h('div.bx3d-tilt', box);
  if (silhouette) tl.append(h('span.bx-lock', { html: icon('lock', 30) }));
  root.append(h('div.bx3d-float', h('div.bx3d-spin', tl)), h('div.bx3d-shadow'));
  const offTilt = still ? () => {} : tilt(root, { max: tiltMax, rig: boxRig(root) });
  const offLazy = lazy ? whenVisible(root, fill) : (fill(), () => {});

  // giro completo arrastrando (visor)
  let offSpin = () => {};
  if (spin) {
    const spinEl = root.querySelector('.bx3d-spin');
    let ang = 0, down = null, raf = 0;
    const set = (a) => { ang = a; spinEl.style.transform = `rotateY(${a}deg)`; };
    const onDown = (e) => { cancelAnimationFrame(raf); down = { x: e.clientX, a: ang }; root.classList.add('is-grab'); try { root.setPointerCapture(e.pointerId); } catch { /* sin captura */ } };
    const onMove = (e) => { if (down) set(down.a + (e.clientX - down.x) * 0.7); };
    const onUp = () => {
      if (!down) return; down = null; root.classList.remove('is-grab');
      const target = Math.round(ang / 360) * 360, from = ang, t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / 700), e = 1 - (1 - k) ** 3; set(from + (target - from) * e); if (k < 1) raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step);
    };
    root.addEventListener('pointerdown', onDown); root.addEventListener('pointermove', onMove); root.addEventListener('pointerup', onUp); root.addEventListener('pointercancel', onUp);
    offSpin = () => { cancelAnimationFrame(raf); root.removeEventListener('pointerdown', onDown); root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerup', onUp); root.removeEventListener('pointercancel', onUp); };
  }

  const parts = {
    box, tilt: tl, hinge, lid, seal, cards: cardEls, front,
    /** Medidas reales de la caja en px (para animar con WAAPI). */
    dims: () => { const w = box.offsetWidth; return { w, h: box.offsetHeight, d: w * 70 / 250 }; },
    /** Cambia el arte a la versión normal/exótica (la usa la transformación de la apertura). */
    setExotic(x) {
      exo = !!x; root.classList.toggle('exo', exo);
      if (!filled) { for (const c of cardEls) { const [b, fr] = c.querySelectorAll('.bx-ca'); b.innerHTML = deckBack(id, exo); fr.innerHTML = deckCard(id, c._card, exo); } return; }   // aún sin pintar (lazy): se pintará ya con la nueva versión
      for (const f of faces) { const [face, o] = f._art; f.querySelector('.bx-art')?.replaceWith(art(face, o)); }
      if (seal) { const old = seal.querySelector('.bx-art'); if (old) old.replaceWith(art('seal')); }
      for (const c of cardEls) { const [b, fr] = c.querySelectorAll('.bx-ca'); b.innerHTML = deckBack(id, exo); fr.innerHTML = deckCard(id, c._card, exo); }
    },
    /** Parte el sello en dos mitades; devuelve {l, r} para animarlas. */
    breakSeal() {
      if (!seal) return null;
      const mkHalf = (half) => h('div.bx-seal-half', art('seal', { half }));
      const l = mkHalf('l'), r = mkHalf('r');
      seal.replaceChildren(l, r);
      return { l, r };
    },
  };
  return { el: root, dispose() { offLazy(); offTilt(); offSpin(); }, parts };
}

/** Cómo se consigue la exótica: «2 % al abrir su caja · también en sobres (0,3 % – 3 %)». */
export const exoticLine = () => `${pct(DECK_BOX_EXOTIC_ODDS)} al abrir su caja · también en sobres (${exoticRange()})`;

function oddsList() {
  const name = (pid) => PACK_NAMES[pid] || arcanaOf(pid).name;
  return h('ul.exo-odds', Object.entries(EXOTIC_ODDS).map(([pid, v]) => h('li', h('span', name(pid)), h('b', pct(v)))));
}

/** Confirmación de compra con vista previa. Devuelve Promise<boolean>. */
export function confirmBuyDeck(d, balance) {
  return new Promise((resolve) => {
    const fan = deckBox3D(d.id, { still: false, tiltMax: 14 });
    const left = balance - d.price;
    openModal({
      title: 'Comprar baraja', className: 'deck-confirm',
      content: h('div.dc', h('div.dc-fan', fan.el),
        h('div.dc-text', h('h3', d.name), h('p.dim', d.desc),
          h('p.dc-exo', h('span', { html: icon('sparkle', 14) }), `Al abrir la caja: ${pct(DECK_BOX_EXOTIC_ODDS)} de que salga también la exótica.`),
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
  let stageMode = 'box';
  let disposers = [];
  const hasExotic = deck.id !== DEFAULT_DECK;
  const m = openModal({ title: '', content: wrap, wide: true, className: 'deck-view', onClose: () => { disposers.forEach((d) => d()); disposers = []; } });

  function render() {
    disposers.forEach((d) => d()); disposers = [];
    const st = getState();
    const showExo = view === 'exotic' && st.exoticOwned;
    const isEq = (exo) => st.equipped?.id === deck.id && !!st.equipped?.exotic === exo;
    const fan = stageMode === 'fan' ? deckFan(deck.id, { exotic: showExo, tiltMax: 14 }) : deckBox3D(deck.id, { exotic: showExo, tiltMax: 14, full: true, spin: true });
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

    const modeBtn = h('div.seg.dv-mode', [['box', 'Caja'], ['fan', 'Abanico']].map(([k, l]) => h('button', { type: 'button', class: stageMode === k ? 'on' : '', onClick: () => { stageMode = k; render(); } }, l)));

    // cartas sueltas
    const row = h('div.dv-cards', SAMPLE.map((c) => h('figure.dv-card',
      fromHTML(c ? deckCard(deck.id, c, showExo) : deckBack(deck.id, showExo), 'dv-art'),
      h('figcaption', c ? c.r + SUIT[c.s] : 'Dorso'))));

    // adelanto de la exótica
    let teaser = null;
    if (hasExotic) {
      if (st.exoticOwned && !showExo) {
        const f2 = deckBox3D(deck.id, { exotic: true, still: true });
        disposers.push(f2.dispose);
        teaser = h('section.dv-exo.owned', h('div.dv-exo-fan', f2.el),
          h('div.dv-exo-text', h('small.caps', 'Variante exótica · conseguida'), h('h4', deck.exoticName || deck.name),
            h('p.dim', 'La tienes. Cámbiala arriba con «Exótica» para verla en grande.')));
      } else if (!st.exoticOwned) {
        const f2 = deckBox3D(deck.id, { silhouette: true, still: true });
        disposers.push(f2.dispose);
        teaser = h('section.dv-exo', h('div.dv-exo-fan', f2.el),
          h('div.dv-exo-text', h('small.caps', 'Variante exótica · cómo conseguirla'), h('h4', deck.exoticName || '???'),
            h('p.exo-line', h('span', { html: icon('lock', 15) }), exoticLine()),
            h('small.faint', 'Por sobre, probabilidad de que traiga una baraja exótica al azar:'), oddsList()));
      }
    }

    wrap.replaceChildren(
      h('div.dv-top',
        h('div.dv-stage', fan.el, modeBtn, toggle, stageMode === 'box' && h('small.faint.dv-tip', 'Arrastra la caja para girarla')),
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
