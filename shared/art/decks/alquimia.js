// Opus Magnum — alquimia en tinta sepia sobre papel envejecido.
import { W, H, path, circ, ell, rect, line, grp, at, text, shapeOf, SUIT_KEY, RED, fx, leafD, starD, ring, f1, rad, rng, poly, FONT_SERIF } from './kit.js';

// símbolos alquímicos simples centrados en (0,0), radio ≈ 10
const SYM = {
  fire: (k, w) => path('M0,-10L9,6H-9Z', 'none', k, w),
  water: (k, w) => path('M0,10L9,-6H-9Z', 'none', k, w),
  air: (k, w) => path('M0,-10L9,6H-9Z', 'none', k, w) + line(-6, 0, 6, 0, k, w),
  earth: (k, w) => path('M0,10L9,-6H-9Z', 'none', k, w) + line(-6, 0, 6, 0, k, w),
  sun: (k, w) => circ(0, 0, 8, 'none', k, w) + circ(0, 0, 1.6, k),
  moon: (k, w) => path('M3,-9A9,9 0 1 0 3,9A6.5,6.5 0 1 1 3,-9Z', 'none', k, w),
  mercury: (k, w) => circ(0, -2, 5, 'none', k, w) + path('M-5,-11A6,6 0 0 0 5,-11M0,3V10M-4,7H4', 'none', k, w),
  sulfur: (k, w) => path('M0,-10L8,0H-8Z', 'none', k, w) + line(0, 0, 0, 10, k, w) + line(-4, 6, 4, 6, k, w),
  salt: (k, w) => circ(0, 0, 8, 'none', k, w) + line(-8, 0, 8, 0, k, w),
};
const SYMS = Object.keys(SYM);

export default {
  id: 'alquimia',
  pal: (x) => x
    ? { bg: '#1b0d0a', ink: '#f5c65a', ink2: '#ffdf8a', red: '#ff6a3d', blk: '#f7d98a', panel: '#220f0b', line: '#f5c65a', paper: '#2a130d', hatch: '#f5c65a' }
    : { bg: '#e6d2a0', ink: '#3a2312', ink2: '#5a3a1e', red: '#8a2a1a', blk: '#3a2312', panel: '#efdfb4', line: '#3a2312', paper: '#e6d2a0', hatch: '#3a2312' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, c.x ? c.rg([[0, '#3a1a10'], [1, '#150806']], 0.5, 0.45, 0.8) : c.rg([[0, '#f2e4bb'], [0.75, '#e2cc98'], [1, '#bf9f68']], 0.5, 0.45, 0.8));
    g += c.grain(W, H, c.x ? 0.2 : 0.4, 0.6, c.x ? '0.1 0.05 0.03' : '0.35 0.22 0.1');
    g += rect(9, 9, 232, 332, 'none', P.ink, 1.8) + rect(13, 13, 224, 324, 'none', P.ink, 0.6);
    const R = rng(11);
    for (let i = 0; i < 4; i++) { const [x, y] = [[24, 328], [226, 328], [24, 22], [226, 22]][i]; g += at(x, y, SYM[SYMS[(i * 2) % 9]](P.ink, 1.2), 0.7); }
    g += at(125, 25, SYM.sun(P.ink, 1.2), 0.6) + at(125, 326, SYM.moon(P.ink, 1.2), 0.6);
    return g;
  },

  suit(c, s, o = {}) {
    const P = c.pal, d = shapeOf(s), col = RED(s) ? P.red : P.ink;
    const hatch = c.pat(3.4, 3.4, `<path d="M0,3.4L3.4,0" stroke="${col}" stroke-width=".9"/>`);
    let g = path(d, c.x ? c.rg([[0, '#fff0b0', 0.9], [1, col, 0.8]], 0.4, 0.35, 0.8) : (o.small ? col : P.paper), col, o.small ? 4 : 2.8);
    if (!o.small) {
      g += path(d, hatch, 'none', 0, 'opacity=".85"');
      g += path(d, 'none', col, 1, 'transform="scale(.72)" opacity=".8"');
      g += path('M-28,-16Q-20,-28 -8,-30', 'none', c.x ? '#fff' : P.paper, 3.4, 'opacity=".9"');
    }
    return g;
  },

  court(c, rank, s) {
    const P = c.pal, k = P.ink, red = RED(s) ? P.red : P.ink2;
    const hatch = c.pat(3.2, 3.2, `<path d="M0,3.2L3.2,0" stroke="${k}" stroke-width=".8"/>`);
    let g = '';
    // sol/luna detrás con rayos
    g += rank === 'Q' ? path('M73,8A26,26 0 1 0 73,60A19,19 0 1 1 73,8Z', 'none', k, 1.2, 'opacity=".55"') : circ(73, 34, 28, 'none', k, 1, 'opacity=".5"');
    g += ring(73, 34, 16, 34, (x, y, a) => line(73 + (x - 73) * 0.86, 34 + (y - 34) * 0.86, x, y, k, 0.8, 'opacity=".5"'));
    // cuerpo con hachurado
    const body = 'M16,119L22,96Q40,82 60,80L86,80Q106,82 124,96L130,119Z';
    g += path(body, P.paper, k, 1.8) + path(body, hatch, 'none', 0, 'opacity=".5"') + path('M60,80L73,104L86,80', P.paper, k, 1.4);
    g += path('M73,104V119M44,92L50,119M102,92L96,119', 'none', k, 1) + path('M28,100C46,108 100,108 118,100', 'none', red, 2.4);
    // cabeza
    const head = 'M60,46C60,34 66,30 73,30C80,30 86,34 86,46C86,58 80,68 73,68C66,68 60,58 60,46Z';
    g += path(head, P.paper, k, 1.8) + path('M60,48C64,40 72,40 73,34C78,40 84,42 86,48C84,38 80,32 73,30C66,32 62,38 60,48Z', hatch, 'none', 0, 'opacity=".6"');
    g += path('M66,48Q69,46 72,48M75,48Q78,46 81,48', 'none', k, 1.2) + circ(69, 50, 1.2, k) + circ(78, 50, 1.2, k) + path('M70,60Q73,62 76,60', 'none', k, 1.2);
    if (rank === 'K') {
      g += path('M58,36L54,14L64,24L73,8L82,24L92,14L88,36Z', P.paper, k, 1.8) + path('M58,36H88', 'none', k, 1.2) + circ(73, 28, 2.6, red, k, 1);
      g += path('M62,58C60,74 68,86 73,88C78,86 86,74 84,58C80,68 77,70 73,70C69,70 66,68 62,58Z', hatch, k, 1.4);
      g += line(122, 119, 122, 40, k, 2.6) + circ(122, 34, 7, 'none', red, 2) + line(122, 27, 122, 41, red, 1.4) + line(115, 34, 129, 34, red, 1.4);
    } else if (rank === 'Q') {
      g += path('M56,52C50,28 62,16 73,16C84,16 96,28 90,52C92,68 98,84 106,98L84,82L62,82L40,98C48,84 54,68 56,52Z', hatch, k, 1.6) + path(head, P.paper, k, 1.8) + path('M66,48Q69,46 72,48M75,48Q78,46 81,48', 'none', k, 1.2) + circ(69, 50, 1.2, k) + circ(78, 50, 1.2, k) + path('M70,60Q73,62 76,60', 'none', red, 1.6);
      g += path('M60,28L58,12L67,19L73,6L79,19L88,12L86,28Z', P.paper, k, 1.6) + circ(73, 20, 2.2, red, k, 0.8);
      g += line(30, 119, 30, 62, k, 2) + path('M30,62C22,56 24,46 30,42C36,46 38,56 30,62Z', red, k, 1.4) + path('M30,56V46', 'none', k, 0.8);
    } else {
      g += path('M56,44C54,28 62,12 76,6C74,16 80,22 90,26C92,34 90,40 88,44Z', P.paper, k, 1.8) + path('M56,44C54,28 62,12 76,6C74,16 80,22 90,26C92,34 90,40 88,44Z', hatch, 'none', 0, 'opacity=".6"');
      g += path('M96,100C96,92 104,86 112,86L124,86C124,92 120,100 112,106Z', 'none', 'none') + path('M110,100V84M104,84H118', 'none', k, 1.6) + path('M104,84C102,70 106,64 111,64C116,64 120,70 118,84Z', red, k, 1.4) + path('M107,70Q111,66 115,70', 'none', P.paper, 1.4);
      g += line(26, 119, 36, 50, k, 2) + circ(37, 46, 5, 'none', k, 1.6);
    }
    return g;
  },

  divider(c, s, Q) {
    const P = c.pal;
    return line(Q.x + 3, 175, Q.x + Q.w - 3, 175, P.ink, 1.2) + circ(125, 175, 15, P.panel, P.ink, 1.4) + circ(125, 175, 12, 'none', P.ink, 0.5) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.2)');
  },
  ace(c, s) {
    const P = c.pal;
    let g = circ(125, 175, 92, 'none', P.ink, 1.6) + circ(125, 175, 86, 'none', P.ink, 0.6) + circ(125, 175, 58, 'none', P.ink, 1);
    g += ring(125, 175, 9, 72, (x, y, a, i) => at(x, y, SYM[SYMS[i]](P.ink, 1.3), 0.95));
    g += ring(125, 175, 36, 89, (x, y, a) => line(125 + (x - 125) * 0.97, 175 + (y - 175) * 0.97, x, y, P.ink, 0.8));
    g += path(starD(3, 125, 175, 56, 28, -90), 'none', P.ink, 0.8, 'opacity=".5"') + path(starD(3, 125, 175, 56, 28, 90), 'none', P.ink, 0.8, 'opacity=".5"');
    g += grp(this.suit(c, s, { big: true }), 'translate(125 175) scale(.82)');
    return g;
  },

  back(c) {
    const P = c.pal;
    let g = this.face(c);
    g = g.replace(/<g transform="translate[^>]*><circle[^>]*\/>.{0,400}?<\/g>/g, (m) => m);
    // ouroboros
    const R = 78, cx = 125, cy = 175;
    let oro = circ(cx, cy, R, 'none', P.ink, 14, 'opacity=".12"') + circ(cx, cy, R + 7, 'none', P.ink, 1.6) + circ(cx, cy, R - 7, 'none', P.ink, 1.6);
    for (let i = 0; i < 40; i++) { const a = i * 9; oro += path(`M${f1(cx + Math.cos(rad(a)) * (R - 7))},${f1(cy + Math.sin(rad(a)) * (R - 7))}Q${f1(cx + Math.cos(rad(a + 5)) * R)},${f1(cy + Math.sin(rad(a + 5)) * R)} ${f1(cx + Math.cos(rad(a + 9)) * (R + 7))},${f1(cy + Math.sin(rad(a + 9)) * (R + 7))}`, 'none', P.ink, 0.9); }
    oro += path(`M${cx + R + 10},${cy - 10}L${cx + R + 24},${cy - 4}L${cx + R + 10},${cy + 8}Z`, P.red, P.ink, 1.4) + path(`M${cx + R + 7},${cy - 14}L${cx + R - 4},${cy - 22}M${cx + R + 8},${cy + 12}L${cx + R - 2},${cy + 20}`, 'none', P.ink, 1.2) + circ(cx + R + 12, cy - 2, 1.6, P.ink);
    g += c.x ? fx.spin(c, `<g transform="translate(${-cx} ${-cy})">${oro}</g>`, { dur: 60, cx, cy }) : oro;
    // hexagrama + sol/luna
    g += path(starD(3, cx, cy, 58, 29, -90), 'none', P.ink, 1.8) + path(starD(3, cx, cy, 58, 29, 90), 'none', P.ink, 1.8) + circ(cx, cy, 20, P.panel, P.ink, 1.6);
    g += c.x ? fx.pulse(c, c.glow(cx, cy, 36, '#ff6a3d', 0.9), { dur: 2.2 }) : '';
    g += at(cx, cy, SYM.sun(P.red, 2.2), 1.5);
    g += at(cx, 128, SYM.fire(P.ink, 1.6), 1) + at(cx, 222, SYM.water(P.ink, 1.6), 1) + at(88, 195, SYM.earth(P.ink, 1.6), 1) + at(162, 195, SYM.air(P.ink, 1.6), 1);
    g += text(cx, 66, 'SOLVE', 12, P.ink, { ls: 8, maxW: 128 }) + text(cx, 292, 'COAGVLA', 12, P.ink, { ls: 8, maxW: 128 });
    return g;
  },

  fx(c, kind) {
    return fx.aura(c, { color: '#ff8a3d', w: 5 }) + fx.drift(c, { n: 16, color: '#ffd96a', r: 2.2, dy: -90, dx: 10, dur: 4.5, shape: 'star' }) + fx.sheen(c, { color: '#ffe9a0', op: 0.4, w: 60, blend: 'screen' });
  },
};
