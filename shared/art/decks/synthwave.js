// Medianoche Synthwave — neón, rejilla y sol poniente en una autopista de 1986.
import { W, H, path, circ, ell, rect, line, grp, at, polyg, text, shapeOf, SUIT_KEY, RED, fx, leafD, starD, ring, f1, rad, rng, FONT_SANS } from './kit.js';

const neonF = (c) => c._nb || (c._nb = c.blur(2.6));
// tubo de neón: halo borroso + trazo nítido + núcleo blanco
const neon = (c, d, col, w = 3, ex = '', core = true) => `<g ${ex}><path d="${d}" fill="none" stroke="${col}" stroke-width="${w * 2}" filter="url(#${neonF(c)})" opacity=".85" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>${core ? `<path d="${d}" fill="none" stroke="#fff" stroke-width="${f1(w * 0.3)}" stroke-linejoin="round" stroke-linecap="round" opacity=".85"/>` : ''}</g>`;
const rectD = (x, y, w, h) => `M${x},${y}H${x + w}V${y + h}H${x}Z`;

export default {
  id: 'synthwave',
  pal: (x) => x
    ? { bg: '#0a0220', red: '#ff6ad8', blk: '#6af8ff', pink: '#ff2ab8', cyan: '#2af0ff', sun1: '#ffe03a', sun2: '#ff2a8a', panel: '#0c0326', line: '#ff2ab8', dark: '#0a0220', violet: '#8a3aff' }
    : { bg: '#14042c', red: '#ff5ac8', blk: '#5af2ff', pink: '#ff3fc0', cyan: '#35f2ff', sun1: '#ffd23a', sun2: '#ff3a8a', panel: '#150532', line: '#ff3fc0', dark: '#10031e', violet: '#7a3aff' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, c.lg([[0, '#0d0222'], [0.55, '#2a0a52'], [1, '#5a0a6a']], 0, 0, 0, 1));
    // sol rayado asomando al fondo y rejilla en perspectiva
    const sun = c.lg([[0, P.sun1], [1, P.sun2]], 0, 0, 0, 1);
    let bars = ''; for (let i = 0; i < 6; i++) bars += rect(0, 276 + i * 11, W, 2 + i * 1.4, '#2a0a52');
    g += `<g opacity=".55"><circle cx="125" cy="300" r="80" fill="${sun}"/>${bars}</g>` + rect(0, 300, W, 50, '#14042c', 'none', 0, 'opacity=".9"');
    let grid = ''; for (let i = -9; i <= 9; i++) grid += line(125 + i * 6, 300, 125 + i * 34, 350, P.pink, 0.8, 'opacity=".55"'); for (let j = 0; j < 6; j++) grid += line(0, 304 + j * j * 1.6 + j * 2, W, 304 + j * j * 1.6 + j * 2, P.pink, 0.8, 'opacity=".55"');
    const gcls = c.x ? c.anim('from{transform:translateY(0)}to{transform:translateY(10px)}', { dur: 1, ease: 'linear', dir: 'normal', box: false }) : '';
    g += `<g clip-path="url(#${c.clipRect(0, 300, W, 50)})"><g${gcls ? ` class="${gcls}"` : ''}>${grid}</g></g>`;
    g += line(0, 300, W, 300, P.cyan, 1.4, 'opacity=".8"');
    const R = rng(3);
    for (let i = 0; i < 26; i++) g += circ(R() * W, R() * 240, 0.4 + R() * 0.8, '#fff', 'none', 0, `opacity="${f1(0.3 + R() * 0.6)}"`);
    g += neon(c, rectD(7, 7, 236, 336), P.cyan, 2.2) + neon(c, rectD(12, 12, 226, 326), P.pink, 1.2, '', false);
    return g;
  },

  suit(c, s, o = {}) {
    const P = c.pal, d = shapeOf(s), col = RED(s) ? P.pink : P.cyan;
    if (o.small) return path(d, P.dark, col, 7);
    const chrome = c.x ? c.lg([[0, '#ffffff'], [0.45, col], [0.5, '#2a0a52'], [0.55, '#ff2a8a'], [1, '#ffffff']], 0, 0, 0, 1) : col;
    let g = path(d, P.dark, 'none', 0) + path(d, c.rg([[0, col, 0.35], [1, col, 0]], 0.5, 0.5, 0.6), 'none', 0);
    if (c.x) {
      const cls = c.anim('0%{transform:translate(-2.6px,0)}50%{transform:translate(2.6px,0)}100%{transform:translate(-1px,0)}', { dur: 1.6 });
      g += `<g class="${cls}" opacity=".6" style="mix-blend-mode:screen">${path(d, 'none', '#ff2a5a', 2.6)}</g><g class="${cls}" opacity=".6" style="mix-blend-mode:screen;animation-direction:alternate-reverse">${path(d, 'none', '#2affff', 2.6)}</g>`;
      g += `<path d="${d}" fill="none" stroke="${col}" stroke-width="8" filter="url(#${neonF(c)})" opacity=".9"/>` + path(d, 'none', chrome, 4);
    } else g += neon(c, d, col, 3.4);
    g += neon(c, d, col, 1.2, 'transform="scale(.7)" opacity=".5"', false);
    return g;
  },
  index(c, rank, s) {
    const P = c.pal, col = RED(s) ? P.red : P.blk, fs = rank === '10' ? 28 : 34;
    return `<g filter="url(#${neonF(c)})" opacity=".8">${text(24, 51, rank, fs, col, { font: FANS, w: 900, ls: rank === '10' ? -2 : 0 })}</g>` + text(24, 51, rank, fs, col, { font: FANS, w: 900, ls: rank === '10' ? -2 : 0, halo: P.dark, haloW: 2 }) + grp(this.suit(c, s, { small: true }), 'translate(24 77) scale(.26)');
  },

  panel(c, s, Q) {
    const P = c.pal;
    let g = rect(Q.x, Q.y, Q.w, Q.h, P.dark);
    const sun = c.lg([[0, P.sun1], [1, P.sun2]], 0, 0, 0, 1);
    for (const cy of [112, 238]) { let bars = ''; for (let i = 0; i < 5; i++) bars += rect(80, cy + 6 + i * 8, 90, 1.6 + i * 1.2, P.dark); g += `<g opacity=".85">${circ(125, cy, 40, sun)}${bars}</g>`; }
    g += neon(c, rectD(Q.x, Q.y, Q.w, Q.h), RED(s) ? P.pink : P.cyan, 2);
    return g;
  },
  court(c, rank, s) {
    const P = c.pal, k = P.dark, main = RED(s) ? P.pink : P.cyan, alt = RED(s) ? P.cyan : P.pink;
    let g = '';
    const body = 'M8,119L18,92L44,82L60,80L86,80L102,82L128,92L138,119Z';
    g += path(body, k, 'none', 0) + neon(c, body, main, 2.4) + neon(c, 'M60,80L73,106L86,80M73,106V119', alt, 1.6, '', false) + path('M20,92L36,119M126,92L110,119', 'none', alt, 2.4, 'opacity=".8"');
    g += neon(c, 'M18,92C20,84 30,80 44,82M128,92C126,84 116,80 102,82', alt, 2.4, '', false);
    const head = 'M60,46C60,34 66,29 73,29C80,29 86,34 86,46C86,58 80,68 73,68C66,68 60,58 60,46Z';
    g += path('M66,66L66,80L80,80L80,66Z', k, 'none', 0) + path(head, '#2a0a4a', 'none', 0) + neon(c, head, main, 2);
    const shades = (y, w) => `<path d="M${73 - w},${y}H${73 + w}L${73 + w - 3},${y + 7}H${73 + 3}L73,${y + 4}L${73 - 3},${y + 7}H${73 - w + 3}Z" fill="${c.lg([[0, '#fff'], [0.5, alt], [1, '#7a2aff']], 0, 0, 0, 1)}" stroke="#fff" stroke-width=".8"/>`;
    if (rank === 'K') {
      g += neon(c, 'M58,40L60,26L86,26L88,40', alt, 2.4, '', false) + path('M58,40L60,26L86,26L88,40Z', '#0d0222', 'none', 0) + shades(44, 12) + neon(c, 'M66,60Q73,63 80,60', main, 1.6, '', false);
      g += neon(c, 'M38,82L30,100M108,82L116,100', main, 2, '', false) + line(124, 119, 124, 56, main, 2);
    } else if (rank === 'Q') {
      g += path('M56,44C34,40 30,10 52,8C56,-2 90,-2 94,8C116,10 112,40 90,44C84,34 62,34 56,44Z', '#2a0a4a', 'none', 0) + neon(c, 'M56,44C34,40 30,10 52,8C56,-2 90,-2 94,8C116,10 112,40 90,44', alt, 2.4) + shades(46, 13) + neon(c, 'M66,60Q73,64 80,60', main, 1.6, '', false);
      g += circ(54, 62, 5, 'none', alt, 1.8) + circ(92, 62, 5, 'none', alt, 1.8);
    } else {
      g += path('M58,40C58,26 66,24 76,24C88,24 92,32 88,40L84,34L66,34Z', '#2a0a4a', 'none', 0) + neon(c, 'M58,40C58,26 66,24 76,24C88,24 92,32 88,40M60,50C54,66 48,84 44,100M86,50C92,66 98,84 102,100', alt, 2.2, '', false) + path('M56,36H90', 'none', main, 2.4) + shades(46, 11) + neon(c, 'M68,60Q73,62 78,60', main, 1.6, '', false);
      g += neon(c, 'M26,119L34,60', alt, 2, '', false);
    }
    return g;
  },
  divider(c, s, Q) {
    const P = c.pal;
    return line(Q.x + 3, 175, Q.x + Q.w - 3, 175, P.violet, 1.4) + path(`M110,175L125,160L140,175L125,190Z`, P.dark, P.cyan, 1.8) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.14)');
  },
  ace(c, s) {
    const P = c.pal;
    const sun = c.lg([[0, P.sun1], [1, P.sun2]], 0, 0, 0, 1);
    let bars = ''; for (let i = 0; i < 7; i++) bars += rect(40, 190 + i * 10, 170, 2 + i * 1.3, '#1a0638');
    let g = `<g opacity=".9">${circ(125, 175, 82, sun)}${bars}</g>` + circ(125, 175, 82, 'none', P.dark, 0);
    g += grp(this.suit(c, s, { big: true }), 'translate(125 175) scale(1.05)');
    return g;
  },
  back(c) {
    const P = c.pal;
    let g = this.face(c);
    const sun = c.lg([[0, P.sun1], [1, P.sun2]], 0, 0, 0, 1), cx = 125;
    let bars = ''; for (let i = 0; i < 8; i++) bars += rect(40, 140 + i * 11, 170, 1.8 + i * 1.5, '#2a0a52');
    const pulse = `<circle cx="${cx}" cy="175" r="78" fill="${sun}"/>${bars}`;
    g += c.x ? fx.pulse(c, pulse, { dur: 2.6, from: 0.75, scale: 1.04 }) : pulse;
    g += path('M20,300L70,236L100,268L132,224L170,270L196,246L230,300Z', P.dark, 'none', 0) + neon(c, 'M20,300L70,236L100,268L132,224L170,270L196,246L230,300', P.cyan, 2);
    g += neon(c, `M${cx - 78},175A78,78 0 0 1 ${cx + 78},175`, P.pink, 1.4, '', false);
    g += text(cx, 70, 'MIDNIGHT', 14, P.cyan, { font: FANS, w: 900, ls: 7, maxW: 150 }) + `<g filter="url(#${neonF(c)})" opacity=".8">${text(cx, 70, 'MIDNIGHT', 14, P.cyan, { font: FANS, w: 900, ls: 7, maxW: 150 })}</g>`;
    return g;
  },
  fx(c, kind) {
    const scan = c.anim('from{opacity:1;transform:translateY(-40px)}to{opacity:1;transform:translateY(380px)}', { dur: 3.2, ease: 'linear', dir: 'normal', box: false });
    return `<g clip-path="url(#${c.cardClip})" style="pointer-events:none;mix-blend-mode:screen"><rect class="${scan}" opacity="0" x="0" y="0" width="${W}" height="30" fill="${c.lg([[0, '#2affff', 0], [0.5, '#2affff', 0.35], [1, '#2affff', 0]])}"/></g>` + fx.holo(c, { op: 0.14, blend: 'screen', hues: ['#ff2ab8', '#2af0ff', '#8a3aff', '#ff2ab8'] }) + fx.aura(c, { color: '#ff2ab8', w: 5 }) + fx.sparkles(c, { n: 10, color: '#fff', size: 5, area: [12, 12, 238, 280] });
  },
};
const FANS = FONT_SANS;
