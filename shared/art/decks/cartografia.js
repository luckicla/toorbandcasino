// Atlas del Navegante — cartas náuticas, rosas de los vientos y rutas hacia lo desconocido.
import { W, H, path, circ, ell, rect, line, grp, at, polyg, text, shapeOf, SUIT_KEY, RED, fx, leafD, starD, ring, f1, rad, rng, FONT_SERIF } from './kit.js';

// rosa de los vientos: 8 puntas largas + 8 cortas
const rose = (c, r, ink, a, b) => {
  let g = '';
  for (let i = 0; i < 16; i++) { const L = i % 2 ? r * 0.55 : r, ang = i * 22.5; g += `<g transform="rotate(${ang})">${path(`M0,${-L}L${r * 0.1},0L0,${r * 0.1}L${-r * 0.1},0Z`, i % 4 === 0 ? a : b, ink, 0.9)}</g>`; }
  return g + circ(0, 0, r * 0.12, '#f4e8c4', ink, 0.9);
};

export default {
  id: 'cartografia',
  pal: (x) => x
    ? { bg: '#1a0f08', paper: '#2a1a0e', ink: '#ffcf6a', red: '#ff7a4a', blk: '#ffe08a', sea: '#3a7a9a', land: '#ffd98a', gold: '#ffcf6a', panel: '#22140a', line: '#ffcf6a', navy: '#ffe08a', vermil: '#ff6a3a' }
    : { bg: '#e9d6a8', paper: '#ecdcb0', ink: '#3a2a1a', red: '#b8432f', blk: '#24384e', sea: '#6f9fb0', land: '#dcbc7c', gold: '#a8802a', panel: '#f1e4bc', line: '#3a2a1a', navy: '#24384e', vermil: '#cf5a3a' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, c.x ? c.rg([[0, '#3a2412'], [1, '#0e0804']], 0.5, 0.45, 0.8) : c.rg([[0, '#f3e6bf'], [0.8, '#e6d1a0'], [1, '#c8aa72']], 0.5, 0.45, 0.8));
    // manchas y rejilla de meridianos
    g += `<g filter="url(#${c.blur(9)})" opacity="${c.x ? 0.6 : 0.3}">${ell(40, 50, 40, 26, c.x ? '#000' : '#9a7a4a')}${ell(210, 300, 50, 34, c.x ? '#000' : '#8a6a3a')}${ell(220, 60, 30, 22, c.x ? '#000' : '#6a8a9a')}</g>`;
    g += c.grain(W, H, c.x ? 0.2 : 0.35, 0.6, c.x ? '0.1 0.05 0' : '0.35 0.25 0.1');
    for (let i = 1; i < 6; i++) g += line(i * 41.6, 20, i * 41.6, 330, P.ink, 0.5, 'opacity=".2"') + line(20, i * 55, 230, i * 55, P.ink, 0.5, 'opacity=".2"');
    // borde graduado
    const band = 'M6,6H244V344H6ZM18,18V332H232V18Z';
    g += path(band, c.pat(12, 12, `<rect width="6" height="12" fill="${P.ink}"/>`), 'none', 0, 'fill-rule="evenodd" opacity=".85"') + rect(6, 6, 238, 338, 'none', P.ink, 1.4) + rect(18, 18, 214, 314, 'none', P.ink, 1.2) + rect(21, 21, 208, 308, 'none', P.ink, 0.5);
    return g;
  },

  suit(c, s, o = {}) {
    const P = c.pal, d = shapeOf(s), rd = RED(s);
    const col = rd ? P.vermil : (c.x ? '#ffe08a' : '#3a5272');
    let g = '';
    if (!o.small) g += path(d, 'none', P.sea, 1.2, 'transform="scale(1.2)" opacity=".7"') + path(d, 'none', P.sea, 1, 'transform="scale(1.34)" opacity=".45"');
    g += path(d, col, P.ink, o.small ? 5 : 2.6);
    if (!o.small) {
      const cid = c.clipPath(d);
      let h = ''; for (let i = -9; i < 10; i++) h += line(i * 7 - 10, 50, i * 7 + 30, -50, P.ink, 0.6, 'opacity=".4"');
      g += `<g clip-path="url(#${cid})">${h}${path('M-60,-60H-6L-22,60H-60Z', '#fff', 'none', 0, 'opacity=".22"')}</g>`;
      g += circ(0, -2, 3.4, 'none', c.x ? '#fff' : '#f4e8c4', 1.4) + path('M-7,-2H7M0,-9V5', 'none', c.x ? '#fff' : '#f4e8c4', 1);
      g += path(d, 'none', P.ink, 2.6);
    }
    return g;
  },
  index(c, rank, s) {
    const P = c.pal;
    return text(24, 51, rank, rank === '10' ? 28 : 34, RED(s) ? P.red : P.blk, { font: FONT_SERIF, w: 800, ls: rank === '10' ? -2 : 0, halo: c.x ? '#1a0f08' : '#ecdcb0', haloW: 3.4 }) + grp(this.suit(c, s, { small: true }), 'translate(24 77) scale(.26)');
  },

  panel(c, s, Q) {
    const P = c.pal;
    let g = rect(Q.x, Q.y, Q.w, Q.h, c.x ? '#1c1208' : '#c9dde0', P.ink, 2.2) + rect(Q.x + 4, Q.y + 4, Q.w - 8, Q.h - 8, 'none', P.ink, 0.8, 'stroke-dasharray="1 2.4"');
    // olas
    let w = '';
    for (let y = Q.y + 12; y < Q.y + Q.h - 6; y += 14) w += path(`M${Q.x + 6},${y}q8,-5 16,0t16,0t16,0t16,0t16,0t16,0t16,0t16,0t16,0`, 'none', P.sea, 1, 'opacity=".6"');
    return g + w;
  },
  court(c, rank, s) {
    const P = c.pal, k = c.x ? '#2a1a0e' : P.ink, skin = '#f0cfa4', coat = RED(s) ? P.vermil : '#34506e', coat2 = RED(s) ? '#8a2a1a' : '#1c2c42';
    let g = '';
    g += `<g transform="translate(73 52)" opacity=".5">${rose(c, 40, k, c.x ? '#ffcf6a' : '#a8802a', '#f4e8c4')}</g>`;
    const body = 'M12,119L20,94Q40,82 60,80L86,80Q106,82 126,94L134,119Z';
    g += path(body, coat, k, 1.8) + path('M60,80L73,106L86,80L96,82L73,116L50,82Z', '#f4eed8', k, 1.2) + path('M73,106V119', 'none', k, 1);
    for (const y of [92, 100, 108]) g += circ(73, y + 6, 1.8, P.gold === '#a8802a' ? '#e0b848' : '#ffe08a', k, 0.6);
    g += path('M20,94L12,102L26,106M126,94L134,102L120,106', '#e0b848', k, 1.4) + path('M18,100h14M114,100h14', 'none', k, 0.8);
    g += path('M66,66L66,80L80,80L80,66Z', skin, k, 1);
    const head = 'M60,46C60,34 66,29 73,29C80,29 86,34 86,46C86,58 80,68 73,68C66,68 60,58 60,46Z';
    g += path(head, skin, k, 1.6) + circ(67, 49, 1.7, k) + circ(79, 49, 1.7, k) + path('M65,44Q67,42.4 69,44M77,44Q79,42.4 81,44', 'none', k, 1) + path('M70,58Q73,60.5 76,58', 'none', P.red, 1.6);
    if (rank === 'K') {
      g += path('M60,56C58,76 66,90 73,92C80,90 88,76 86,56C82,66 78,70 73,70C68,70 64,66 60,56Z', '#d8d4c8', k, 1.4);
      g += path('M26,40C30,22 54,10 73,18C92,10 116,22 120,40C100,34 90,34 73,34C56,34 46,34 26,40Z', '#1c2c42', k, 1.8) + path('M26,40C46,34 56,34 73,34C90,34 100,34 120,40', 'none', '#e0b848', 2.4) + circ(73, 24, 3, P.red, k, 1);
      g += path('M62,38C54,40 52,48 56,60M84,38C92,40 94,48 90,60', 'none', '#e8e4d8', 4) + line(124, 119, 112, 86, '#e0b848', 5) + line(124, 119, 112, 86, k, 1);
    } else if (rank === 'Q') {
      g += path('M60,44C48,56 46,84 38,106M86,44C98,56 100,84 108,106', 'none', '#8a4a2a', 6) + path('M60,44C48,56 46,84 38,106M86,44C98,56 100,84 108,106', 'none', k, 0.8);
      g += path('M34,38C40,30 56,28 73,28C90,28 106,30 112,38C98,44 48,44 34,38Z', coat2, k, 1.6) + path('M56,30C56,16 64,8 73,8C82,8 90,16 90,30Z', coat2, k, 1.6) + path('M54,30H92', 'none', '#e0b848', 2.4);
      g += path('M86,12C100,0 120,4 124,16C112,10 100,16 92,24', '#f4eed8', k, 1.2) + path('M92,10C104,4 114,6 118,12', 'none', k, 0.7);
      g += path('M104,110L118,62L122,110', 'none', k, 3) + path('M104,110L122,110', 'none', k, 1.4) + circ(118, 58, 3, '#e0b848', k, 1.2);
    } else {
      g += path('M60,40C60,24 66,16 73,16C80,16 86,24 86,40C80,34 66,34 60,40Z', '#7a4a2a', k, 1.2) + path('M56,40C60,28 86,28 90,40L86,34C80,30 66,30 60,34Z', P.red, k, 1.6) + path('M88,34L108,40L100,48L88,42Z', P.red, k, 1.4) + circ(58, 56, 2, '#e0b848', k, 0.8);
      g += path('M104,100L128,92L130,100L106,108Z', '#f4eed8', k, 1.4) + path('M110,96L112,106M118,94L120,104', 'none', k, 0.7) + line(24, 119, 40, 80, '#e0b848', 5) + line(24, 119, 40, 80, k, 1);
    }
    return g;
  },
  divider(c, s, Q) {
    const P = c.pal;
    return line(Q.x + 3, 175, Q.x + Q.w - 3, 175, P.ink, 1.4, 'stroke-dasharray="2 3"') + circ(125, 175, 16, P.panel, P.ink, 1.6) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.2)');
  },
  ace(c, s) {
    const P = c.pal;
    let g = circ(125, 175, 94, 'none', P.ink, 1.4) + circ(125, 175, 88, 'none', P.ink, 0.6) + ring(125, 175, 60, 94, (x, y, a, i) => line(125 + (x - 125) * 0.94, 175 + (y - 175) * 0.94, x, y, P.ink, i % 5 ? 0.5 : 1.2));
    g += `<g transform="translate(125 175)" opacity=".85">${rose(c, 88, P.ink, c.x ? '#ffcf6a' : '#a8802a', '#f4e8c4')}</g>`;
    g += circ(125, 175, 56, P.paper, P.ink, 1.6) + grp(this.suit(c, s, { big: true }), 'translate(125 177) scale(.62)');
    return g;
  },
  back(c) {
    const P = c.pal;
    let g = this.face(c);
    const cx = 125, cy = 175;
    // rumbos desde la rosa
    for (let i = 0; i < 16; i++) { const a = rad(i * 22.5); g += line(cx, cy, cx + Math.cos(a) * 190, cy + Math.sin(a) * 190, P.ink, 0.5, 'opacity=".35"'); }
    g = g.replace(/$/, '');
    g += c.clip('M22,22H228V328H22Z', ' ');
    g += circ(cx, cy, 82, P.paper, P.ink, 1.8) + circ(cx, cy, 76, 'none', P.ink, 0.8);
    g += ring(cx, cy, 72, 82, (x, y, a, i) => line(cx + (x - cx) * 0.93, cy + (y - cy) * 0.93, x, y, P.ink, i % 6 ? 0.5 : 1.2));
    const R = rose(c, 72, P.ink, c.x ? '#ffcf6a' : '#a8802a', '#f4e8c4');
    g += `<g transform="translate(${cx} ${cy})">${c.x ? fx.spin(c, R, { dur: 90 }) : R}</g>`;
    g += path('M125,82L119,98L125,94L131,98Z', P.red, P.ink, 1) + text(cx, 74, 'N', 13, P.ink, { w: 800 });
    // barcos esquemáticos en esquinas
    for (const [x, y, f] of [[56, 46, 1], [194, 46, -1], [56, 304, 1], [194, 304, -1]]) g += `<g transform="translate(${x} ${y}) scale(${f} 1)">${path('M-16,4Q0,14 16,4L12,10Q0,16 -12,10Z', P.ink, 'none', 0)}${line(0, 4, 0, -16, P.ink, 1.4)}${path('M0,-16L12,0H0Z', '#f4e8c4', P.ink, 0.9)}${path('M0,-12L-9,0H0Z', '#f4e8c4', P.ink, 0.9)}</g>`;
    return g;
  },
  fx(c, kind) {
    const dashCls = c.anim('from{stroke-dashoffset:0}to{stroke-dashoffset:-40}', { dur: 3, ease: 'linear', dir: 'normal', box: false });
    const route = `<path class="${dashCls}" d="M30,310C70,250 60,200 100,190C150,180 150,120 200,90" fill="none" stroke="#ffd25a" stroke-width="2.6" stroke-dasharray="5 5" stroke-linecap="round"/>`;
    const X = fx.pulse(c, `<g transform="translate(200 90)">${c.glow(0, 0, 22, '#ff5a3a', 0.9)}${path('M-8,-8L8,8M8,-8L-8,8', 'none', '#ff3a2a', 4)}</g>`, { dur: 1.4, from: 0.4, scale: 1.2 });
    return `<g clip-path="url(#${c.cardClip})" style="pointer-events:none" opacity=".9">${kind === 'back' ? '' : route + X}</g>` + (kind === 'back' ? `<g clip-path="url(#${c.cardClip})" style="pointer-events:none">${route}</g>${X}` : '') + fx.sparkles(c, { n: 10, color: '#ffe9a0', size: 4, dur: 2.6, area: [14, 14, 236, 336] }) + fx.aura(c, { color: '#ffb02a', w: 4 }) + fx.sheen(c, { color: '#ffd98a', op: 0.3, w: 56, dur: 5, blend: 'screen' });
  },
};
