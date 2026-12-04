// Xilografía de Marsella — tintas planas, trazo grueso y reyes de otro siglo.
import { W, H, path, circ, ell, rect, line, grp, at, polyg, text, shapeOf, RED, fx, leafD, starD, ring, f1, rad, rng, FONT_SERIF } from './kit.js';

export default {
  id: 'marselles',
  pal: (x) => x
    ? { bg: '#e8b830', k: '#1a0e08', red: '#b01c1c', blk: '#14306a', blue: '#1f4fa8', yel: '#ffe27a', grn: '#1f7a4a', flesh: '#f5d0a6', panel: '#f2cf5a', line: '#1a0e08', leaf: '#ffdc60' }
    : { bg: '#efe2bc', k: '#1a120c', red: '#c8312b', blk: '#1d3468', blue: '#2a5a9a', yel: '#e8bb38', grn: '#3a8a5a', flesh: '#ecc7a0', panel: '#f3e8c8', line: '#1a120c', leaf: '#e8bb38' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, P.bg);
    if (c.x) g += this.leaf(c);
    else g += c.grain(W, H, 0.3, 0.7, '0.4 0.3 0.1');
    g += rect(6, 6, 238, 338, 'none', P.k, 4.5) + rect(13, 13, 224, 324, 'none', P.k, 1.2);
    g += `<path d="M13,13l8,8M237,13l-8,8M13,337l8,-8M237,337l-8,-8" stroke="${P.k}" stroke-width="2"/>`;
    return g;
  },
  // pan de oro batido
  leaf(c) {
    const R = rng(8);
    let g = rect(0, 0, W, H, c.lg([[0, '#ffe58a'], [0.4, '#f0b92a'], [0.7, '#ffe27a'], [1, '#d99a14']], 0, 0, 1, 1));
    for (let i = 0; i < 40; i++) { const x = R() * W, y = R() * H, r = 6 + R() * 20; g += `<path d="${starD(5 + Math.floor(R() * 3), x, y, r, r * 0.5, R() * 90)}" fill="${R() > 0.5 ? '#fff4b0' : '#c88a12'}" opacity=".18"/>`; }
    return g + c.grain(W, H, 0.3, 0.5, '0.5 0.35 0.05');
  },

  suit(c, s, o = {}) {
    const P = c.pal, d = shapeOf(s);
    const col = { H: P.red, D: P.red, S: P.blue, C: P.grn }[s];
    let g = path(d, col, P.k, o.small ? 7 : 4.2);
    if (!o.small) {
      const cid = c.clipPath(d);
      let h = ''; for (let i = -9; i < 10; i++) h += line(i * 7 - 10, 50, i * 7 + 30, -50, P.k, 1, 'opacity=".55"');
      g += `<g clip-path="url(#${cid})">${h}${path('M-60,-60H-8L-20,60H-60Z', P.yel, 'none', 0, 'opacity=".5"')}</g>` + path(d, 'none', P.k, 4.2);
      g += circ(0, -2, 8, P.yel, P.k, 2.4);
    }
    return g;
  },
  index(c, rank, s) {
    const P = c.pal, col = RED(s) ? P.red : P.blk;
    return text(24, 51, rank, rank === '10' ? 28 : 34, col, { font: FONT_SERIF, w: 900, ls: rank === '10' ? -2 : 0, halo: P.k, haloW: 5, maxW: 21, minK: 0.7 }) + text(24, 51, rank, rank === '10' ? 28 : 34, col, { font: FONT_SERIF, w: 900, ls: rank === '10' ? -2 : 0, maxW: 21, minK: 0.7 }) + grp(this.suit(c, s, { small: true }), 'translate(24 77) scale(.26)');
  },

  panel(c, s, Q) {
    const P = c.pal;
    return rect(Q.x, Q.y, Q.w, Q.h, P.panel, P.k, 3.4) + rect(Q.x + 5, Q.y + 5, Q.w - 10, Q.h - 10, 'none', P.k, 1);
  },
  court(c, rank, s) {
    const P = c.pal, k = P.k, rob = RED(s) ? P.red : P.blue, rob2 = RED(s) ? P.blue : P.red;
    let g = '';
    const hatch = (d, op = 0.5) => path(d, c.pat(5, 5, `<path d="M0,5L5,0" stroke="${k}" stroke-width="1"/>`), 'none', 0, `opacity="${op}"`);
    const body = 'M10,119L18,92Q40,80 60,78L86,78Q108,80 128,92L136,119Z';
    g += path(body, rob, k, 3.4) + hatch(body, 0.35) + path('M60,78L73,102L86,78', P.yel, k, 2.4) + path('M24,100C50,112 96,112 122,100', 'none', P.yel, 5) + path('M24,100C50,112 96,112 122,100', 'none', k, 1);
    g += path('M73,102V119M46,92L52,119M100,92L94,119', 'none', k, 1.8) + path(body, 'none', k, 3.4);
    g += `<g transform="translate(18 100)">${path('M0,0C-6,-6 -2,-14 6,-12L10,2Z', P.flesh, k, 2)}</g>`;
    const head = 'M59,46C59,32 66,27 73,27C80,27 87,32 87,46C87,60 80,70 73,70C66,70 59,60 59,46Z';
    g += path('M65,68L65,80L81,80L81,68Z', P.flesh, k, 2.4) + path(head, P.flesh, k, 3) + circ(67, 47, 2, k) + circ(79, 47, 2, k) + path('M73,50L71,58L75,58', 'none', k, 1.8) + path('M68,62Q73,65 78,62', 'none', P.red, 2.4) + path('M62,43Q67,40 70,43M76,43Q80,40 84,43', 'none', k, 2);
    if (rank === 'K') {
      g += path('M57,38L52,10L64,24L73,4L82,24L94,10L89,38Z', P.yel, k, 3.2) + path('M57,38H89', 'none', k, 2) + circ(73, 22, 3, P.red, k, 1.6) + circ(64, 30, 2, P.blue, k, 1.2) + circ(82, 30, 2, P.blue, k, 1.2);
      g += path('M60,58C56,80 66,92 73,94C80,92 90,80 86,58C82,68 78,72 73,72C68,72 64,68 60,58Z', '#f2f2ea', k, 2.4) + hatch('M60,58C56,80 66,92 73,94C80,92 90,80 86,58C82,68 78,72 73,72C68,72 64,68 60,58Z', 0.35);
      g += line(122, 119, 122, 44, k, 6) + line(122, 119, 122, 44, P.yel, 2.6) + circ(122, 38, 7, P.yel, k, 2.6) + path('M122,28V48M112,38H132', 'none', k, 1.6);
    } else if (rank === 'Q') {
      g += path('M52,50C46,28 58,16 73,16C88,16 100,28 94,50C98,64 104,84 110,98L88,84L58,84L36,98C42,84 48,64 52,50Z', P.yel, k, 3) + hatch('M52,50C46,28 58,16 73,16C88,16 100,28 94,50', 0.5);
      g += path(head, P.flesh, k, 3) + circ(67, 47, 2, k) + circ(79, 47, 2, k) + path('M73,50L71,58L75,58', 'none', k, 1.8) + path('M68,62Q73,65 78,62', 'none', P.red, 2.4) + path('M62,43Q67,40 70,43M76,43Q80,40 84,43', 'none', k, 2);
      g += path('M56,28L54,12L65,20L73,6L81,20L92,12L90,28Z', P.red, k, 2.8) + circ(73, 18, 2.6, P.yel, k, 1.4);
      g += path('M112,78C124,80 126,92 122,100C116,98 110,90 112,78Z', P.red, k, 2) + line(118, 100, 118, 119, P.grn, 3);
    } else {
      g += path('M50,40C50,24 60,14 76,16C90,16 96,26 96,40Z', P.grn, k, 3) + path('M46,42H98', 'none', k, 3) + path('M90,26C104,8 124,10 128,24C116,18 108,24 98,34Z', P.red, k, 2.6) + path('M96,32C108,20 118,18 124,22', 'none', k, 1.2);
      g += path('M60,60C56,76 50,86 44,92M86,60C90,76 96,86 102,92', 'none', '#4a2a14', 5) + path('M60,60C56,76 50,86 44,92M86,60C90,76 96,86 102,92', 'none', k, 1);
      g += line(28, 119, 38, 40, k, 5) + line(28, 119, 38, 40, P.yel, 2) + path('M38,28L32,44H44Z', P.red, k, 2);
    }
    return g;
  },
  divider(c, s, Q) {
    const P = c.pal;
    return line(Q.x + 3, 175, Q.x + Q.w - 3, 175, P.k, 3) + circ(125, 175, 16, P.panel, P.k, 3) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.2)');
  },
  ace(c, s) {
    const P = c.pal;
    let g = circ(125, 175, 92, P.panel, P.k, 4) + circ(125, 175, 82, 'none', P.k, 1.4);
    for (let i = 0; i < 24; i++) { const a = i * 15; g += line(125 + Math.cos(rad(a)) * 82, 175 + Math.sin(rad(a)) * 82, 125 + Math.cos(rad(a)) * 92, 175 + Math.sin(rad(a)) * 92, P.k, 2); }
    g += grp(this.suit(c, s, { big: true }), 'translate(125 177) scale(1.0)');
    return g;
  },

  back(c) {
    const P = c.pal;
    let g = this.face(c);
    const lat = c.pat(30, 30, `<rect width="30" height="30" fill="${P.blue}"/><path d="M15,0L30,15L15,30L0,15Z" fill="${P.bg === '#efe2bc' ? '#f3e8c8' : '#ffe27a'}" stroke="${P.k}" stroke-width="2"/><circle cx="15" cy="15" r="4" fill="${P.red}" stroke="${P.k}" stroke-width="1.2"/>`, 'translate(10 10)');
    g += rect(22, 22, 206, 306, lat, P.k, 3);
    g += rect(22, 22, 206, 306, 'none', P.k, 5);
    g += path('M125,95L190,175L125,255L60,175Z', P.red, P.k, 4) + path('M125,108L176,175L125,242L74,175Z', 'none', P.yel, 2.4);
    let q = ''; for (let i = 0; i < 4; i++) q += `<g transform="rotate(${i * 90})">${path('M0,-8C-12,-14 -10,-30 0,-34C10,-30 12,-14 0,-8Z', P.yel, P.k, 2.4)}</g>`;
    g += `<g transform="translate(125 175)">${c.x ? fx.spin(c, q, { dur: 30 }) : q}${circ(0, 0, 8, P.blue, P.k, 2.4)}</g>`;
    return g;
  },

  fx(c, kind) {
    return fx.sheen(c, { color: '#fffbe0', op: 0.8, w: 60, dur: 3.4, blend: 'overlay' }) + fx.sparkles(c, { n: 12, color: '#fff7c0', size: 6, dur: 2, area: [10, 10, 240, 340] }) + fx.aura(c, { color: '#ffd04a', w: 5 });
  },
};
