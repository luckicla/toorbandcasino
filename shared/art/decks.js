// Toorband Casino — barajas (skins) de cartas de póker.
//   deckCardSVG(deckId, {r,s}|null, {exotic}) -> 250×350 (igual que playingCardSVG); null = dorso
//   deckBackSVG(deckId, {exotic})
//   deckPreviewSVG(deckId, {exotic}) -> abanico de 3 cartas (A♠, K♥, dorso) para la tienda
// `grabado` (la gratuita) delega en cards.js. El resto vive en ./decks/<id>.js (cada uno exporta un «spec»).
import { playingCardSVG, cardBackSVG } from './cards.js';
import { W, H, CARD_D, RED, SUIT_NAME, RANK_NAME, LAYOUT, makeCtx, defaultIndex, hash, circ, line, path, rect, grp, f1 } from './decks/kit.js';
import { DECK_SPECS } from './decks/registry.js';

const PANEL = { x: 52, y: 56, w: 146, h: 238 };
const HALF_FLIP = 'rotate(180 125 175)';

function validate(card) {
  const rank = String(card.r), s = card.s;
  if (!'SHDC'.includes(s) || s.length !== 1) throw new Error('Palo inválido: ' + s);
  if (!(rank === 'A' || rank === 'J' || rank === 'Q' || rank === 'K' || LAYOUT[rank])) throw new Error('Rango inválido: ' + rank);
  return { rank, s };
}

function faceBody(deck, c, rank, s) {
  let g = '';
  if ('JQK'.includes(rank)) {
    g += deck.panel ? deck.panel(c, s, PANEL) : defaultPanel(c, PANEL);
    const half = (flip) => `<g${flip ? ` transform="${HALF_FLIP}"` : ''}><g clip-path="url(#${c.clipRect(PANEL.x + 3, PANEL.y + 3, PANEL.w - 6, PANEL.h / 2 - 3)})"><g transform="translate(${PANEL.x} ${PANEL.y + 4})">${deck.court(c, rank, s)}</g></g></g>`;
    g += half(false) + half(true);
    g += deck.divider ? deck.divider(c, s, PANEL) : defaultDivider(c, deck, s, PANEL);
  } else if (rank === 'A') {
    g += deck.ace ? deck.ace(c, s) : grp(deck.suit(c, s, { big: true }), 'translate(125 175) scale(1.1)');
  } else {
    const sz = rank === '10' || rank === '9' ? 46 : 52;
    for (const [x, y] of LAYOUT[rank]) g += grp(deck.suit(c, s, {}), `translate(${x} ${y})${y > 175 ? ' rotate(180)' : ''} scale(${f1(sz / 100)})`);
  }
  return g;
}
function defaultPanel(c, P) {
  return rect(P.x, P.y, P.w, P.h, c.pal.panel || c.pal.bg, c.pal.line || c.pal.ink, 1.4) + rect(P.x + 3, P.y + 3, P.w - 6, P.h - 6, 'none', c.pal.line2 || c.pal.line || c.pal.ink, 0.6);
}
function defaultDivider(c, deck, s, P) {
  const col = c.pal.line || c.pal.ink;
  return line(P.x + 3, 175, P.x + P.w - 3, 175, col, 1.2) + circ(125, 175, 14, c.pal.panel || c.pal.bg, col, 1.4) + grp(deck.suit(c, s, { small: true }), 'translate(125 175) scale(.2)');
}

function build(deck, card, exotic) {
  const pal = deck.pal(!!exotic);
  const c = makeCtx(pal, exotic, card ? hash(card.r + card.s) : 77);
  let g, label;
  if (!card) {
    label = 'Dorso de carta';
    g = `<g clip-path="url(#${c.cardClip})">${deck.back(c)}</g>`;
    if (c.x && deck.fx) g += deck.fx(c, 'back');
  } else {
    const { rank, s } = validate(card);
    label = `${RANK_NAME[rank] || rank} de ${SUIT_NAME[s]}`;
    g = `<g clip-path="url(#${c.cardClip})">${deck.face(c, s, rank)}</g>`;
    g += faceBody(deck, c, rank, s);
    const idx = deck.index ? deck.index(c, rank, s) : defaultIndex(c, deck, rank, s, deck.idx || {});
    g += idx + `<g transform="${HALF_FLIP}">${idx}</g>`;
    if (deck.frame) g += deck.frame(c, s);
    if (c.x && deck.fx) g += deck.fx(c, 'face', s);
  }
  return { c, g, label };
}
const wrap = (c, g) => `${c.styleString()}<defs>${c.defs.join('')}</defs>${g}`;
const art = (id) => DECK_SPECS[id];

export function deckCardSVG(deckId, card, { exotic = false } = {}) {
  const deck = art(deckId);
  if (!deck) return card ? playingCardSVG(card) : cardBackSVG({ variant: 'noir' });
  const { c, g, label } = build(deck, card, exotic);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}${exotic ? ' (exótica)' : ''}">${wrap(c, g)}</svg>`;
}
export function deckBackSVG(deckId, { exotic = false } = {}) {
  return deckCardSVG(deckId, null, { exotic });
}
export function deckPreviewSVG(deckId, { exotic = false } = {}) {
  const deck = art(deckId);
  if (!deck) {
    const strip = (svg) => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    const parts = [[{ r: 'A', s: 'S' }, -18], [{ r: 'K', s: 'H' }, 0], [null, 18]].map(([cd, a]) => `<g transform="translate(150 262) rotate(${a}) translate(-77 -217) scale(.62)">${strip(cd ? playingCardSVG(cd) : cardBackSVG({ variant: 'noir' }))}</g>`);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 280" role="img" aria-label="Baraja grabado">${parts[0]}${parts[2]}${parts[1]}</svg>`;
  }
  const items = [[{ r: 'A', s: 'S' }, -19], [null, 19], [{ r: 'K', s: 'H' }, 0]];
  let defs = '', g = '';
  const shadow = `<ellipse cx="150" cy="268" rx="104" ry="9" fill="#000" opacity=".4"/>`;
  for (const [cd, a] of items) {
    const b = build(deck, cd, exotic);
    g += `<g transform="translate(150 266) rotate(${a}) translate(-77.5 -217) scale(.62)">${b.c.styleString()}<defs>${b.c.defs.join('')}</defs>${b.g}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 280" role="img" aria-label="Baraja ${deckId}${exotic ? ' exótica' : ''}">${shadow}${g}</svg>`;
}
export { DECK_SPECS };
