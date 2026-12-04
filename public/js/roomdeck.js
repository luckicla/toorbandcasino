// Baraja de la sala: selector visual (tus cajas), chip para listas y cabecera, y utilidades compartidas.
// El creador elige una baraja que POSEE (normal o exótica); todos en la mesa ven las cartas con ella.
//   deckPicker({ owned, value, onChange }) -> elemento con .value, .set({id,exotic}), .setOwned(list)
//   deckChip(deck, { size }) -> <span class="chip deck-chip">  (miniatura del dorso + nombre)
//   loadMyDecks() -> { owned:[{id,exotic}], equipped:{id,exotic} }
import { A } from './api.js';
import { loadDecks, DECKS, deckName, normDeck, DEFAULT_DECK, equippedDeck } from './decks.js';
import { svgImg, memoArt } from '../shared/art/cache.js';

let boxArt = null, backArt = null, artLoading = null, artReady = false;
/** ¿Ya están cargados el catálogo y el arte? (los chips esperan para no mostrar ids sueltos). */
export const roomDeckReady = () => artReady;
/** Carga (una vez) el arte de cajas y dorsos. Nunca lanza: sin arte, los chips salen solo con texto. */
export function loadRoomDeckArt() {
  if (!artLoading) {
    artLoading = (async () => {
      await loadDecks();
      const [b, d] = await Promise.all([
        import('../shared/art/deckboxes.js').catch(() => null),
        import('../shared/art/decks.js').catch(() => null),
      ]);
      boxArt = b?.deckBoxSVG ? memoArt(b.deckBoxSVG) : null;
      backArt = d?.deckBackSVG ? memoArt(d.deckBackSVG) : null;
      artReady = true;
    })();
  }
  return artLoading;
}

export const sameDeck = (a, b) => { const x = normDeck(a), y = normDeck(b); return x.id === y.id && x.exotic === y.exotic; };
export const roomDeckOf = (room) => normDeck(room?.deck);
export const deckLabel = (deck) => { const d = normDeck(deck); return deckName(d.id, d.exotic); };

/** <img> del SVG (blob cacheado, sin ids repetidos); si el SVG lleva texto o no hay Blob, cae a SVG en línea. */
function artEl(svgRaw, svgLive, className, alt, allowText = false) {
  try {
    const img = svgImg(svgRaw(), { className, alt: '', allowText });
    if (img) { img.setAttribute('aria-hidden', 'true'); return img; }
  } catch { /* cae al SVG en línea */ }
  const d = document.createElement('span');
  d.className = className; d.setAttribute('aria-hidden', 'true');
  try { d.innerHTML = svgLive(); } catch { /* sin arte */ }
  return d;
}
const boxFront = (id, exotic) => (boxArt ? artEl(() => boxArt.raw(id, { exotic, face: 'front', noSeal: true }), () => boxArt(id, { exotic, face: 'front', noSeal: true }), 'rdeck-box', '') : document.createElement('span'));
const backEl = (id, exotic) => (backArt ? artEl(() => backArt.raw(id, { exotic }), () => backArt(id, { exotic }), 'rdeck-back', '', true) : null); // miniatura de 12 px: como imagen aunque el texto use otra tipografía

const CSS = `
.rdeck-pick { display: flex; gap: .5rem; overflow-x: auto; padding: .15rem .1rem .55rem; margin: 0; scroll-snap-type: x proximity; -webkit-overflow-scrolling: touch; overscroll-behavior-x: contain; }
.rdeck-opt { flex: 0 0 auto; width: 84px; display: flex; flex-direction: column; align-items: center; gap: .3rem; padding: .45rem .3rem .5rem; scroll-snap-align: start; cursor: pointer;
  background: rgba(8, 6, 11, .7); border: 1px solid var(--gold-lo, #7a5f2a); color: var(--text-dim, #a8996f); font: inherit; min-height: 44px; position: relative; transition: border-color .2s, background-color .2s, color .2s; }
.rdeck-opt:hover { border-color: var(--gold, #b8913f); color: var(--text, #e6d9b8); }
.rdeck-opt:focus-visible { outline: 2px solid var(--gold-hi, #e8c56d); outline-offset: 2px; }
.rdeck-opt[aria-checked="true"] { border-color: var(--gold-hi, #e8c56d); background: rgba(184, 145, 63, .16); color: var(--parch-hi, #ecdcb0); box-shadow: 0 0 0 1px var(--gold-hi, #e8c56d) inset; }
.rdeck-box { display: block; width: 56px; height: 66px; object-fit: contain; pointer-events: none; }
.rdeck-box svg { width: 100%; height: 100%; display: block; }
.rdeck-opt b { font-family: var(--font-title, Georgia, serif); font-size: .56rem; letter-spacing: .08em; text-transform: uppercase; font-weight: 600; line-height: 1.15; text-align: center; max-width: 100%; overflow-wrap: anywhere; }
.rdeck-opt .rdeck-exo { position: absolute; top: 3px; right: 3px; font-size: .6rem; line-height: 1; color: var(--gold-hi, #e8c56d); text-shadow: 0 0 4px rgba(232, 197, 109, .8); }
.rdeck-hint { margin: .1rem 0 0; font-size: .86rem; color: var(--text-dim, #a8996f); text-align: center; min-height: 1.3em; }
.rdeck-load { font-size: .86rem; color: var(--text-dim, #a8996f); padding: .6rem 0; text-align: center; }
.chip.deck-chip { gap: .3rem; padding: .2rem .55rem; font-size: .6rem; }
.chip.deck-chip .rdeck-back { width: 12px; height: 17px; flex: none; object-fit: contain; display: inline-block; }
.chip.deck-chip .rdeck-back svg { width: 100%; height: 100%; display: block; }
.chip.deck-chip.exo { border-color: var(--gold-hi, #e8c56d); color: var(--gold-hi, #e8c56d); }
.tbl-title .tag.deck-tag { display: inline-flex; align-items: center; gap: .35em; }
.tbl-title .tag.deck-tag .rdeck-back { width: 10px; height: 14px; flex: none; object-fit: contain; display: inline-block; }
`;
let cssDone = false;
export function ensureRoomDeckCss() {
  if (cssDone || typeof document === 'undefined') return;
  cssDone = true;
  const st = document.createElement('style');
  st.dataset.roomdeck = '1';
  st.textContent = CSS;
  document.head.append(st);
}

/** Tus barajas (normal + exóticas) y la equipada. Sin sesión o con error: solo la de la casa. */
export async function loadMyDecks() {
  await loadDecks();
  let owned = [{ id: DEFAULT_DECK, exotic: false }];
  let eq = equippedDeck();
  try {
    const c = await A.collection();
    if (Array.isArray(c?.decks) && c.decks.length) owned = c.decks.map(normDeck);
    if (c?.equippedDeck) eq = normDeck(c.equippedDeck);
  } catch { /* se queda con lo que hay */ }
  if (!owned.some((d) => sameDeck(d, { id: DEFAULT_DECK }))) owned.unshift({ id: DEFAULT_DECK, exotic: false });
  return { owned, equipped: eq };
}

/** Orden: la equipada primero; después el orden del catálogo, cada exótica junto a su normal. */
function sorted(owned, equipped) {
  const idx = (d) => { const i = DECKS.findIndex((x) => x.id === d.id); return (i < 0 ? 999 : i) * 2 + (d.exotic ? 1 : 0); };
  const rank = (d) => (sameDeck(d, equipped) ? -1 : idx(d));
  return owned.slice().sort((a, b) => rank(a) - rank(b));
}

/**
 * Selector visual: una caja por baraja que posees (las exóticas con su estrella). `onChange({id, exotic})` al elegir.
 * Empieza con `value` (o la equipada) y se rellena con `setOwned(lista)` cuando llegan tus barajas.
 */
export function deckPicker({ owned = null, value = null, onChange } = {}) {
  ensureRoomDeckCss();
  let list = owned ? owned.map(normDeck) : null;
  let cur = normDeck(value || equippedDeck());
  const wrap = document.createElement('div');
  wrap.className = 'rdeck-picker';
  const box = document.createElement('div');
  box.className = 'rdeck-pick';
  box.setAttribute('role', 'radiogroup');
  box.setAttribute('aria-label', 'Diseño de las cartas');
  const hint = document.createElement('p');
  hint.className = 'rdeck-hint';
  hint.setAttribute('aria-live', 'polite');
  wrap.append(box, hint);
  let btns = [];

  function paintHint() {
    hint.textContent = `${deckLabel(cur)}${cur.exotic ? ' (exótica)' : ''}. Todos verán los naipes con este diseño.`;
  }
  function set(d, user = false) {
    cur = normDeck(d);
    btns.forEach((b) => { const on = b.dataset.deck === cur.id && (b.dataset.exotic === '1') === cur.exotic; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
    paintHint();
    if (user) onChange?.({ ...cur });
  }
  function build() {
    box.replaceChildren();
    btns = [];
    if (!list) { const l = document.createElement('div'); l.className = 'rdeck-load'; l.textContent = 'Buscando tus barajas…'; box.append(l); paintHint(); return; }
    if (!list.some((d) => sameDeck(d, cur))) cur = list.find((d) => sameDeck(d, equippedDeck())) || list[0];
    for (const d of sorted(list, cur)) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'rdeck-opt' + (d.exotic ? ' exo' : '');
      b.dataset.deck = d.id; b.dataset.exotic = d.exotic ? '1' : '0';
      b.setAttribute('role', 'radio');
      const label = deckLabel(d);
      b.title = `${label}${d.exotic ? ' (exótica)' : ''}`;
      b.append(boxFront(d.id, d.exotic));
      const t = document.createElement('b'); t.textContent = label; b.append(t);
      if (d.exotic) { const s = document.createElement('span'); s.className = 'rdeck-exo'; s.textContent = '✦'; s.setAttribute('aria-hidden', 'true'); b.append(s); }
      b.addEventListener('click', () => set(d, true));
      b.addEventListener('keydown', (e) => {
        const k = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!k) return;
        e.preventDefault();
        const i = btns.indexOf(b), n = btns[(i + k + btns.length) % btns.length];
        n.click(); n.focus();
      });
      btns.push(b); box.append(b);
    }
    set(cur, false);
    btns.find((b) => b.getAttribute('aria-checked') === 'true')?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }
  build();
  loadRoomDeckArt().then(() => { if (wrap.isConnected !== false) build(); }).catch(() => {});
  Object.defineProperty(wrap, 'value', { get: () => ({ ...cur }) });
  wrap.set = (d) => { cur = normDeck(d); if (list) build(); else paintHint(); };
  wrap.setOwned = (l) => { list = (l || []).map(normDeck); build(); };
  return wrap;
}

/** Chip con la miniatura del dorso y el nombre de la baraja (lista de salas). */
export function deckChip(deck) {
  ensureRoomDeckCss();
  const d = normDeck(deck);
  const c = document.createElement('span');
  c.className = 'chip deck-chip' + (d.exotic ? ' exo' : '');
  c.dataset.deck = d.id;
  const label = deckLabel(d);
  c.title = `Diseño de las cartas: ${label}${d.exotic ? ' (exótica)' : ''}. Todos juegan con él.`;
  const art = backEl(d.id, d.exotic);
  if (art) c.append(art);
  c.append(document.createTextNode(label + (d.exotic ? ' ✦' : '')));
  return c;
}

/** Rellena el hueco de cabecera de la mesa. `tag` es un <span class="tag deck-tag">. */
export function paintDeckTag(tag, deck) {
  if (!tag) return;
  ensureRoomDeckCss();
  const d = normDeck(deck);
  const label = deckLabel(d);
  tag.replaceChildren();
  const art = backEl(d.id, d.exotic);
  if (art) tag.append(art);
  tag.append(document.createTextNode(label + (d.exotic ? ' ✦' : '')));
  tag.title = `Diseño de las cartas: ${label}${d.exotic ? ' (exótica)' : ''}`;
  tag.hidden = false;
}

