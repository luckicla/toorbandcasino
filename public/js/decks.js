// Puente con las barajas (skins de cartas de póker): catálogo (shared/decks.js) y arte (shared/art/decks.js).
// Se cargan dinámicamente; si faltan, se usan las cartas clásicas para que nada se rompa.
import { store } from './store.js';
import { playingCardSVG, cardBackSVG } from './assets.js';

export let DECKS = [];
export let DEFAULT_DECK = 'grabado';
export let EXOTIC_ODDS = { moon: 0.003, star: 0.008, sun: 0.015, world: 0.03 };
let art = null;
let loading = null;

export function loadDecks() {
  if (!loading) {
    loading = (async () => {
      const [d, a] = await Promise.all([
        import('../shared/decks.js').catch((e) => { console.warn('[barajas] catálogo no disponible', e?.message); return null; }),
        import('../shared/art/decks.js').catch((e) => { console.warn('[barajas] arte no disponible', e?.message); return null; }),
      ]);
      if (d) { DECKS = d.DECKS || []; DEFAULT_DECK = d.DEFAULT_DECK || DEFAULT_DECK; EXOTIC_ODDS = d.EXOTIC_ODDS || EXOTIC_ODDS; }
      art = a;
    })();
  }
  return loading;
}

export const deckById = (id) => DECKS.find((d) => d.id === id) || null;
export const deckName = (id, exotic = false) => { const d = deckById(id); return d ? (exotic ? d.exoticName || d.name : d.name) : id; };
/** Normaliza lo que llegue del servidor ({id,exotic} | 'id' | undefined). */
export const normDeck = (d) => (typeof d === 'string' ? { id: d, exotic: false } : { id: d?.id || DEFAULT_DECK, exotic: !!d?.exotic });
export const equippedDeck = () => normDeck(store.user?.equippedDeck);

/** Probabilidades por sobre en texto: «0,3 % – 3 %». */
export function exoticRange() {
  const v = Object.values(EXOTIC_ODDS).filter((x) => x > 0);
  if (!v.length) return '';
  const p = (x) => (x * 100).toLocaleString('es-ES', { maximumFractionDigits: 2 }) + ' %';
  const lo = Math.min(...v), hi = Math.max(...v);
  return lo === hi ? p(lo) : `${p(lo)} – ${p(hi)}`;
}
export const pct = (x) => (x * 100).toLocaleString('es-ES', { maximumFractionDigits: 2 }) + ' %';

const guard = (fn, fb) => { try { const r = fn(); if (typeof r === 'string' && r.includes('<svg')) return r; } catch (e) { console.warn('[barajas]', e); } return fb(); };

/** SVG de una carta (card = {r,s}) o del dorso (card = null) con la baraja indicada. */
export function deckCard(id, card, exotic = false) {
  return guard(() => art.deckCardSVG(id, card, { exotic }), () => (card ? playingCardSVG(card) : cardBackSVG()));
}
export const deckBack = (id, exotic = false) => deckCard(id, null, exotic);
export function deckPreview(id, exotic = false) {
  return guard(() => art.deckPreviewSVG(id, { exotic }), () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 280"></svg>`);
}
export const hasDeckArt = () => !!art;

/** Pintores para la mesa: memoizados por (baraja, exótica, carta). Devuelve null si es la baraja de la casa o no hay arte. */
export function tablePainters(deck) {
  const d = normDeck(deck);
  if (!art || d.id === DEFAULT_DECK) return null;
  const cache = new Map();
  const memo = (k, fn) => { if (!cache.has(k)) cache.set(k, fn()); return cache.get(k); };
  return {
    card: (c) => memo(c ? c.r + c.s : '-', () => deckCard(d.id, c, d.exotic)),
    back: () => memo('back', () => deckBack(d.id, d.exotic)),
  };
}

/** Equipa una baraja (PUT api/deck) y actualiza el usuario en memoria: la mesa la usa en cuanto se abre. */
export async function equipDeck(id, exotic = false) {
  const { A } = await import('./api.js');
  const r = await A.setDeck(id, exotic);
  const eq = normDeck(r?.equippedDeck ?? { id, exotic });
  store.patchUser({ equippedDeck: eq });
  return eq;
}
