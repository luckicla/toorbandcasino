// Firmamento Errante — palos y reyes hechos de constelaciones sobre noche profunda.
import { W, H, path, circ, ell, rect, line, grp, at, text, shapeOf, SUIT_KEY, FLAT, RED, fx, star4, starD, ring, f1, rad, rng, poly, FONT_SERIF } from './kit.js';

const star = (x, y, r, col) => path(star4(x, y, r, 0.22), col) + circ(x, y, r * 0.22, '#fff');
// dibuja un polígono como constelación: líneas finas y estrellas en vértices
function constel(pts, col, r = 2.6, closed = true) {
  let g = path(poly(pts, closed), 'none', col, 1.1, 'opacity=".75"');
  for (const [x, y] of pts) g += star(x, y, r * 1.9, col);
  return g;
}

export default {
  id: 'cosmica',
  pal: (x) => ({ bg: '#070a22', red: x ? '#ff8296' : '#ff7a8c', blk: x ? '#bfe4ff' : '#bcd9ff', line: x ? '#d8b8ff' : '#7f93d6', panel: '#0a0e2e', ink: '#bcd9ff', gold: '#ffd98a' }),

  face(c) {
    let g = rect(0, 0, W, H, c.lg([[0, '#04061a'], [0.55, '#0d1240'], [1, '#1d0f44']], 0, 0, 0.6, 1));
    if (c.x) g += this.nebula(c, 0);
    else g += c.glow(60, 280, 110, '#6a3dd0', 0.22) + c.glow(200, 70, 90, '#2a6ad0', 0.2);
    const R = rng(5);
    for (let i = 0; i < 70; i++) g += circ(R() * W, R() * H, 0.3 + R() * 0.9, '#fff', 'none', 0, `opacity="${f1(0.2 + R() * 0.6)}"`);
    g += rect(8, 8, 234, 334, 'none', this.pal ? c.pal.line : '#7f93d6', 1.2, 'opacity=".8"') + rect(12, 12, 226, 326, 'none', c.pal.line, 0.5, 'opacity=".6"');
    return g;
  },
  nebula(c, ph) {
    const cls = c.anim('from{transform:translate(-14px,-8px) scale(1)}to{transform:translate(14px,10px) scale(1.15)}', { dur: 9 });
    const cls2 = c.anim('from{transform:translate(12px,10px) scale(1.1)}to{transform:translate(-12px,-12px) scale(.95)}', { dur: 11 });
    const f = c.blur(18);
    return `<g filter="url(#${f})" opacity=".75"><ellipse class="${cls}" cx="70" cy="110" rx="90" ry="60" fill="#d83ab0"/><ellipse class="${cls2}" cx="190" cy="250" rx="90" ry="70" fill="#1fb6c8"/><ellipse class="${cls}" cx="170" cy="60" rx="60" ry="40" fill="#5a3df0"/></g>`;
  },

  suit(c, s, o = {}) {
    const P = c.pal, col = RED(s) ? P.red : P.blk, key = SUIT_KEY[s], d = shapeOf(s);
    let g = path(d, c.rg([[0, col, 0.75], [1, col, 0.3]], 0.5, 0.45, 0.7), col, o.small ? 4.5 : 1.6, `opacity="${o.small ? 1 : 0.95}"`);
    if (!o.small) g += constel(FLAT[key].map(([x, y]) => [x * 0.92, y * 0.92]), col, 2.4);
    return g;
  },

  court(c, rank, s) {
    const P = c.pal, col = RED(s) ? '#ffa0b0' : '#cfe6ff', gold = P.gold;
    let g = c.glow(73, 52, 60, RED(s) ? '#ff4a7a' : '#4a7aff', 0.4);
    // busto: cabeza (rombo estelar) + hombros
    g += constel([[22, 119], [28, 92], [50, 80], [96, 80], [118, 92], [124, 119]], col, 2.2, false);
    g += constel([[60, 48], [66, 36], [80, 36], [86, 48], [80, 64], [66, 64]], col, 2.2);
    g += path('M64,48H82M73,38V64', 'none', col, 0.6, 'opacity=".5"') + star(68, 49, 3.4, '#fff') + star(79, 49, 3.4, '#fff');
    g += constel([[50, 80], [73, 100], [96, 80]], col, 2, false) + path('M73,100V119', 'none', col, 0.9, 'opacity=".7"');
    if (rank === 'K') {
      g += constel([[58, 34], [56, 14], [65, 24], [73, 8], [81, 24], [90, 14], [88, 34]], gold, 2.4);
      g += path('M66,64L73,84L80,64', 'none', col, 1, 'opacity=".7"') + constel([[122, 119], [122, 50]], gold, 2, false) + star(122, 44, 8, gold);
    } else if (rank === 'Q') {
      g += constel([[58, 34], [60, 18], [73, 26], [86, 18], [88, 34]], gold, 2.4);
      g += path('M52,50C44,70 40,90 36,110M94,50C102,70 106,90 110,110', 'none', col, 0.9, 'opacity=".6"') + path('M120,30A14,14 0 1 0 120,58A10,10 0 1 1 120,30Z', gold, 'none', 0, 'opacity=".9"');
    } else {
      g += constel([[56, 38], [66, 20], [74, 6], [88, 40]], gold, 2.4, false) + path('M56,38L88,40', 'none', gold, 1.1);
      g += constel([[28, 119], [34, 56]], col, 2, false) + path(starD(5, 34, 50, 10, 4), gold, 'none', 0, 'opacity=".95"');
    }
    for (const [x, y] of [[20, 24], [124, 30], [112, 10], [30, 50]]) g += star(x, y, 3, '#fff');
    return g;
  },
  divider(c, s, Q) {
    const P = c.pal;
    return line(Q.x + 3, 175, Q.x + Q.w - 3, 175, P.line, 1) + circ(125, 175, 15, P.panel, P.line, 1.4) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.2)');
  },
  panel(c, s, Q) { return rect(Q.x, Q.y, Q.w, Q.h, 'rgba(8,10,40,.65)', c.pal.line, 1.2) + rect(Q.x + 3, Q.y + 3, Q.w - 6, Q.h - 6, 'none', c.pal.line, 0.5); },

  ace(c, s) {
    const P = c.pal;
    let g = '';
    for (const r of [96, 78, 60]) g += circ(125, 175, r, 'none', P.line, 0.7, 'stroke-dasharray="2 4" opacity=".7"');
    g += ring(125, 175, 12, 96, (x, y, a, i) => star(x, y, i % 3 ? 3 : 5, i % 2 ? '#fff' : P.gold));
    g += grp(this.suit(c, s, { big: true }), 'translate(125 175) scale(1.15)');
    return g;
  },

  back(c) {
    const P = c.pal;
    let g = this.face(c, 'S', 'A');
    const cx = 125, cy = 175;
    for (const [r, n, col] of [[84, 3, '#7fd8ff'], [64, 2, '#ffd98a'], [44, 1, '#ff9ab0']]) {
      let orbit = circ(cx, cy, r, 'none', P.line, 0.9, 'stroke-dasharray="3 3"');
      for (let i = 0; i < n; i++) { const a = rad(i * (360 / n) + r); orbit += circ(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3.6, col) + circ(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 7, 'none', col, 0.6, 'opacity=".5"'); }
      g += c.x ? fx.spin(c, `<g transform="translate(${-cx} ${-cy})">${orbit}</g>`, { dur: 40 + r, cx, cy, dir: r % 2 ? 1 : -1 }) : orbit;
    }
    // ticks tipo astrolabio
    g += circ(cx, cy, 104, 'none', P.line, 1) + ring(cx, cy, 72, 104, (x, y, a, i) => line(cx + (x - cx) * 0.96, cy + (y - cy) * 0.96, x, y, P.line, i % 6 ? 0.6 : 1.4));
    // sol central
    g += c.glow(cx, cy, 34, '#ffd98a', 0.8) + path(star4(cx, cy, 24, 0.2), '#ffe9b0') + circ(cx, cy, 6, '#fff');
    // constelaciones en las esquinas
    g += constel([[30, 40], [48, 54], [64, 36], [80, 58]], '#9fd8ff', 2.4, false) + constel([[170, 296], [190, 310], [210, 292], [222, 312]], '#ffb0c0', 2.4, false);
    g += constel([[28, 300], [44, 288], [40, 314]], '#ffd98a', 2.4) + constel([[186, 40], [208, 50], [200, 70], [182, 62]], '#c0a0ff', 2.4);
    return g;
  },

  fx(c, kind) {
    const f = c.nid();
    const shoot = c.anim('0%{opacity:0;transform:translate(0,0)}12%{opacity:1}35%,100%{opacity:0;transform:translate(-160px,120px)}', { dur: 4.5, dir: 'normal', box: false });
    return `<g clip-path="url(#${c.cardClip})"><g class="${shoot}" transform="translate(230 30)"><path d="M0,0L40,-30" stroke="${c.lgu([[0, '#fff', 0], [1, '#fff', 0.9]], 40, -30, 0, 0)}" stroke-width="2.4" stroke-linecap="round"/><circle r="2.4" fill="#fff"/></g></g>`
      + fx.sparkles(c, { n: 16, color: '#fff', size: 5, dur: 2.2, area: [10, 10, 240, 340] }) + fx.aura(c, { color: '#a58bff', w: 5 }) + fx.holo(c, { op: 0.18, blend: 'screen', hues: ['#ff4ad0', '#4ad0ff', '#7a4aff', '#ff4ad0'] });
  },
};
