// Toorband Casino — cartas de póker grabadas.
//   playingCardSVG({r,s}|null, {variant}) -> 250×350 ; null = carta oculta (dorso)
//   cardBackSVG({variant:'noir'|'crimson'|'parchment'})
import { fit } from './textfit.js';
import { makeKit, paperBg, FONT, uid, f1, rad } from './core.js';

const W = 250, H = 350;
const SUITS = { S: 'spade', H: 'heart', D: 'diamond', C: 'club' };
const RED = (s) => s === 'H' || s === 'D';
const SUIT_NAME = { S: 'picas', H: 'corazones', D: 'diamantes', C: 'tréboles' };
const RANK_NAME = { A: 'As', J: 'Jota', Q: 'Reina', K: 'Rey' };

const SHAPES = {
  heart: ['M0,40C-62,-4 -46,-42 -22,-42C-10,-42 0,-32 0,-21C0,-32 10,-42 22,-42C46,-42 62,-4 0,40Z'],
  diamond: ['M0,-50Q8,-22 36,0Q8,22 0,50Q-8,22 -36,0Q-8,-22 0,-50Z'],
  spade: ['M0,-46C-10,-26 -50,-10 -44,16C-40,34 -14,34 -6,19C-8,33 -10,41 -19,47L19,47C10,41 8,33 6,19C14,34 40,34 44,16C50,-10 10,-26 0,-46Z'],
  club: ['M0,-46A18,18 0 1 1 11,-14A18,18 0 1 1 30,17A18,18 0 0 1 8,13C8,32 10,40 18,47L-18,47C-10,40 -8,32 -8,13A18,18 0 0 1 -30,17A18,18 0 1 1 -11,-14A18,18 0 1 1 0,-46Z'],
};

// palo grabado: contorno doble, relleno y tramado, brillo
function suit(k, s, x, y, size, o = {}) {
  const T = k.T, red = RED(s), col = red ? T.crimson : T.fg, name = SUITS[s], sc = size / 100;
  const d = SHAPES[name][0];
  const rot = o.rot ? ` rotate(${o.rot})` : '';
  let g = k.p(d, col, col, 3 / sc * 0.9);
  g += k.p(d, k.pat('d3', red ? 'gold' : 'bone'), 'none', 0, 'opacity=".28"');
  // reflejo
  const hl = { heart: 'M-30,-22C-36,-34 -22,-38 -16,-32', diamond: 'M-18,-4L-4,-26', spade: 'M-30,2C-34,-8 -22,-18 -12,-24', club: 'M-8,-36C-14,-34 -18,-28 -14,-22' }[name];
  g += k.p(hl, 'none', red ? T.bone : T.mid, 2.2 / sc * 0.7, 'opacity=".85"');
  g += k.p(d, 'none', T.goldHi, 0.9 / sc * 0.8, 'opacity=".55" transform="scale(.82)"');
  return `<g transform="translate(${f1(x)} ${f1(y)})${rot} scale(${f1(sc * 1000) / 1000})">${g}</g>`;
}

const LAYOUT = (() => {
  const L = 76, C = 125, R = 174, t = 76, b = 274, m = 175;
  const four = [t, t + (b - t) * 0.31, b - (b - t) * 0.31, b];
  return {
    '2': [[C, t], [C, b]], '3': [[C, t], [C, m], [C, b]],
    '4': [[L, t], [R, t], [L, b], [R, b]], '5': [[L, t], [R, t], [C, m], [L, b], [R, b]],
    '6': [[L, t], [R, t], [L, m], [R, m], [L, b], [R, b]],
    '7': [[L, t], [R, t], [C, (t + m) / 2], [L, m], [R, m], [L, b], [R, b]],
    '8': [[L, t], [R, t], [C, (t + m) / 2], [L, m], [R, m], [C, (m + b) / 2], [L, b], [R, b]],
    '9': [...four.flatMap((y) => [[L, y], [R, y]]), [C, m]],
    '10': [...four.flatMap((y) => [[L, y], [R, y]]), [C, (t + four[1]) / 2], [C, (b + four[2]) / 2]],
  };
})();

// --- figuras de corte (J/Q/K): busto esquelético grabado, mitad superior en coordenadas locales 146×115 ---
function courtHalf(k, rank, s) {
  const T = k.T, red = RED(s), robe = red ? T.crimson : '#1b1511', trim = T.goldHi, ink = T.fg;
  let g = '';
  g += k.rays(73, 112, 20, 140, 18, { c: T.gold, w: 0.7, wavy: false, a0: 180, a1: 360, rot: 0, fillS: false });
  // túnica
  const body = 'M12,128L14,108C18,94 36,86 56,84L90,84C110,86 128,98 132,108L134,128Z';
  g += k.p(body, robe, ink, 1.8) + k.p(body, k.pat('d3', red ? 'gold' : 'bone'), 'none', 0, 'opacity=".35"');
  g += k.p('M60,84L73,118L86,84', 'none', trim, 1.6) + k.p('M14,108C18,94 36,86 56,84M132,108C128,98 110,86 90,84', 'none', trim, 1.4);
  g += k.c(26, 100, 8, robe, ink, 1.4) + k.c(120, 100, 8, robe, ink, 1.4) + k.c(26, 100, 8, k.pat('x3', 'gold'), 'none', 0, 'opacity=".5"') + k.c(120, 100, 8, k.pat('x3', 'gold'), 'none', 0, 'opacity=".5"');
  g += k.p('M40,128L110,92', 'none', trim, 5) + k.p('M40,128L110,92', 'none', ink, 0.8);
  for (let i = 0; i < 5; i++) g += k.c(73, 94 + i * 5.5, 1.3, trim, 'none');
  // gorguera
  g += k.p('M52,82l4,8l4,-7l4,8l4,-7l5,8l5,-8l4,7l4,-8l4,7l4,-8l4,8l-3,-14Z', T.bone, T.boneLine, 0.9);
  // cabeza
  g += k.skull(73, 58, 46, { jaw: true });
  if (rank === 'K') {
    g += k.p('M48,44L44,18L58,32L66,12L73,30L80,12L88,32L102,18L98,44Z', trim, ink, 1.4) + k.p('M48,44H98', 'none', ink, 1) + k.c(66, 12, 2.4, T.crimsonHi, ink, 0.6) + k.c(80, 12, 2.4, T.crimsonHi, ink, 0.6) + k.c(73, 38, 3, T.crimsonHi, ink, 0.6);
    g += k.sword(22, 128, 88, { rot: 0 }) + k.bone(28, 98, 22, 112, 3.2);
    g += k.bone(118, 98, 128, 112, 3.2) + k.c(130, 114, 3.6, T.fill2, ink, 1);
  } else if (rank === 'Q') {
    g += k.p('M52,44L48,24L60,34L73,16L86,34L98,24L94,44Z', trim, ink, 1.4) + k.c(73, 22, 2.6, T.crimsonHi, ink, 0.6);
    g += k.p('M50,44C34,52 30,84 28,100M96,44C112,52 116,84 118,100', 'none', ink, 5.4) + k.p('M50,44C34,52 30,84 28,100M96,44C112,52 116,84 118,100', 'none', red ? '#d9c9a0' : '#3a3026', 3);
    g += k.bone(120, 100, 130, 114, 3) + k.l(130, 116, 130, 128, 1.2, T.goldLo) + k.rose(130, 108, 7, { c: T.crimson, hi: T.crimsonHi }) + k.leaf(131, 120, 9, 150, { fill: T.fill });
  } else {
    g += k.p('M50,44C48,28 62,22 76,24C92,24 100,32 98,44Z', robe, ink, 1.4) + k.p('M50,44H98', 'none', trim, 1.6);
    g += k.p('M92,28C108,10 124,10 132,22C122,18 108,22 96,34Z', T.bone, ink, 1) + k.p('M98,28C108,18 118,16 126,18', 'none', ink, 0.6);
    g += k.l(118, 128, 124, 30, 2.6, ink) + k.l(118, 128, 124, 30, 1.2, T.fill2) + k.p('M124,26l-6,12h12Z', T.bone, ink, 1) + k.bone(122, 100, 120, 114, 3);
  }
  return g;
}

function cornerIndex(k, rank, s, red) {
  const T = k.T, col = red ? T.crimson : T.fg;
  const ft = fit(rank, 25, rank === '10' ? 28 : 34, { ls: rank === '10' ? -2 : 0, min: 0.78 });
  return k.text(24, 50, rank, ft.size, { c: col, w: 700, ls: ft.ls, tl: ft.tl, ex: 'dominant-baseline="auto"' }) + suit(k, s, 24, 74, 24);
}

function frame(k) {
  const T = k.T;
  let g = k.p('M12,12H238A8,8 0 0 1 246,20V330A8,8 0 0 1 238,338H12A8,8 0 0 1 4,330V20A8,8 0 0 1 12,12Z', 'none', 'none');
  g += `<rect x="6" y="6" width="238" height="338" rx="13" fill="none" stroke="${T.fg}" stroke-width="2"/>`;
  g += `<rect x="10.5" y="10.5" width="229" height="329" rx="9" fill="none" stroke="${T.gold}" stroke-width=".9"/>`;
  return g;
}

export function playingCardSVG(card, { variant = 'parchment' } = {}) {
  if (!card) return cardBackSVG({ variant: 'noir' });
  const rank = String(card.r), s = card.s;
  if (!SUITS[s]) throw new Error('Palo inválido: ' + s);
  const k = makeKit(variant), T = k.T, red = RED(s);
  const { bg } = paperBg(k, W, H, { seed: rank.charCodeAt(0) * 5 + s.charCodeAt(0), torn: false, m: 3 });
  const rr = k.clipId('M12,3H238A9,9 0 0 1 247,12V338A9,9 0 0 1 238,347H12A9,9 0 0 1 3,338V12A9,9 0 0 1 12,3Z');
  let g = `<g clip-path="url(#${rr})">${bg}</g>` + frame(k);
  // marco ornamental con hojas en la franja interior
  const vine = (x) => { const pts = []; for (let y = 56; y < 296; y += 12) pts.push([x + Math.sin(y / 9) * 2.4, y]); return k.vine(pts, { leaf: 5, every: 16, w: 0.6 }); };
  g += vine(15) + vine(235);
  // índice (esquinas)
  const idx = cornerIndex(k, rank, s, red);
  g += idx + `<g transform="rotate(180 125 175)">${idx}</g>`;
  const isFace = 'JQK'.includes(rank);
  if (isFace) {
    const px = 52, py = 56, pw = 146, ph = 238;
    const panel = k.r(px, py, pw, ph, T.fill, T.fg, 1.6) + k.r(px + 3, py + 3, pw - 6, ph - 6, 'none', T.gold, 0.7);
    g += panel;
    const half = (rot) => `<g transform="${rot ? 'rotate(180 125 175)' : ''}"><g clip-path="url(#${k.clipRect(px + 3, py + 3, pw - 6, ph / 2 - 3)})"><g transform="translate(${px} ${py + 4})">${courtHalf(k, rank, s)}</g></g></g>`;
    g += half(false) + half(true);
    g += k.l(px + 3, 175, px + pw - 3, 175, 1.2, T.fg);
    g += k.c(125, 175, 13, T.fill, T.fg, 1.4) + suit(k, s, 125, 175, 17);
    g += k.glow(125, 175, 30, 'goldHi', 0.3);
  } else if (rank === 'A') {
    g += k.glow(125, 175, 100, 'goldHi', 0.5) + k.rays(125, 175, 56, 104, 28, { c: T.gold, w: 0.9 });
    g += k.c(125, 175, 66, 'none', T.fg, 1) + k.c(125, 175, 70, 'none', T.gold, 0.6);
    g += suit(k, s, 125, 175, 108);
    if (s === 'S') g += k.eye(125, 176, 38, { lashes: false, lid: false, iris: T.goldHi, c: T.bone, pupil: T.boneLine });
    else g += k.star4(125, 176, 12, { fill: T.goldHi, stroke: T.fg, w: 0.7 });
    g += k.sparkle(46, 62, 3) + k.sparkle(204, 288, 3);
  } else {
    const pips = LAYOUT[rank];
    if (!pips) throw new Error('Rango inválido: ' + rank);
    const sz = rank === '10' || rank === '9' ? 46 : 52;
    for (const [x, y] of pips) g += suit(k, s, x, y, sz, { rot: y > 175 ? 180 : 0 });
    if (rank === '2' || rank === '3') g += k.star4(125, 175, 6, { fill: T.goldHi, stroke: 'none' });
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${RANK_NAME[rank] || rank} de ${SUIT_NAME[s]}">${k.defsString()}${g}</svg>`;
}

// ------- dorso -------
export function cardBackSVG({ variant = 'noir' } = {}) {
  const kitVar = variant === 'parchment' ? 'parchment' : 'noir';
  const k = makeKit(kitVar), T = k.T;
  const { bg } = paperBg(k, W, H, { seed: 77, torn: false, m: 3 });
  const rr = k.clipId('M12,3H238A9,9 0 0 1 247,12V338A9,9 0 0 1 238,347H12A9,9 0 0 1 3,338V12A9,9 0 0 1 12,3Z');
  let g = `<g clip-path="url(#${rr})">${bg}`;
  if (variant === 'crimson') g += `<rect width="${W}" height="${H}" fill="${k.lg([[0, '#6a1019'], [0.5, '#3d070d'], [1, '#6a1019']])}" opacity=".92"/>`;
  g += '</g>' + frame(k);
  const line = variant === 'parchment' ? T.fg : T.goldHi, soft = variant === 'parchment' ? T.mid : T.gold;
  // celosía de rombos
  const lat = uid('lat');
  k.defs.push(`<pattern id="${lat}" patternUnits="userSpaceOnUse" width="22" height="22" patternTransform="translate(3 3)"><path d="M11,0L22,11L11,22L0,11Z" fill="none" stroke="${soft}" stroke-width=".7" opacity=".7"/><path d="M11,5L17,11L11,17L5,11Z" fill="none" stroke="${soft}" stroke-width=".4" opacity=".6"/><circle cx="11" cy="11" r="1" fill="${line}" opacity=".8"/></pattern>`);
  g += `<rect x="22" y="22" width="206" height="306" fill="url(#${lat})" opacity=".85"/>`;
  g += k.r(22, 22, 206, 306, 'none', line, 1.4) + k.r(26, 26, 198, 298, 'none', soft, 0.6);
  // mitad superior (se refleja en la inferior)
  const half = () => {
    let h = '';
    h += k.p('M26,26H224V88C200,84 170,66 125,66C80,66 50,84 26,88Z', variant === 'parchment' ? T.fill : '#0a0809', 'none', 0, 'opacity=".9"') + k.p('M26,88C50,84 80,66 125,66C170,66 200,84 224,88', 'none', line, 1.2);
    h += k.crescent(70, 50, 15, { rot: -18, thick: 0.55, fill: T.goldHi, tone: null, stroke: variant === 'parchment' ? T.fg : '#000' }) + k.crescent(180, 50, 15, { rot: 18, dir: -1, thick: 0.55, fill: T.goldHi, tone: null, stroke: variant === 'parchment' ? T.fg : '#000' });
    h += k.star4(125, 48, 11, { fill: T.goldHi, stroke: variant === 'parchment' ? T.fg : '#000', w: 0.7 }) + k.sparkle(100, 40, 2) + k.sparkle(150, 40, 2);
    h += k.vine([[34, 78], [60, 74], [90, 62], [110, 58]], { leaf: 6, every: 10, w: 0.7, c: line }) + `<g transform="translate(250 0) scale(-1 1)">${k.vine([[34, 78], [60, 74], [90, 62], [110, 58]], { leaf: 6, every: 10, w: 0.7, c: line })}</g>`;
    return h;
  };
  g += half() + `<g transform="translate(0 ${H}) scale(1 -1)">${half()}</g>`;
  // centro: sol con ojo
  const cx = 125, cy = 175;
  g += k.glow(cx, cy, 90, 'goldHi', 0.5) + k.rays(cx, cy, 46, 86, 28, { c: T.gold, w: 1.1 });
  g += k.c(cx, cy, 44, variant === 'parchment' ? T.fill : '#0a0809', line, 2.4) + k.c(cx, cy, 39, 'none', soft, 0.8);
  g += k.rl(cx, cy, 10, 38, 7, { a: 0.7, b: 0.2, c: soft, op: 0.5 });
  g += k.eye(cx, cy, 64, { iris: T.goldHi, c: variant === 'parchment' ? T.fg : T.bone, lashes: true });
  for (let i = 0; i < 8; i++) { const a = rad(i * 45 + 22.5), r = 56; g += k.star4(cx + Math.cos(a) * r, cy + Math.sin(a) * r, i % 2 ? 3 : 4.4, { fill: T.goldHi, stroke: 'none' }); }
  // calaveras laterales
  for (const x of [40, 210]) g += k.c(x, cy, 14, variant === 'parchment' ? T.fill : '#0a0809', line, 1.4) + k.skull(x, cy + 2, 18, { jaw: true });
  g += `<g transform="translate(19 19)">${corner(k, line)}</g><g transform="translate(231 19) scale(-1 1)">${corner(k, line)}</g><g transform="translate(19 331) scale(1 -1)">${corner(k, line)}</g><g transform="translate(231 331) scale(-1 -1)">${corner(k, line)}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Dorso de carta">${k.defsString()}${g}</svg>`;
}
function corner(k, c) {
  return k.sm([[0, 20], [3, 8], [10, 3], [20, 0]], 1, c) + k.leaf(6, 10, 9, -50, { fill: 'none', tone: null }) + k.c(2, 2, 2.2, k.T.goldHi, 'none');
}
