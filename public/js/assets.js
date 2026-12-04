// Puente con el arte (shared/art/*) y los datos (shared/arcana.js).
// Se cargan dinámicamente: si algo falta o falla, hay un sustituto sobrio para que la SPA nunca se rompa.
import { memoArt, svgImageUrl, splitSvgText, overlaySvg } from '../shared/art/cache.js';

const mods = {};
export let ARCANA = [];
export let BY_ID = {};
export let RARITY = {};

const FALLBACK = [
  ['fool', 'El Loco', 'comun'], ['magician', 'El Mago', 'comun'], ['high_priestess', 'La Sacerdotisa', 'raro'], ['empress', 'La Emperatriz', 'comun'],
  ['emperor', 'El Emperador', 'raro'], ['hierophant', 'El Hierofante', 'comun'], ['lovers', 'Los Enamorados', 'raro'], ['chariot', 'El Carro', 'comun'],
  ['strength', 'La Fuerza', 'raro'], ['hermit', 'El Ermitaño', 'comun'], ['wheel', 'La Rueda de la Fortuna', 'epico'], ['justice', 'La Justicia', 'raro'],
  ['hanged_man', 'El Colgado', 'comun'], ['death', 'La Muerte', 'epico'], ['temperance', 'La Templanza', 'comun'], ['devil', 'El Diablo', 'epico'],
  ['tower', 'La Torre', 'epico'], ['star', 'La Estrella', 'raro'], ['moon', 'La Luna', 'raro'], ['sun', 'El Sol', 'mitico'], ['judgement', 'El Juicio', 'epico'], ['world', 'El Mundo', 'mitico'],
];
const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];

function buildFallbackData() {
  ARCANA = FALLBACK.map(([id, name, rarity], num) => ({
    id, num, roman: ROMAN[num], name, rarity,
    upright: { bj: 'Efecto derecho en Blackjack.', holdem: "Efecto derecho en Hold'em." },
    reversed: { bj: 'Efecto invertido en Blackjack.', holdem: "Efecto invertido en Hold'em." },
    omen: { text: 'Efecto global como Presagio.' }, flavor: '',
  }));
  BY_ID = Object.fromEntries(ARCANA.map((a) => [a.id, a]));
  RARITY = { comun: { label: 'Común', color: '#9aa0a6' }, raro: { label: 'Rara', color: '#4a90d9' }, epico: { label: 'Épica', color: '#a45be0' }, mitico: { label: 'Mítica', color: '#e6b84a' } };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function loadArt() {
  const files = ['../shared/art/arcana.js', '../shared/art/logo.js', '../shared/art/cards.js', '../shared/art/packs.js'];
  const loaded = await Promise.all(files.map((f) => import(f).catch((e) => { console.warn('[arte] no disponible:', f, e?.message); return null; })));
  for (const m of loaded) if (m) Object.assign(mods, m);
  // El arte es determinista: misma entrada -> mismo dibujo. Se memoiza (con ids únicos por copia) en vez de regenerarlo
  // en cada render (2–7 ms por arcano, x4 en un portátil viejo). Ver shared/art/cache.js.
  for (const n of ['arcanaSVG', 'arcanaArt', 'logoSVG', 'logoMarkSVG', 'packSVG', 'playingCardSVG', 'cardBackSVG']) {
    if (typeof mods[n] === 'function') mods[n] = memoArt(mods[n]);
  }
  try {
    const d = await import('../shared/arcana.js');
    ARCANA = d.ARCANA || []; BY_ID = d.BY_ID || Object.fromEntries(ARCANA.map((a) => [a.id, a])); RARITY = d.RARITY || {};
    if (!ARCANA.length) throw new Error('vacío');
  } catch (e) {
    console.warn('[datos] shared/arcana.js no disponible, uso lista mínima', e?.message);
    buildFallbackData();
  }
  for (const [k, v] of Object.entries({ comun: ['Común', '#9aa0a6'], raro: ['Rara', '#4a90d9'], epico: ['Épica', '#a45be0'], mitico: ['Mítica', '#e6b84a'] })) {
    RARITY[k] = { label: v[0], color: v[1], ...(RARITY[k] || {}) };
  }
}

export const RARITY_ORDER = ['comun', 'raro', 'epico', 'mitico'];
export const rarityLabel = (r) => RARITY[r]?.label || r;
export const arcanaOf = (id) => BY_ID[id] || { id, name: id, roman: '?', rarity: 'comun', upright: {}, reversed: {}, omen: {}, flavor: '' };

function safe(name, fallback) {
  return (...args) => {
    try { const r = mods[name]?.(...args); if (typeof r === 'string' && r.includes('<svg')) return r; } catch (e) { console.warn('[arte]', name, e); }
    return fallback(...args);
  };
}

export const arcanaSVG = safe('arcanaSVG', (id) => {
  const a = arcanaOf(id);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 500" preserveAspectRatio="xMidYMid meet"><defs><linearGradient id="fbA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2016"/><stop offset="1" stop-color="#0d0a08"/></linearGradient></defs>
  <rect x="6" y="6" width="288" height="488" rx="14" fill="url(#fbA)" stroke="#b8913f" stroke-width="3"/><rect x="18" y="18" width="264" height="464" rx="8" fill="none" stroke="#7a5f2a" stroke-width="1.5"/>
  <text x="150" y="70" text-anchor="middle" font-family="Cinzel,Georgia,serif" font-size="30" fill="#d9c79a">${esc(a.roman)}</text>
  <circle cx="150" cy="245" r="78" fill="none" stroke="#b8913f" stroke-width="2"/><path d="M80 245q70-60 140 0q-70 60-140 0z" fill="none" stroke="#b8913f" stroke-width="2.5"/><circle cx="150" cy="245" r="20" fill="#8e1b24" stroke="#d9c79a" stroke-width="2"/>
  <text x="150" y="450" text-anchor="middle" font-family="Cinzel,Georgia,serif" font-size="22" fill="#d9c79a">${esc(a.name)}</text></svg>`;
});
export const arcanaArt = safe('arcanaArt', (id) => arcanaSVG(id));

/**
 * SVG con texto -> `div.arc-img` con un <img> (todo el dibujo SIN <text>) y encima un SVG minúsculo SOLO con los <text>
 * (shared/art/cache.js · splitSvgText). Mismo resultado visual (el texto se sigue pintando en línea con Cinzel, que un <img> no ve)
 * con 2–3 nodos en vez de cientos o miles, y el navegador rasteriza la imagen una vez. Devuelve null si no procede
 * (animaciones propias en <style>, texto dentro de grupos con clip/filtro, sin <svg>…): el llamador cae a SVG en línea.
 */
function splitImg(raw, label) {
  const sp = typeof raw === 'string' ? splitSvgText(raw) : null;
  if (!sp) return null;
  const src = svgImageUrl(sp.body, { allowText: true });
  if (!src) return null;
  const wrap = document.createElement('div');
  wrap.className = 'arc-img';
  const img = document.createElement('img');
  img.src = src; img.alt = ''; img.decoding = 'async'; img.draggable = false;
  wrap.append(img);
  if (sp.texts.length) wrap.insertAdjacentHTML('beforeend', overlaySvg(sp, `role="img" aria-label="${String(label || '').replace(/"/g, '&quot;')}"`));
  wrap._src = src;
  return wrap;
}
const inlineWrap = (svg) => { const w = document.createElement('div'); w.className = 'arc-img inline'; w.innerHTML = svg; return w; };

/** Arcano completo como imagen + texto en línea (ver splitImg). Los arcanos con foil (animado) y el fallback van en línea. Devuelve el elemento. */
export function arcanaImg(id, opts = {}) {
  const m = mods.arcanaSVG;
  let w = null;
  try { w = m?.raw ? splitImg(m.raw(id, opts), arcanaOf(id).name) : null; } catch { w = null; }
  return w || inlineWrap(arcanaSVG(id, opts));
}

/**
 * Sobre: el dibujo como imagen + el texto en línea (ver splitImg; el texto conserva su grupo con recorte), y la silueta para la
 * máscara que usan sus capas 3D, el brillo y el holo (5 usos por sobre) como `blob:` compartida con la imagen en vez de un
 * `data:` de 55–135 KB repetido en cada estilo. Devuelve { el, mask }.
 */
export function packImg(packId) {
  let w = null;
  try { w = mods.packSVG?.raw ? splitImg(mods.packSVG.raw(packId), arcanaOf(packId).name) : null; } catch { w = null; }
  if (w) return { el: w, mask: `url("${w._src}")` };
  const svg = packSVG(packId);
  let mask = '';
  try { const raw = mods.packSVG?.raw?.(packId); const u = raw && svgImageUrl(raw, { allowText: true }); if (u) mask = `url("${u}")`; } catch { /* data: */ }
  return { el: inlineWrap(svg), mask: mask || svgMask(svg) };
}

export const logoSVG = safe('logoSVG', () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 360"><g fill="none" stroke="#b8913f" stroke-width="3"><circle cx="300" cy="150" r="110"/><path d="M170 150q130-120 260 0q-130 120-260 0z"/><circle cx="300" cy="150" r="38" fill="#8e1b24"/></g>
  <text x="300" y="300" text-anchor="middle" font-family="Cinzel,Georgia,serif" font-size="54" font-weight="700" fill="#d9c79a" letter-spacing="8">TOORBAND</text><text x="300" y="340" text-anchor="middle" font-family="Cinzel,Georgia,serif" font-size="26" fill="#b8913f" letter-spacing="22">CASINO</text></svg>`);
export const logoMarkSVG = safe('logoMarkSVG', () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g fill="none" stroke="#b8913f" stroke-width="2.5"><circle cx="32" cy="32" r="26"/><path d="M8 32q24-26 48 0q-24 26-48 0z"/></g><circle cx="32" cy="32" r="8" fill="#8e1b24"/></svg>`);

const PACK_COL = { moon: ['#2b3a5c', '#8aa3d6'], star: ['#3a2c5a', '#b79be0'], sun: ['#6a3a10', '#f0c15a'], world: ['#5a1018', '#e6b84a'] };
export const packSVG = safe('packSVG', (packId) => {
  const [c1, c2] = PACK_COL[packId] || ['#3a2c1a', '#d9c79a'];
  const a = arcanaOf(packId);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 400"><defs><linearGradient id="fbP${packId}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="#0b0810"/></linearGradient></defs>
  <path d="M10 14l12-8 12 8 12-8 12 8 12-8 12 8 12-8 12 8 12-8 12 8 12-8 12 8 12-8 12 8 12-8 12 8 12-8 12 8 12-8 12 8 12-8 12 8v372l-12 8-12-8-12 8-12-8-12 8-12-8-12 8-12-8-12 8-12-8-12 8-12-8-12 8-12-8-12 8-12-8-12 8-12-8-12 8-12-8-12 8-12-8-12 8-12-8z" fill="url(#fbP${packId})" stroke="${c2}" stroke-width="3"/>
  <circle cx="125" cy="190" r="70" fill="none" stroke="${c2}" stroke-width="2"/><path d="M60 190q65-55 130 0q-65 55-130 0z" fill="none" stroke="${c2}" stroke-width="2.5"/><circle cx="125" cy="190" r="18" fill="#8e1b24" stroke="${c2}" stroke-width="2"/>
  <text x="125" y="320" text-anchor="middle" font-family="Cinzel,Georgia,serif" font-size="20" fill="${c2}">${esc(a.name)}</text></svg>`;
});

export const cardBackSVG = safe('cardBackSVG', () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 500"><rect x="4" y="4" width="292" height="492" rx="14" fill="#140c10" stroke="#b8913f" stroke-width="3"/><rect x="18" y="18" width="264" height="464" rx="8" fill="none" stroke="#7a5f2a"/><g fill="none" stroke="#b8913f" stroke-width="2"><circle cx="150" cy="250" r="70"/><path d="M80 250q70-60 140 0q-70 60-140 0z"/></g><circle cx="150" cy="250" r="18" fill="#8e1b24"/></svg>`);

export const playingCardSVG = safe('playingCardSVG', (card) => {
  if (!card) return cardBackSVG();
  const red = card.s === 'H' || card.s === 'D';
  const sym = { S: '♠', H: '♥', D: '♦', C: '♣' }[card.s] || '?';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280"><rect x="3" y="3" width="194" height="274" rx="14" fill="#e8dcb8" stroke="#1a1410" stroke-width="3"/><g font-family="Georgia,serif" fill="${red ? '#8e1b24' : '#14100c'}" text-anchor="middle"><text x="34" y="52" font-size="40" font-weight="700">${esc(card.r)}</text><text x="34" y="86" font-size="34">${sym}</text><text x="100" y="170" font-size="100">${sym}</text></g></svg>`;
});

/** Convierte una cadena SVG en un valor CSS `url(...)` utilizable como máscara (usa su canal alfa). */
export function svgMask(svg) {
  let s = String(svg || '');
  if (!/xmlns=/.test(s)) s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(s)}")`;
}

export const ITEM_INFO = {
  glifo_menor: { name: 'Glifo menor', icon: 'glyph', rarity: 'raro', desc: 'Sirve para mejorar un Arcano al nivel II.' },
  glifo_mayor: { name: 'Glifo mayor', icon: 'glyph', rarity: 'epico', desc: 'Sirve para mejorar un Arcano al nivel III.' },
  polvo: { name: 'Polvo arcano', icon: 'dust', rarity: 'comun', desc: 'Sirve para crear Arcanos.' },
};
