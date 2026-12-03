// Toorband Casino — los 22 arcanos como grabados SVG generados por código.
//   arcanaSVG(id, {variant:'parchment'|'noir', foil:false}) -> carta completa (viewBox 0 0 300 500)
//   arcanaArt(id, {variant, bg, foil})                       -> solo la ilustración (viewBox 0 0 240 360)
import { makeKit, paperBg, medallion, cartouche, cornerOrnament, foilLayer, ROMAN, FONT, f1, uid, rng } from './core.js';
import * as S1 from './scenes1.js';
import * as S2 from './scenes2.js';

export const ARCANA_IDS = ['fool', 'magician', 'high_priestess', 'empress', 'emperor', 'hierophant', 'lovers', 'chariot', 'strength', 'hermit', 'wheel', 'justice', 'hanged_man', 'death', 'temperance', 'devil', 'tower', 'star', 'moon', 'sun', 'judgement', 'world'];
export const ARCANA_NAMES = {
  fool: 'El Loco', magician: 'El Mago', high_priestess: 'La Sacerdotisa', empress: 'La Emperatriz', emperor: 'El Emperador', hierophant: 'El Hierofante',
  lovers: 'Los Enamorados', chariot: 'El Carro', strength: 'La Fuerza', hermit: 'El Ermitaño', wheel: 'La Rueda de la Fortuna', justice: 'La Justicia',
  hanged_man: 'El Colgado', death: 'La Muerte', temperance: 'La Templanza', devil: 'El Diablo', tower: 'La Torre', star: 'La Estrella', moon: 'La Luna',
  sun: 'El Sol', judgement: 'El Juicio', world: 'El Mundo',
};
const SCENES = {
  fool: S1.fool, magician: S1.magician, high_priestess: S1.high_priestess, empress: S1.empress, emperor: S1.emperor, hierophant: S1.hierophant,
  lovers: S1.lovers, chariot: S1.chariot, strength: S1.strength, hermit: S1.hermit, wheel: S1.wheel, justice: S2.justice, hanged_man: S2.hanged_man,
  death: S2.death, temperance: S2.temperance, devil: S2.devil, tower: S2.tower, star: S2.star, moon: S2.moon, sun: S2.sun, judgement: S2.judgement, world: S2.world,
};
const SEED = (id) => ARCANA_IDS.indexOf(id) * 7 + 3;

export const ART_W = 240, ART_H = 360;

// Ilustración sola (240×360). Se puede reutilizar en sobres, fichas, etc.
export function arcanaArtBody(k, id) {
  const scene = SCENES[id];
  if (!scene) throw new Error(`Arcano desconocido: ${id}`);
  return `<g filter="url(#${k.rough(1.5, 0.045, SEED(id))})">${scene(k)}</g>`;
}

export function arcanaArt(id, { variant = 'parchment', bg = true, foil = false } = {}) {
  const k = makeKit(variant), T = k.T;
  const body = arcanaArtBody(k, id);
  const vg = uid('vg');
  k.defs.push(`<radialGradient id="${vg}" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="${T.paper3}" stop-opacity="0"/><stop offset="1" stop-color="${variant === 'noir' ? '#000' : '#3a2810'}" stop-opacity=".55"/></radialGradient>`);
  const base = bg ? `<rect width="${ART_W}" height="${ART_H}" fill="${T.paper}"/>` : '';
  const fo = foil ? foilLayer(ART_W, ART_H, `M0,0H${ART_W}V${ART_H}H0Z`) : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ART_W} ${ART_H}" role="img" aria-label="${ARCANA_NAMES[id]}">${k.defsString()}${base}${body}${bg ? `<rect width="${ART_W}" height="${ART_H}" fill="url(#${vg})"/>` : ''}${fo}</svg>`;
}

// Carta completa 300×500: pergamino rasgado / negro, marco con hojas, medallón con numeral y cartela.
export function arcanaSVG(id, { variant = 'parchment', foil = false } = {}) {
  const idx = ARCANA_IDS.indexOf(id);
  if (idx < 0) throw new Error(`Arcano desconocido: ${id}`);
  const k = makeKit(variant), T = k.T, W = 300, H = 500;
  const { bg, shape } = paperBg(k, W, H, { seed: SEED(id) + 11, amp: 3.2 });
  const ax = 30, ay = 64;
  const art = arcanaArtBody(k, id);
  const vg = uid('vg'), clipId = k.clipRect(ax, ay, ART_W, ART_H);
  k.defs.push(`<radialGradient id="${vg}" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="${T.paper3}" stop-opacity="0"/><stop offset="1" stop-color="${variant === 'noir' ? '#000' : '#3a2810'}" stop-opacity=".6"/></radialGradient>`);
  let s = bg;
  // fondo del recuadro
  s += `<rect x="${ax}" y="${ay}" width="${ART_W}" height="${ART_H}" fill="${T.paper}"/>`;
  s += `<g clip-path="url(#${clipId})"><g transform="translate(${ax} ${ay})">${art}</g><rect x="${ax}" y="${ay}" width="${ART_W}" height="${ART_H}" fill="url(#${vg})"/></g>`;
  // marco
  s += k.r(ax - 1, ay - 1, ART_W + 2, ART_H + 2, 'none', T.fg, 2) + k.r(ax + 3, ay + 3, ART_W - 6, ART_H - 6, 'none', T.gold, 0.7, 'opacity=".9"');
  s += k.r(13, 13, W - 26, H - 26, 'none', T.fg, 1.8) + k.r(17, 17, W - 34, H - 34, 'none', T.gold, 0.8);
  // viñas laterales
  const strip = (x, flip) => { const pts = []; for (let y = 76; y <= 416; y += 12) pts.push([x + Math.sin(y / 11) * 3.4, y]); return k.vine(pts, { leaf: 7, every: 17, w: 0.8, flip }); };
  s += strip(22, 1) + strip(278, -1);
  const top = (x0, x1) => { const pts = []; for (let x = x0; x <= x1; x += 10) pts.push([x, 41 + Math.sin(x / 9) * 3]); return k.vine(pts, { leaf: 7, every: 15, w: 0.8 }); };
  s += top(40, 118) + `<g transform="translate(${W} 0) scale(-1 1)">${top(40, 118)}</g>`;
  s += `<g transform="translate(19 19)">${cornerOrnament(k, 22)}</g><g transform="translate(${W - 19} 19) scale(-1 1)">${cornerOrnament(k, 22)}</g><g transform="translate(19 ${H - 19}) scale(1 -1)">${cornerOrnament(k, 22)}</g><g transform="translate(${W - 19} ${H - 19}) scale(-1 -1)">${cornerOrnament(k, 22)}</g>`;
  // medallón y cartela
  s += medallion(k, 150, 40, 19, ROMAN[idx]);
  s += k.sparkle(124, 40, 2.4) + k.sparkle(176, 40, 2.4);
  s += cartouche(k, 150, 456, 244, 34, ARCANA_NAMES[id].toUpperCase());
  s += k.p('M64,444Q150,436 236,444', 'none', 'none');
  if (foil) s += foilLayer(W, H, shape);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${ARCANA_NAMES[id]}">${k.defsString()}${s}</svg>`;
}
