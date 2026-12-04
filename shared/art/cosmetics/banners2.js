// Fondos de perfil (2/2): Mar negro, Bosque de velas, Aurora carmesí, Papel de grimorio, Jardín de rosas negras, Nebulosa dorada.
import { P, polar, flamePath, grainPattern, goldGrad, rng, f1, poly, smooth, uid, rad } from './common.js';
import { BW, BH, vignette, twinkles, dots, rect, grad } from './banners.js';

// ───────────────────────── 7. Mar negro con luna reflejada
function mar(c) {
  const { k, A } = c, R = rng(43), MX = 430, HZ = 92;
  let s = rect(grad(c, [[0, '#04060e'], [0.46, '#0c1830'], [0.46, '#03060c'], [1, '#010204']]));
  s += k.c(MX, 56, 120, k.rg('#bcd0ff', 0.35), 'none') + k.c(MX, 56, 32, '#f0f0e0', 'none') + k.c(MX, 56, 32, k.pat('d3', '#8a94b0'), 'none', 0, 'opacity=".4"') + k.c(MX - 8, 48, 5, 'none', '#aab2c8', 1) + k.c(MX + 10, 66, 7, 'none', '#aab2c8', 1);
  s += twinkles(c, 22, 9, { y1: 84, col: '#dbe6ff', big: 3 });
  s += k.p(`M0,${HZ}H${BW}`, 'none', '#2a3a60', 1);
  // barco fantasma en el horizonte
  s += `<g ${A('tcBob', 7, { ease: 'ease-in-out' })}><g transform="translate(140 ${HZ})">${k.p('M-26,0L-20,-6H20L28,0Q0,6 -26,0Z', '#02040a', '#3a4a70', 0.8)}${k.l(0, -6, 0, -40, 1.4, '#02040a')}${k.p('M0,-38Q-18,-26 -16,-10L0,-8Z', '#0c1428', '#4a5a86', 0.7)}${k.p('M0,-34Q16,-24 14,-10L0,-8Z', '#0c1428', '#4a5a86', 0.7)}${k.l(-8, -22, -4, -20, 0.6, '#9ab0e0')}</g></g>`;
  // reflejo de la luna
  let refl = '';
  for (let i = 0; i < 16; i++) { const y = HZ + 6 + i * 6.4, w = 8 + i * 5.2 + R() * 10; refl += `<g ${A('tcPulse', 2 + R() * 2.5, { delay: R() * 4 })}><g ${A('tcDrift', 5 + R() * 5, { delay: R() * 6, ease: 'ease-in-out' })}><rect x="${f1(MX - w / 2 + (R() - 0.5) * 8)}" y="${f1(y)}" width="${f1(w)}" height="${f1(1.4 + i * 0.15)}" rx="1" fill="#dfe8ff" opacity="${f1(0.8 - i * 0.03)}"/></g></g>`; }
  s += refl;
  // olas
  const waves = [[104, 0.7, 14, 0.5], [118, 0.9, 11, 0.55], [134, 1.1, 9, 0.6], [152, 1.4, 7.5, 0.65], [172, 1.8, 6, 0.7], [192, 2.2, 5, 0.75]];
  waves.forEach(([y, w, dur, op], i) => {
    let d = `M-48,${y}`; for (let x = -48; x < BW + 48; x += 48) d += `q12,${f1(-3 - i * 0.8)} 24,0t24,0`;
    s += `<g ${A('tcWave', dur, { delay: i * 2 })}><path d="${d}" fill="none" stroke="${i % 2 ? '#3a5a90' : '#5a7ab8'}" stroke-width="${w}" opacity="${op}" stroke-linecap="round"/></g>`;
  });
  s += `<g ${A('tcWave', 9, { delay: 3 })}><path d="${(() => { let d = `M-48,128`; for (let x = -48; x < BW + 48; x += 48) d += `q12,-4 24,0t24,0`; return d; })()}" fill="none" stroke="#dfe8ff" stroke-width=".8" opacity=".35"/></g>`;
  return s + vignette(c, 0.5);
}

// ───────────────────────── 8. Bosque de velas
function velas(c) {
  const { k, A } = c, R = rng(47);
  let s = rect(grad(c, [[0, '#120804'], [1, '#050201']]));
  s += k.c(400, 150, 380, k.rg('#ff9a3a', 0.22), 'none');
  let wax = '', flames = '';
  const rows = [[84, 0.55, 0.55, 26], [128, 0.8, 0.8, 30], [176, 1.05, 1, 34]];
  rows.forEach(([base, sc, op, n], ri) => {
    for (let i = 0; i < n; i++) {
      const x = (i + R() * 0.8) * (BW / n) + 8, h = (22 + R() * 46) * sc, w = (8 + R() * 5) * sc, y = base + R() * 8;
      wax += `<g opacity="${op}">${k.p(`M${f1(x - w / 2)},${f1(y)}V${f1(y - h)}Q${f1(x)},${f1(y - h - 3 * sc)} ${f1(x + w / 2)},${f1(y - h)}V${f1(y)}Z`, ri === 2 ? '#f1e4c4' : '#c9b890', P.ink, 1.2 * sc)}${k.p(`M${f1(x - w / 2)},${f1(y - h)}q${f1(w * 0.2)},${f1(h * 0.3)} ${f1(w * 0.3)},${f1(h * 0.12)}M${f1(x + w / 2)},${f1(y - h)}q${f1(-w * 0.15)},${f1(h * 0.4)} ${f1(-w * 0.28)},${f1(h * 0.2)}`, 'none', P.ink, 0.7 * sc)}${k.l(x - w * 0.15, y - 3, x - w * 0.15, y - h + 4, 0.6, '#8a7a58')}${k.p(`M${f1(x - w / 2 - 2)},${f1(y)}Q${f1(x)},${f1(y + 4)} ${f1(x + w / 2 + 2)},${f1(y)}Q${f1(x)},${f1(y - 3)} ${f1(x - w / 2 - 2)},${f1(y)}Z`, '#e8dcc0', 'none', 0)}</g>`;
      const fy = y - h - 3;
      const glowC = `<circle cx="${f1(x)}" cy="${f1(fy - 6 * sc)}" r="${f1(22 * sc)}" fill="${k.rg('#ffb84a', 0.85)}"/>`;
      flames += `<g opacity="${op}">${ri === 2 && i % 2 ? `<g ${A('tcPulse', 2 + R() * 2, { delay: R() * 3 })}>${glowC}</g>` : glowC}<g transform="translate(${f1(x)} ${f1(fy)})"><g ${A('tcFlick', 0.9 + R() * 0.9, { origin: '50% 100%', delay: R() * 2 })}>${k.p(flamePath(7 * sc, 16 * sc), '#f5a82b', P.ink, 0.6)}${k.p(flamePath(3.6 * sc, 9 * sc), '#fff3b0', 'none', 0)}</g></g></g>`;
    }
    if (ri < 2) { s += wax + flames; wax = ''; flames = ''; }
  });
  s += wax + flames;
  // cera derretida en el suelo
  s += `<path d="M0,196Q60,186 120,194T260,192T420,196T580,190T740,195L800,193V200H0Z" fill="#d8c8a0" opacity=".85"/><path d="M0,196Q60,186 120,194T260,192T420,196T580,190T740,195L800,193" fill="none" stroke="${P.ink}" stroke-width="1.4"/>`;
  s += k.skull(70, 188, 28, { jaw: true }) + k.skull(738, 190, 24, { jaw: true });
  return s + vignette(c, 0.55);
}

// ───────────────────────── 9. Aurora carmesí
function aurora(c) {
  const { k, A } = c, R = rng(53);
  let s = rect(grad(c, [[0, '#050818'], [0.7, '#12081e'], [1, '#2a0a18']]));
  s += twinkles(c, 30, 14, { y1: 120, col: '#ffe6ee', big: 3 });
  const ribbon = (y0, amp, col0, col1, dur, delay, op) => {
    const id = uid('au');
    k.defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col0}" stop-opacity="0"/><stop offset=".35" stop-color="${col0}" stop-opacity=".95"/><stop offset=".7" stop-color="${col1}" stop-opacity=".5"/><stop offset="1" stop-color="${col1}" stop-opacity="0"/></linearGradient>`);
    const top = [], bot = [];
    for (let x = -60; x <= BW + 60; x += 40) { const yy = y0 + Math.sin(x * 0.012 + delay) * amp + Math.sin(x * 0.031) * amp * 0.4; top.push([x, yy]); bot.push([x + 14, yy + 90 + Math.sin(x * 0.02) * 12]); }
    const d = smooth(top) + 'L' + [...bot].reverse().map((p) => `${f1(p[0])},${f1(p[1])}`).join('L') + 'Z';
    let rays = ''; for (let x = -40; x < BW + 40; x += 11) { const t = top[Math.round((x + 60) / 40)] || top[0]; rays += `<path d="M${x},${f1(t[1] + 10)}V${f1(t[1] + 70 + R() * 44)}" stroke="${col0}" stroke-width="${f1(1 + R() * 2.2)}" opacity="${f1(0.1 + R() * 0.2)}"/>`; }
    return `<g ${A('tcSkew', dur, { origin: '50% 100%', delay, ease: 'ease-in-out' })}><g opacity="${op}"><path d="${d}" fill="url(#${id})"/>${rays}</g></g>`;
  };
  s += ribbon(44, 22, '#ff3a5a', '#7a1ad0', 12, 0, 0.85) + ribbon(58, 18, '#ff7a8a', '#d02a4a', 16, 4, 0.7) + ribbon(34, 26, '#d02a6a', '#3a1a9a', 20, 8, 0.6) + ribbon(70, 14, '#ffb0c0', '#a0204a', 14, 2, 0.5);
  // montañas y pinos
  let m1 = 'M0,200V150'; for (let x = 0; x <= BW + 30; x += 30) m1 += `L${x},${150 - Math.abs(Math.sin(x * 0.011) * 40) - (x * 13 % 17)}`; m1 += 'V200Z';
  s += `<path d="${m1}" fill="#0c0612" opacity=".9"/>`;
  let m2 = 'M0,200V176'; for (let x = 0; x <= BW + 24; x += 24) m2 += `L${x},${176 - Math.abs(Math.sin(x * 0.02 + 1) * 26) - (x * 7 % 11)}`; m2 += 'V200Z';
  s += `<path d="${m2}" fill="#05030a"/>`;
  for (let i = 0; i < 30; i++) { const x = R() * BW, h = 26 + R() * 32, y = 200; s += `<path d="M${f1(x)},${y}l${f1(-h * 0.2)},${-h * 0.35}h${f1(h * 0.1)}l${f1(-h * 0.18)},${-h * 0.3}h${f1(h * 0.08)}l${f1(-h * 0.14)},${-h * 0.25}l${f1(h * 0.14 + h * 0.08)},${h * 0.25}h${f1(h * 0.08)}l${f1(h * 0.18)},${h * 0.3}h${f1(h * 0.1)}Z" fill="#020106"/>`; }
  return s + vignette(c, 0.45);
}

// ───────────────────────── 10. Papel de grimorio con escritura que aparece
function grimorio(c) {
  const { k, A } = c, R = rng(59), g = uid('gg');
  k.defs.push(`<radialGradient id="${g}" cx=".5" cy=".5" r=".75"><stop offset="0" stop-color="#e6d3a0"/><stop offset=".7" stop-color="#cdb27a"/><stop offset="1" stop-color="#8a6a34"/></radialGradient>`);
  let s = rect(`url(#${g})`) + rect(grainPattern(c, { seed: 6, n: 70 }));
  s += `<g fill="none" stroke="#7a1a1a" stroke-width="1.6"><rect x="10" y="10" width="780" height="180" opacity=".6"/><rect x="16" y="16" width="768" height="168" opacity=".35" stroke-width=".7"/></g>`;
  // capitular iluminada
  s += k.r(30, 34, 54, 62, '#7a1a1a', '#2a1006', 2) + k.p('M44,86V50L56,68L68,50V86', 'none', P.goldHi, 4.6) + k.c(40, 44, 3, P.goldHi, 'none') + k.c(72, 44, 3, P.goldHi, 'none') + k.p('M30,34l54,62M84,34L30,96', 'none', P.goldLo, 0.7, 'opacity=".5"');
  s += k.vine([[88, 64], [100, 52], [112, 66], [124, 52], [136, 66]], { leaf: 7, every: 10, c: '#3a2410', fill: '#7a8a3a', w: 1 });
  // líneas de escritura (aparecen)
  const lines = [[100, 48, 440], [96, 66, 470], [96, 84, 430], [96, 102, 480], [96, 120, 410], [96, 138, 460], [96, 156, 330]];
  lines.forEach(([x0, y, len], i) => {
    let d = `M${x0},${y}`, x = x0;
    while (x < x0 + len) { const w = 8 + R() * 26; d += `q${f1(w / 2)},${f1(-4 - R() * 4)} ${f1(w)},${f1(R() * 2 - 1)}q${f1(-1)},${f1(5)} ${f1(2)},${f1(1)}m${f1(5 + R() * 4)},0`; x += w + 8; }
    s += `<g ${A('tcReveal', 14, { origin: '0% 50%', delay: -i * 1.5 + 14 })}><path d="${d}" fill="none" stroke="#2a1608" stroke-width="1.15" stroke-linecap="round" opacity=".85"/></g>`;
  });
  // diagrama a la derecha
  const cx = 668, cy = 100;
  s += `<g fill="none" stroke="#3a2008"><circle cx="${cx}" cy="${cy}" r="70" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="62" stroke-width=".8"/><path d="${poly([0, 1, 2].map((i) => polar(cx, cy, 62, -90 + i * 120)))}" stroke-width="1.4"/><path d="${poly([0, 1, 2].map((i) => polar(cx, cy, 62, 90 + i * 120)))}" stroke-width="1.4"/><circle cx="${cx}" cy="${cy}" r="24" stroke-width="1.2"/></g>`;
  for (let i = 0; i < 12; i++) { const [x, y] = polar(cx, cy, 66, i * 30); s += k.l(...polar(cx, cy, 70, i * 30), ...polar(cx, cy, 76, i * 30), 1.2, '#3a2008'); }
  s += `<g ${A('tcSpin', 90, { origin: `${cx} ${cy}` })}>${Array.from({ length: 8 }, (_, i) => { const [x, y] = polar(cx, cy, 80, i * 45); return k.c(x, y, 3, i % 2 ? '#7a1a1a' : '#a47634', '#2a1006', 0.8); }).join('')}</g>`;
  s += k.eye(cx, cy, 36, { h: 8, iris: '#a47634', lashes: false }) + `<g ${A('tcPulse', 3.4)}>${k.c(cx, cy, 14, k.rg('#ffd070', 0.5), 'none')}</g>`;
  // manchas de tinta y sello
  s += k.c(560, 150, 7, '#1a0c04', 'none', 0, 'opacity=".5"') + k.c(572, 158, 3, '#1a0c04', 'none', 0, 'opacity=".5"') + k.c(756, 40, 13, '#7a1a1a', '#4a0a0a', 2) + k.starN(756, 40, 8, 3.4, 6, -90, { fill: '#c43a3a', stroke: 'none' });
  return s + vignette(c, 0.4);
}

// ───────────────────────── 11. Jardín de rosas negras
function rosas(c) {
  const { k, A } = c, R = rng(61);
  let s = rect(grad(c, [[0, '#1a0610'], [0.6, '#0a0206'], [1, '#04010a']]));
  s += k.c(400, 90, 340, k.rg('#7a1a3a', 0.28), 'none');
  s += k.c(120, 50, 24, '#e8dcc0', 'none', 0, 'opacity=".9"') + k.c(120, 50, 24, k.pat('d3', '#8a7a58'), 'none', 0, 'opacity=".4"') + k.c(120, 50, 60, k.rg('#e8dcc0', 0.25), 'none');
  // tallos espinosos
  const stems = [];
  for (let i = 0; i < 7; i++) { const x0 = 40 + i * 120 + R() * 40; const pts = [[x0, 206], [x0 + (R() - 0.5) * 50, 160], [x0 + (R() - 0.5) * 80, 110], [x0 + (R() - 0.5) * 80, 60 + R() * 30]]; stems.push(pts); s += k.sm(pts, 4.2, '#02010a') + k.sm(pts, 2.4, '#1c2a16') + k.sm(pts, 0.7, '#4a6a3a', 'opacity=".7"'); for (let j = 0; j < 8; j++) { const t = R(), idx = Math.min(2, Math.floor(t * 3)), p0 = pts[idx], p1 = pts[idx + 1], x = p0[0] + (p1[0] - p0[0]) * (t * 3 - idx), y = p0[1] + (p1[1] - p0[1]) * (t * 3 - idx); s += k.p(`M${f1(x)},${f1(y)}l${(R() < 0.5 ? -1 : 1) * 5},${-4}l-1,3.4Z`, '#02010a', 'none', 0); } }
  // hojas
  for (const pts of stems) for (let j = 0; j < 3; j++) { const p = pts[1 + (j % 2)]; s += k.leaf(p[0], p[1], 16, j % 2 ? -30 : 210, { fill: '#162410', tone: 'd3', w: 5 }); }
  // rosas negras
  const roseAt = (x, y, r) => { let g = ''; for (let i = 0; i < 6; i++) { const a = rad(-90 + i * 60); g += k.c(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.5, '#14060c', '#5a1428', 1.1); } g += k.c(x, y, r * 0.62, '#1a0810', '#7a1c38', 1) + k.c(x, y, r * 0.38, '#0c0308', '#a02848', 0.8); g += k.p(`M${f1(x - r * 0.25)},${f1(y)}A${f1(r * 0.25)},${f1(r * 0.25)} 0 1 1 ${f1(x + r * 0.08)},${f1(y + r * 0.25)}`, 'none', '#c04068', 0.8, 'opacity=".8"'); g += k.p(`M${f1(x - r * 0.7)},${f1(y - r * 0.55)}Q${f1(x - r * 0.3)},${f1(y - r * 0.95)} ${f1(x + r * 0.1)},${f1(y - r * 0.85)}`, 'none', '#d85878', 0.9, 'opacity=".55"'); return g; };
  stems.forEach((pts, i) => { const [x, y] = pts[3]; s += roseAt(x, y, 20 + (i % 3) * 5); });
  for (const [x, y, r] of [[60, 190, 14], [300, 196, 12], [520, 192, 15], [740, 194, 13]]) s += roseAt(x, y, r);
  // pétalos cayendo
  for (let i = 0; i < 12; i++) { const x = 20 + R() * 760; s += `<g ${A('tcFall', 6 + R() * 5, { delay: R() * 10 })}><g transform="translate(${f1(x)} 0) rotate(${f1(R() * 360)})">${k.e(0, 0, 4.6, 2.8, '#14060c', '#c04068', 0.9)}</g></g>`; }
  s += twinkles(c, 12, 4, { y1: 90, col: '#ffc0d0', big: 2.4 });
  return s + vignette(c, 0.5);
}

// ───────────────────────── 12. Nebulosa dorada (mítico)
function nebulosa(c) {
  const { k, A } = c, R = rng(67);
  let s = rect(grad(c, [[0, '#120a05'], [1, '#050302']]));
  let nAnim = 0;
  const cloud = (x, y, rx, ry, col, op, dur, delay, kind = 'tcDrift') => { const e = k.e(x, y, rx, ry, k.rg(col, op), 'none', 0, f1(R() * 40 - 20)); return nAnim++ % 3 === 0 ? `<g ${A(kind, dur, { delay, ease: 'ease-in-out', origin: 'c' })}>${e}</g>` : e; };
  const cols = ['#ff8a2a', '#f2cf74', '#a31f29', '#ffb04a', '#7a2a6a'];
  for (let i = 0; i < 16; i++) s += cloud(60 + R() * 680, 20 + R() * 160, 120 + R() * 150, 36 + R() * 50, cols[i % 5], 0.35 + R() * 0.35, 16 + R() * 20, R() * 20);
  for (let i = 0; i < 8; i++) s += cloud(200 + R() * 420, 60 + R() * 80, 90 + R() * 90, 24 + R() * 30, '#fff1b8', 0.3 + R() * 0.3, 10 + R() * 12, R() * 10, 'tcBreath');
  // vetas de polvo oscuro
  for (let i = 0; i < 4; i++) { const y = 40 + i * 42, d = smooth(Array.from({ length: 8 }, (_, j) => [j * 120 - 20, y + Math.sin(j * 1.3 + i) * 18])); s += `<path d="${d}" fill="none" stroke="#050302" stroke-width="${f1(10 + R() * 10)}" opacity=".5" stroke-linecap="round"/>`; }
  const sm = [], md = []; for (let i = 0; i < 260; i++) (R() < 0.8 ? sm : md).push([R() * BW, R() * BH]);
  s += dots(sm, 0.6, '#ffe9b0', 0.8) + dots(md, 1.1, '#fff', 0.9);
  s += twinkles(c, 26, 8, { y1: BH, col: '#fff6d8', big: 5 });
  // estrella-corazón
  s += `<g ${A('tcBreath', 5, { origin: 'c' })}>${k.c(540, 90, 56, k.rg('#fff1b8', 0.9), 'none')}</g>${k.star4(540, 90, 20, { fill: '#fff', stroke: 'none', fat: 0.1 })}${k.star4(540, 90, 11, { fill: '#fff', stroke: 'none', fat: 0.3 })}`;
  s += `<g ${A('tcSpin', 80, { origin: '540 90' })}>${k.rays(540, 90, 26, 48, 12, { c: '#fff1b8', w: 0.6, wavy: false })}</g>`;
  return s + vignette(c, 0.45);
}

export const BANNERS = { banner_mar: mar, banner_velas: velas, banner_aurora: aurora, banner_grimorio: grimorio, banner_rosas: rosas, banner_nebulosa: nebulosa };
