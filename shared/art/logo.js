// Toorband Casino — logo. Emblema: sol de rayos, dos cartas, luna creciente, ojo que todo lo ve y calavera.
//   logoSVG({size, variant:'dark'|'light'}) -> emblema + wordmark (viewBox 0 0 520 340)
//   logoMarkSVG({simple, variant})          -> solo el emblema (viewBox 0 0 200 200); simple:true = favicon
import { makeKit, FONT, uid, f1 } from './core.js';

const PAL = {
  dark: { kit: 'noir', gold: '#d9aa45', goldHi: '#f4d37a', goldLo: '#8a6420', bone: '#efe5c9', ink: '#0d0a08', crimson: '#b2262f', glass: '#120d0a' },
  light: { kit: 'parchment', gold: '#a87a1e', goldHi: '#d2a23a', goldLo: '#6b4a10', bone: '#f3ead2', ink: '#17120d', crimson: '#85161f', glass: '#efe2bd' },
};

function emblem(k, P, simple) {
  let s = '';
  const cx = 100, cy = simple ? 100 : 94;
  const T = k.T;
  s += k.glow(cx, cy, 100, 'goldHi', 0.35);
  // rayos
  s += k.rays(cx, cy, simple ? 54 : 52, simple ? 98 : 92, simple ? 24 : 32, { c: P.gold, w: 1.4, rot: -90 });
  if (!simple) {
    // dos cartas en abanico
    const card = (rot, face) => `<g transform="rotate(${rot} 100 178)">${k.p('M70,60h60a6,6 0 0 1 6,6v108a6,6 0 0 1 -6,6h-60a6,6 0 0 1 -6,-6v-108a6,6 0 0 1 6,-6Z', P.glass, P.gold, 2.4)}${k.p('M76,66h48a3,3 0 0 1 3,3v94a3,3 0 0 1 -3,3h-48a3,3 0 0 1 -3,-3v-94a3,3 0 0 1 3,-3Z', 'none', P.bone, 0.7, 'opacity=".7"')}${face}</g>`;
    const spadeMini = (x, y, c) => k.p(`M${x},${y - 8}C${x - 2},${y - 3} ${x - 10},${y - 1} ${x - 8},${y + 4}C${x - 6},${y + 8} ${x - 2},${y + 7} ${x - 1},${y + 4}C${x - 1},${y + 8} ${x - 2},${y + 10} ${x - 4},${y + 11}L${x + 4},${y + 11}C${x + 2},${y + 10} ${x + 1},${y + 8} ${x + 1},${y + 4}C${x + 2},${y + 7} ${x + 6},${y + 8} ${x + 8},${y + 4}C${x + 10},${y - 1} ${x + 2},${y - 3} ${x},${y - 8}Z`, c, 'none');
    s += card(-36, spadeMini(73, 76, P.bone) + k.star4(124, 156, 7, { fill: P.gold, stroke: 'none' }));
    s += card(36, k.p('M127,80q-5,-8 -9,0q-4,8 9,14q13,-6 9,-14q-4,-8 -9,0Z', P.crimson, 'none') + k.star4(76, 156, 7, { fill: P.gold, stroke: 'none' }));
  }
  // medallón
  const R = simple ? 46 : 46;
  s += k.c(cx, cy, R + 6, P.ink, P.gold, 3.4) + k.c(cx, cy, R + 1, 'none', P.bone, 0.9, 'opacity=".8"');
  s += k.c(cx, cy, R - 3, P.glass, P.goldLo, 1);
  if (!simple) s += k.rl(cx, cy, 12, R - 4, 9, { a: 0.7, b: 0.2, c: P.gold, op: 0.35 });
  // luna creciente que abraza el ojo
  s += k.crescent(cx - 6, cy, simple ? 36 : 34, { rot: 0, thick: 0.46, fill: P.gold, stroke: P.ink, w: 1.6, tone: simple ? null : 'd3' });
  s += k.eye(cx + 5, cy + 1, simple ? 54 : 50, { iris: P.goldHi, rays: 0, lashes: !simple, lid: !simple, c: P.ink, pupil: P.ink });
  s += k.star4(cx + 30, cy - 30, simple ? 9 : 8, { fill: P.goldHi, stroke: P.ink, w: 0.8 });
  if (!simple) {
    // calavera-gema en la parte inferior
    s += k.c(cx, 160, 20, P.ink, P.gold, 2.4) + k.skull(cx, 162, 28, { jaw: true });
    s += k.starN(cx, 142, 4.4, 1.8, 4, -90, { fill: P.goldHi, w: 0.5 });
    s += k.sparkle(30, 56, 3, P.goldHi) + k.sparkle(172, 44, 3, P.goldHi);
  }
  return s;
}

export function logoMarkSVG({ simple = false, variant = 'dark' } = {}) {
  const P = PAL[variant] || PAL.dark, k = makeKit(P.kit);
  const body = emblem(k, P, simple);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" role="img" aria-label="Toorband Casino">${k.defsString()}${body}</svg>`;
}

export function logoSVG({ size = 480, variant = 'dark' } = {}) {
  const P = PAL[variant] || PAL.dark, k = makeKit(P.kit);
  const gid = uid('lg'), W = 520, H = 340;
  k.defs.push(`<linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.goldHi}"/><stop offset=".55" stop-color="${P.gold}"/><stop offset="1" stop-color="${P.goldLo}"/></linearGradient>`);
  let s = `<g transform="translate(160 0)">${emblem(k, P, false)}</g>`;
  const fam = FONT;
  s += `<text x="260" y="262" text-anchor="middle" font-family="${fam}" font-weight="700" fill="url(#${gid})" stroke="${P.ink}" stroke-width=".6" paint-order="stroke" letter-spacing="3" textLength="468" lengthAdjust="spacingAndGlyphs"><tspan font-size="64">T</tspan><tspan font-size="50">OORBAND</tspan></text>`;
  // adorno + CASINO
  const y = 306;
  s += k.l(52, y - 8, 186, y - 8, 1.2, P.gold) + k.l(52, y - 12, 160, y - 12, 0.6, P.gold) + k.l(334, y - 8, 468, y - 8, 1.2, P.gold) + k.l(360, y - 12, 468, y - 12, 0.6, P.gold);
  s += k.star4(40, y - 8, 7, { fill: P.goldHi, stroke: 'none' }) + k.star4(480, y - 8, 7, { fill: P.goldHi, stroke: 'none' });
  s += `<text x="260" y="${y}" text-anchor="middle" font-family="${fam}" font-weight="600" fill="${P.bone}" stroke="${P.ink}" stroke-width=".5" paint-order="stroke" letter-spacing="9" textLength="130" lengthAdjust="spacingAndGlyphs"><tspan font-size="34">C</tspan><tspan font-size="26">ASINO</tspan></text>`;
  s += k.c(194, y - 8, 2.6, P.crimson, P.gold, 0.6) + k.c(326, y - 8, 2.6, P.crimson, P.gold, 0.6);
  const w = size, h = f1((size * H) / W);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${w}" height="${h}" role="img" aria-label="Toorband Casino">${k.defsString()}${s}</svg>`;
}
