// Toorband Casino · mesa · grabado del tapete y figura de «El Cartomante» (SVG por código).
import { SVGNS, h, reduced } from './kit.js';

const f = (n) => +n.toFixed(2);

/** Gran ojo dentro de un sol, con lunas y runas: grabado dorado tenue para el centro del tapete. */
export function engravingSVG() {
  const C = 200;
  let s = '';
  // anillos exteriores con marcas
  s += `<circle cx="${C}" cy="${C}" r="192"/><circle cx="${C}" cy="${C}" r="186" stroke-width=".6"/>`;
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2, r1 = 186, r2 = i % 5 === 0 ? 176 : 181;
    s += `<path d="M${f(C + r1 * Math.cos(a))} ${f(C + r1 * Math.sin(a))}L${f(C + r2 * Math.cos(a))} ${f(C + r2 * Math.sin(a))}" stroke-width=".6"/>`;
  }
  // anillo de estrellas y lunas
  s += `<circle cx="${C}" cy="${C}" r="150" stroke-width=".8"/><circle cx="${C}" cy="${C}" r="143" stroke-width=".5"/>`;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const x = C + 165 * Math.cos(a), y = C + 165 * Math.sin(a);
    if (i % 3 === 0) { // luna creciente
      s += `<path transform="translate(${f(x)} ${f(y)}) rotate(${f((a * 180) / Math.PI + 90)})" d="M0 -9a9 9 0 1 0 0 18a7 7 0 1 1 0 -18z" fill="currentColor" fill-opacity=".5"/>`;
    } else { // estrella de cuatro puntas
      s += `<path transform="translate(${f(x)} ${f(y)}) rotate(${f((a * 180) / Math.PI)})" d="M0 -7Q1.5 -1.5 7 0Q1.5 1.5 0 7Q-1.5 1.5 -7 0Q-1.5 -1.5 0 -7z" fill="currentColor" fill-opacity=".6"/>`;
    }
  }
  // rayos del sol: alternos rectos y ondulados
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const long = i % 2 === 0;
    const r1 = 78, r2 = long ? 138 : 116;
    const w = long ? 0.07 : 0.05;
    const p = (r, da) => `${f(C + r * Math.cos(a + da))} ${f(C + r * Math.sin(a + da))}`;
    if (long) s += `<path d="M${p(r1, -w)}L${p(r2, 0)}L${p(r1, w)}" fill="currentColor" fill-opacity=".14"/>`;
    else {
      const mid = (r1 + r2) / 2;
      s += `<path d="M${p(r1, 0)}Q${p(mid, 0.05)} ${p(mid + 8, 0)}T${p(r2, 0)}" stroke-width=".9"/>`;
    }
    void ca; void sa;
  }
  // hatching (tramado) del disco solar
  s += `<circle cx="${C}" cy="${C}" r="76"/><circle cx="${C}" cy="${C}" r="70" stroke-width=".5"/>`;
  for (let i = -8; i <= 8; i++) s += `<path d="M${C - 70} ${C + i * 8.4}H${C + 70}" stroke-width=".3" opacity=".5" clip-path="url(#tbc-disc)"/>`;
  // el ojo
  s += `<path d="M122 200Q200 138 278 200Q200 262 122 200Z" fill="#000" fill-opacity=".35" stroke-width="1.6"/>`;
  s += `<path d="M132 200Q200 150 268 200" stroke-width=".6" opacity=".7"/><path d="M132 200Q200 250 268 200" stroke-width=".6" opacity=".7"/>`;
  s += `<circle cx="${C}" cy="${C}" r="27" stroke-width="1.4"/><circle cx="${C}" cy="${C}" r="20" stroke-width=".6"/><circle cx="${C}" cy="${C}" r="10" fill="currentColor" fill-opacity=".75"/>`;
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; s += `<path d="M${f(C + 11 * Math.cos(a))} ${f(C + 11 * Math.sin(a))}L${f(C + 26 * Math.cos(a))} ${f(C + 26 * Math.sin(a))}" stroke-width=".5"/>`; }
  s += `<circle cx="${C - 4}" cy="${C - 4}" r="3" fill="#fff" fill-opacity=".7" stroke="none"/>`;
  // pestañas y lágrima
  for (let i = -5; i <= 5; i++) { const x = C + i * 14, y = 168 + Math.abs(i) * 3.4; s += `<path d="M${x} ${y}l${i * 1.2} -9" stroke-width=".8"/>`; }
  s += `<path d="M200 262Q192 276 200 286Q208 276 200 262Z" fill="currentColor" fill-opacity=".4"/>`;
  return `<svg class="engrave" viewBox="0 0 400 400" xmlns="${SVGNS}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs><clipPath id="tbc-disc"><circle cx="${C}" cy="${C}" r="70"/></clipPath></defs><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${s}</g></svg>`;
}

/* ===================================================================== EL CARTOMANTE */
// Figura en grabado místico: oro sobre tinta, tramado en la capa, rostro en sombra con ojos y tercer ojo brillantes,
// manos huesudas con anillos, velas y una carta flotante. Los grupos con clase dl-* los anima Dealer (transform/opacity).

const GOLD = '#c9a24b', GOLD_HI = '#f0d283', GOLD_DIM = '#6d5420', BONE = '#d9c7a0';
const cub = (p0, p1, p2, p3, t) => { const u = 1 - t; const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]; };

/** Pliegues de la capa: curva cúbica + trazos de tramado a un lado (efecto buril). */
function fold(p0, p1, p2, p3, { side = 1, n = 14, len = 7, op = 0.55, sw = 0.6 } = {}) {
  let d = `<path d="M${p0}C${p1} ${p2} ${p3}" stroke-width="${sw + 0.3}" opacity="${op + 0.2}"/>`;
  let ticks = '';
  for (let i = 1; i < n; i++) {
    const t = i / n, [x, y] = cub(p0, p1, p2, p3, t);
    const L = len * (0.55 + 0.45 * Math.sin(Math.PI * t));
    ticks += `M${f(x)} ${f(y)}l${f(side * L)} ${f(L * 0.7)}`;
  }
  return d + `<path d="${ticks}" stroke-width="${sw}" opacity="${op}"/>`;
}

/** Mano huesuda (palma al frente) con origen en la muñeca (0,0) y dedos hacia -y. Anillos en índice y anular. */
function hand(mirror = false) {
  const fingers = [
    { x: -7.2, a: -17, L: [9.5, 7.5, 5.5], bend: [8, 14, 18] },
    { x: -2.6, a: -6, L: [11, 8.5, 6.2], bend: [4, 10, 16] },
    { x: 2.2, a: 5, L: [10.5, 8, 6], bend: [3, 9, 15] },
    { x: 6.6, a: 15, L: [8.2, 6.2, 4.6], bend: [-2, 8, 14] },
  ];
  let ink = '', bone = '', joints = '', rings = '';
  fingers.forEach((fg, k) => {
    let x = fg.x, y = -14, ang = fg.a;
    let d = `M${f(x)} ${f(y)}`;
    for (let j = 0; j < 3; j++) {
      ang += fg.bend[j] * (mirror ? -1 : 1) * 0.5;
      const nx = x + fg.L[j] * Math.sin((ang * Math.PI) / 180), ny = y - fg.L[j] * Math.cos((ang * Math.PI) / 180);
      d += `L${f(nx)} ${f(ny)}`;
      if (j < 2) joints += `<circle cx="${f(nx)}" cy="${f(ny)}" r="1.25"/>`;
      if (j === 1 && (k === 1 || k === 3)) rings += `<g transform="translate(${f((x + nx) / 2)} ${f((y + ny) / 2)}) rotate(${f(ang)})"><rect x="-2.1" y="-1" width="4.2" height="2" rx=".8" fill="none" stroke="${GOLD_HI}" stroke-width=".9"/><circle cy="-1.6" r="1.25" fill="${k === 1 ? '#8c1d2f' : '#3aa6a0'}" stroke="${GOLD_HI}" stroke-width=".5"/></g>`;
      x = nx; y = ny;
    }
    ink += d + ' '; bone += d + ' ';
  });
  const thumb = `M-9 -5L${f(-14)} ${f(-10)}L${f(-16.5)} ${f(-17)}`;
  return `<g class="dl-hand">
<path d="${ink}${thumb}" fill="none" stroke="#0a0407" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M-9.5 1L-10.5 -9Q-10.5 -15 -6 -15.5L8 -15.5Q11.5 -15 11.5 -9L9.5 1Q0 4 -9.5 1Z" fill="#c8b68f" stroke="#0a0407" stroke-width="1.1"/>
<path d="${bone}${thumb}" fill="none" stroke="${BONE}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/>
<g fill="#6d5a36" opacity=".9">${joints}</g>
<path d="M-5 -2L-4.5 -11M0 -2L0 -12M5 -2L4.5 -11" stroke="#7a6640" stroke-width=".5" fill="none" opacity=".7"/>
<g>${rings}</g></g>`;
}

/** Manga ancha con puño festoneado. Dibujada para el brazo izquierdo del lector; el derecho es su espejo. */
function arm() {
  const folds = fold([60, 150], [48, 176], [52, 214], [66, 242], { side: 1, n: 11, len: 6 }) +
    fold([76, 146], [68, 180], [72, 212], [84, 238], { side: 1, n: 9, len: 5, op: 0.4 }) +
    fold([92, 146], [88, 176], [94, 206], [100, 232], { side: -1, n: 8, len: 5, op: 0.35 });
  return `<path d="M54 146C38 176 42 220 62 246C76 254 98 250 106 238C96 214 94 178 92 142Z" fill="url(#dl-sleeve)" stroke="${GOLD}" stroke-width="1.5"/>
<g fill="none" stroke="${GOLD}" stroke-linecap="round" clip-path="url(#dl-clip-arm)">${folds}</g>
<path d="M60 244C74 252 98 249 106 238L108 244C98 258 70 262 58 250Z" fill="#12070c" stroke="${GOLD}" stroke-width="1.1"/>
<path d="M64 251l3-4M72 254l2-4M80 255l1-4M88 254l-0-4M96 251l-1-4" stroke="${GOLD_HI}" stroke-width=".6" fill="none" opacity=".7"/>
<g transform="translate(84 244) rotate(-6)">${hand()}</g>`;
}

export function dealerSVG(opts = {}) {
  const robe = 'M12 282C14 206 34 152 78 133C98 127 142 127 162 133C206 152 226 206 228 282Z';
  // pliegues de la capa
  let folds = '';
  folds += fold([120, 150], [119, 196], [121, 240], [120, 282], { side: 1, n: 16, len: 7, op: 0.4 });
  folds += fold([98, 142], [90, 190], [80, 238], [66, 282], { side: -1, n: 18, len: 8 });
  folds += fold([142, 142], [150, 190], [160, 238], [174, 282], { side: 1, n: 18, len: 8 });
  folds += fold([74, 150], [58, 196], [44, 240], [32, 282], { side: -1, n: 18, len: 9, op: 0.5 });
  folds += fold([166, 150], [182, 196], [196, 240], [208, 282], { side: 1, n: 18, len: 9, op: 0.5 });
  folds += fold([108, 160], [106, 210], [100, 250], [92, 282], { side: 1, n: 14, len: 6, op: 0.3 });
  folds += fold([132, 160], [134, 210], [140, 250], [148, 282], { side: -1, n: 14, len: 6, op: 0.3 });
  // tramado cruzado al pie y a los lados (la capa se hunde en la sombra)
  let cross = '';
  for (let i = 0; i < 46; i++) { const x = 8 + i * 5; const y0 = 250 + (i % 3) * 2; cross += `M${x} ${y0}l-10 34`; }
  let rim = '';
  for (let i = 0; i < 20; i++) { const y = 160 + i * 6; rim += `M${14 + i * 0.5} ${y}l9 -3M${226 - i * 0.5} ${y}l-9 -3`; }
  // dobladillo de runas
  let hem = '', runes = '';
  for (let i = 0; i < 17; i++) { const x = 18 + i * 12.5; hem += `${i ? 'L' : 'M'}${f(x)} ${i % 2 ? 268 : 274}`; }
  for (let i = 0; i < 8; i++) { const x = 30 + i * 25; runes += `<path d="M${x} 258l2.4 -3.6l2.4 3.6l-2.4 3.6z"/>`; }
  // sombra del rostro: tramado vertical, más denso hacia el borde de la capucha
  let shade = '';
  for (let x = 76; x <= 164; x += 2.6) { const e = Math.abs(x - 120) / 44; shade += `<path d="M${x} 40V134" stroke-width=".5" opacity="${f(0.07 + e * e * 0.38)}"/>`; }
  // chispas alrededor
  const spark = (x, y, r, d) => `<g transform="translate(${x} ${y})"><path class="dl-tw" style="--d:${d}s" d="M0 ${-r}Q.8 -.8 ${r} 0Q.8 .8 0 ${r}Q-.8 .8 ${-r} 0Q-.8 -.8 0 ${-r}z" fill="${GOLD_HI}"/></g>`;
  const candle = (x, y, d, cls) => `<g transform="translate(${x} ${y})"><g class="dl-candle ${cls}" style="--d:${d}s">
<ellipse class="dl-halo-c" cx="0" cy="-6" rx="22" ry="26" fill="url(#dl-glow)"/>
<path d="M-5 0H5V32H-5Z" fill="url(#dl-wax)" stroke="${GOLD_DIM}" stroke-width=".8"/>
<path d="M-5 5Q-7 9 -5 12M5 3Q7.5 8 5 15M0 0V-3" fill="none" stroke="${GOLD_DIM}" stroke-width=".7"/>
<path d="M-4 24H4M-4 28H4" stroke="${GOLD_DIM}" stroke-width=".4" opacity=".7"/>
<g class="dl-flame"><path d="M0 -4C6 -12 6 -19 0 -27C-6 -19 -6 -12 0 -4Z" fill="url(#dl-fl)" stroke="${GOLD_HI}" stroke-width=".5"/><path d="M0 -5C2.4 -9 2.4 -12 0 -16C-2.4 -12 -2.4 -9 0 -5Z" fill="#fff6d0"/></g></g></g>`;
  return `<svg class="dealer-svg" viewBox="0 0 240 282" xmlns="${SVGNS}" aria-hidden="true">
<defs>
 <radialGradient id="dl-aura" cx="50%" cy="40%" r="55%"><stop offset="0" stop-color="${GOLD}" stop-opacity=".34"/><stop offset=".6" stop-color="${GOLD}" stop-opacity=".08"/><stop offset="1" stop-color="${GOLD}" stop-opacity="0"/></radialGradient>
 <radialGradient id="dl-aura-r" cx="50%" cy="40%" r="55%"><stop offset="0" stop-color="#d3405a" stop-opacity=".5"/><stop offset="1" stop-color="#d3405a" stop-opacity="0"/></radialGradient>
 <linearGradient id="dl-robe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#241019"/><stop offset=".55" stop-color="#12070c"/><stop offset="1" stop-color="#050203"/></linearGradient>
 <linearGradient id="dl-sleeve" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0c0508"/><stop offset=".5" stop-color="#26111b"/><stop offset="1" stop-color="#140910"/></linearGradient>
 <radialGradient id="dl-void" cx="50%" cy="44%" r="62%"><stop offset="0" stop-color="#000"/><stop offset=".7" stop-color="#050203"/><stop offset="1" stop-color="#150a0e"/></radialGradient>
 <radialGradient id="dl-eyeg" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff2b0" stop-opacity=".9"/><stop offset=".35" stop-color="${GOLD_HI}" stop-opacity=".5"/><stop offset="1" stop-color="${GOLD_HI}" stop-opacity="0"/></radialGradient>
 <radialGradient id="dl-glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffb347" stop-opacity=".5"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
 <linearGradient id="dl-wax" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8f8164"/><stop offset=".45" stop-color="#eadfc4"/><stop offset="1" stop-color="#8f8164"/></linearGradient>
 <linearGradient id="dl-fl" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#d2551f"/><stop offset=".55" stop-color="#f4c04a"/><stop offset="1" stop-color="#fff7d0"/></linearGradient>
 <clipPath id="dl-clip-robe"><path d="${robe}"/></clipPath>
 <clipPath id="dl-clip-arm"><path d="M54 146C38 176 42 220 62 246C76 254 98 250 106 238C96 214 94 178 92 142Z"/></clipPath>
 <clipPath id="dl-clip-face"><path d="M82 132C68 98 74 46 120 36C166 46 172 98 158 132C140 142 100 142 82 132Z"/></clipPath>
</defs>
<ellipse class="dl-aura" cx="120" cy="120" rx="118" ry="130" fill="url(#dl-aura)"/>
<ellipse class="dl-aura-r" cx="120" cy="120" rx="118" ry="130" fill="url(#dl-aura-r)" opacity="0"/>
${candle(26, 70, -0.6, 'cl')}${candle(214, 84, -2.1, 'cr')}
${spark(46, 36, 4.5, 0)}${spark(196, 40, 3.5, -1.2)}${spark(214, 150, 3, -2.4)}${spark(24, 150, 3.2, -3.1)}
<g class="dl-torso">
 <path d="${robe}" fill="url(#dl-robe)" stroke="${GOLD}" stroke-width="1.7"/>
 <g fill="none" stroke="${GOLD}" stroke-linecap="round" clip-path="url(#dl-clip-robe)">${folds}<path d="${cross}" stroke-width=".45" opacity=".3"/><path d="${rim}" stroke-width=".55" opacity=".45"/></g>
 <path d="M30 276C60 270 90 280 120 276C150 280 180 270 210 276" fill="none" stroke="${GOLD}" stroke-width=".9" opacity=".7" clip-path="url(#dl-clip-robe)"/>
 <path d="${hem}" fill="none" stroke="${GOLD}" stroke-width=".8" opacity=".6" clip-path="url(#dl-clip-robe)"/>
 <g fill="none" stroke="${GOLD}" stroke-width=".6" opacity=".65" clip-path="url(#dl-clip-robe)">${runes}</g>
 <path d="M80 136C100 160 140 160 160 136" fill="none" stroke="${GOLD}" stroke-width="1.1" opacity=".8"/>
 <path d="M84 140C102 162 138 162 156 140" fill="none" stroke="${GOLD}" stroke-width=".5" opacity=".5"/>
 <g class="dl-head">
  <path d="M46 148C30 88 56 8 120 6C184 8 210 88 194 148C172 132 68 132 46 148Z" fill="#0a0407" stroke="${GOLD}" stroke-width="1.9"/>
  <path d="M54 142C42 90 64 18 120 16C176 18 198 90 186 142" fill="none" stroke="${GOLD}" stroke-width=".7" opacity=".65"/>
  <path d="M62 138C52 92 70 26 120 24" fill="none" stroke="${GOLD}" stroke-width=".5" opacity=".4"/>
  <path d="M178 138C188 92 170 26 120 24" fill="none" stroke="${GOLD}" stroke-width=".5" opacity=".4"/>
  <path d="M90 16l3 8M100 12l2 9M110 10l1 9M120 9v10M130 10l-1 9M140 12l-2 9M150 16l-3 8" stroke="${GOLD}" stroke-width=".55" opacity=".5" fill="none"/>
  <path d="M82 132C68 98 74 46 120 36C166 46 172 98 158 132C140 142 100 142 82 132Z" fill="url(#dl-void)" stroke="${GOLD_DIM}" stroke-width="1.1"/>
  <g stroke="${GOLD}" fill="none" clip-path="url(#dl-clip-face)">${shade}
   <path d="M88 100Q94 114 108 120M152 100Q146 114 132 120" stroke-width=".7" opacity=".22"/>
   <path d="M120 92L116 106Q120 108 124 106" stroke-width=".7" opacity=".3"/>
   <path d="M99 74Q103 68 109 70M131 74Q137 68 141 74" stroke-width=".6" opacity=".25"/>
  </g>
  <path class="dl-mouth" d="M107 117Q120 122 133 116" fill="none" stroke="${GOLD_DIM}" stroke-width="1.1" stroke-linecap="round" opacity=".75"/>
  <g class="dl-eyes">
   <g class="dl-eye"><circle class="dl-halo" cx="104" cy="88" r="15" fill="url(#dl-eyeg)"/><path d="M92 88Q104 78 116 88Q104 97 92 88Z" fill="#f6dc92" stroke="${GOLD_HI}" stroke-width=".8"/><g class="dl-pupil"><ellipse cx="104" cy="88" rx="2" ry="4.4" fill="#1a0a06"/><circle cx="103" cy="86.6" r=".8" fill="#fff"/></g></g>
   <g class="dl-eye"><circle class="dl-halo" cx="136" cy="88" r="15" fill="url(#dl-eyeg)"/><path d="M124 88Q136 78 148 88Q136 97 124 88Z" fill="#f6dc92" stroke="${GOLD_HI}" stroke-width=".8"/><g class="dl-pupil"><ellipse cx="136" cy="88" rx="2" ry="4.4" fill="#1a0a06"/><circle cx="135" cy="86.6" r=".8" fill="#fff"/></g></g>
  </g>
  <g class="dl-third">
   <circle class="dl-halo" cx="120" cy="60" r="13" fill="url(#dl-eyeg)"/>
   <path d="M120 49L128 60L120 71L112 60Z" fill="#0b0507" stroke="${GOLD_HI}" stroke-width="1.1"/>
   <path d="M114 60Q120 54 126 60Q120 66 114 60Z" fill="#f6dc92"/><circle cx="120" cy="60" r="1.9" fill="#8c1d2f"/>
   <path d="M120 44v-4M130 47l3-3M110 47l-3-3M136 60h4M104 60h-4" stroke="${GOLD_HI}" stroke-width=".8" stroke-linecap="round" opacity=".8"/>
  </g>
 </g>
 <g transform="translate(120 148)"><path d="M-16 0Q0 -10 16 0Q0 10 -16 0Z" fill="#0a0407" stroke="${GOLD}" stroke-width="1.2"/><circle r="3.6" fill="#8c1d2f" stroke="${GOLD_HI}" stroke-width=".8"/><path d="M-16 0l-8 6M16 0l8 6" stroke="${GOLD}" stroke-width=".7" opacity=".7"/></g>
</g>
<g class="dl-float" transform="translate(120 204)"><g class="dl-fcard"><rect x="-12" y="-17" width="24" height="34" rx="2.4" fill="#1b0912" stroke="${GOLD_HI}" stroke-width="1.1"/><rect x="-9" y="-14" width="18" height="28" rx="1.4" fill="none" stroke="${GOLD}" stroke-width=".5"/><path d="M-6 0Q0 -6 6 0Q0 6 -6 0Z" fill="none" stroke="${GOLD_HI}" stroke-width=".8"/><circle r="1.7" fill="#8c1d2f"/><path d="M0 -12v3M0 12v-3M-8 -9l2 2M8 -9l-2 2M-8 9l2 -2M8 9l-2 -2" stroke="${GOLD}" stroke-width=".6"/></g></g>
<g class="dl-arm dl-arm-l">${arm()}</g>
<g class="dl-arm dl-arm-r"><g transform="translate(240 0) scale(-1 1)">${arm()}</g></g>
</svg>`;
}

/* ===================================================================== VIDA */
const PHRASES = {
  deal: ['El destino se inclina…', 'Las cartas ya conocen tu nombre.', 'El mazo tiene hambre.', 'Cada carta, una sentencia.', 'Que hablen los arcanos.'],
  bj: ['Veintiuna… qué insolencia.', 'La fortuna sonríe, por ahora.', 'Los astros te favorecen.'],
  bust: ['Se pasó. El destino cobra.', 'Demasiado ansia, demasiado poco aliento.', 'Quien mucho pide, ceniza recibe.'],
  win: ['La casa siempre recuerda.', 'Todo estaba escrito.', 'Las fichas vuelven a su dueño.'],
  lose: ['Hoy el velo se rasga…', 'Disfruta, mortal. No durará.', 'La suerte presta, no regala.'],
  idle: ['El destino se inclina…', 'Pide, si te atreves.', 'Las velas lo ven todo.', 'Aquí el tiempo es otra carta.', 'Toda mano es una profecía.'],
  flop: ['Se abre el velo.', 'Tres verdades sobre la mesa.'],
  turn: ['Cuarta señal…'],
  river: ['El río trae su veredicto.'],
  show: ['Muestren sus sombras.'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];

/**
 * Controlador de El Cartomante: respira, parpadea, sigue el turno con la mirada, extiende el brazo hacia el asiento
 * que recibe carta, reacciona (blackjack / se pasa / gana la banca) y suelta frases cortas en un bocadillo grabado.
 * Solo anima transform/opacity. `mode` 'bj' = figura grande; 'hd' = crupier pequeño del hold'em.
 */
export class Dealer {
  constructor(table, { mode = 'bj' } = {}) {
    this.t = table; this.mode = mode;
    this.svgHost = h('div', { class: 'cm-fig', html: dealerSVG() });
    this.say_ = h('div', { class: 'cm-say', role: 'status', 'aria-live': 'off' }, h('span'));
    this.el = h('div', { class: 'cartomante cm-' + mode }, this.svgHost, this.say_);
    this.svg = this.svgHost.firstChild;
    this.armL = this.svg.querySelector('.dl-arm-l');
    this.armR = this.svg.querySelector('.dl-arm-r');
    this.pupils = [...this.svg.querySelectorAll('.dl-pupil')];
    this.lastSay = 0; this.timers = new Set(); this.gest = [null, null];
    this._idleLoop();
  }
  _t(fn, ms) { const id = setTimeout(() => { this.timers.delete(id); fn(); }, ms); this.timers.add(id); return id; }
  /** Centro de la figura en pantalla (para calcular ángulos). */
  _box() { return this.svg.getBoundingClientRect(); }
  /** Mira hacia un elemento o punto; null → al frente. */
  lookAt(target) {
    let ex = 0, ey = 0, hr = 0;
    if (target) {
      const r = this._box();
      const p = target.x != null ? target : (() => { const q = target.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; })();
      const dx = p.x - (r.left + r.width * 0.5), dy = p.y - (r.top + r.height * 0.32);
      const m = Math.hypot(dx, dy) || 1;
      ex = (dx / m) * 3.4; ey = Math.min(2.4, (dy / m) * 2.4);
      hr = Math.max(-5, Math.min(5, dx / Math.max(1, r.width) * 3.2));
    }
    this.el.style.setProperty('--ex', ex.toFixed(2));
    this.el.style.setProperty('--ey', ey.toFixed(2));
    this.el.style.setProperty('--hr', hr.toFixed(2));
  }
  /** Gesto de repartir: el brazo más cercano se extiende hacia `point` (px de pantalla) tras `delay` ms. */
  deal(point, delay = 0) {
    this._t(() => this.lookAt(point), Math.max(0, delay - 120));
    if (reduced() || !this.armL || !point) return;
    // el gesto se crea justo al empezar (así un reparto en cadena no cancela los gestos aún pendientes)
    this._t(() => this._gesture(point), Math.max(0, delay - 170));
  }
  _gesture(point) {
    if (!this.el.isConnected) return;
    const r = this._box();
    const sx = r.width / 240, sy = r.height / 282;
    const left = point.x < r.left + r.width * 0.5 - 6;
    const arm = left ? this.armL : this.armR;
    const sh = left ? { x: 70, y: 150 } : { x: 170, y: 150 };
    const rest = left ? Math.atan2(80, 18) : Math.atan2(80, -18);
    const a = Math.atan2(point.y - (r.top + sh.y * sy), point.x - (r.left + sh.x * sx));
    let th = ((a - rest) * 180) / Math.PI;
    th = ((th + 540) % 360) - 180;
    th = Math.max(-80, Math.min(left ? 70 : 85, th)); // no cruza el cuerpo de forma absurda
    const ux = Math.cos(a), uy = Math.sin(a);
    const k = left ? 0 : 1;
    this.gest[k]?.cancel();
    const an = arm.animate([
      { transform: 'translate(0,0) rotate(0deg)' },
      { transform: `translate(${(ux * 7).toFixed(1)}px,${(uy * 7).toFixed(1)}px) rotate(${(th * 0.8).toFixed(1)}deg)`, offset: 0.3, easing: 'cubic-bezier(.2,.8,.3,1)' },
      { transform: `translate(${(ux * 15).toFixed(1)}px,${(uy * 15).toFixed(1)}px) rotate(${(th + 7).toFixed(1)}deg)`, offset: 0.46 },
      { transform: `translate(${(ux * 12).toFixed(1)}px,${(uy * 12).toFixed(1)}px) rotate(${th.toFixed(1)}deg)`, offset: 0.62 },
      { transform: 'translate(0,0) rotate(0deg)' },
    ], { duration: 620, easing: 'ease-in-out' });
    this.gest[k] = an;
    an.onfinish = () => { an.cancel(); };
  }
  /** Reacción: 'bj' | 'bust' | 'win' | 'lose'. */
  react(kind, text) {
    const c = 'r-' + kind;
    this.el.classList.remove('r-bj', 'r-bust', 'r-win', 'r-lose');
    void this.el.offsetWidth;
    this.el.classList.add(c);
    clearTimeout(this._rt);
    this._rt = setTimeout(() => this.el.classList.remove(c), 2600);
    if (text !== false) this.say(text || pick(PHRASES[kind] || PHRASES.idle));
  }
  /** Frase en el bocadillo. `force` ignora el enfriamiento. */
  say(text, ms = 2800, force = true) {
    const now = Date.now();
    if (!force && now - this.lastSay < 5000) return false;
    this.lastSay = now;
    this.say_.firstChild.textContent = text;
    this.say_.classList.remove('on'); void this.say_.offsetWidth; this.say_.classList.add('on');
    this.el.classList.add('talking');
    clearTimeout(this._st);
    this._st = setTimeout(() => { this.say_.classList.remove('on'); this.el.classList.remove('talking'); }, ms);
    return true;
  }
  /** Frase ocasional de una categoría (probabilidad p, con enfriamiento). */
  chat(kind, p = 0.4) { if (Math.random() < p) this.say(pick(PHRASES[kind] || PHRASES.idle), 2800, false); }
  _idleLoop() {
    this._t(() => {
      if (this.el.isConnected && !document.hidden && !this.t.firstRender) this.say(pick(PHRASES.idle), 2600, false);
      this._idleLoop();
    }, 14000 + Math.random() * 12000);
  }
  destroy() {
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
    clearTimeout(this._st); clearTimeout(this._rt);
    this.gest.forEach((g) => g?.cancel());
    this.el.remove();
  }
}
