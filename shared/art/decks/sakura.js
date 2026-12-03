// Sumi de Sakura — tinta sumi-e sobre washi, sello hanko y pétalos de cerezo.
import { W, H, path, circ, ell, rect, line, grp, at, text, shapeOf, SUIT_KEY, RED, fx, leafD, starD, ring, f1, rad, rng, FONT_SERIF } from './kit.js';

// flor de cerezo de 5 pétalos
const blossom = (c, x, y, r, rot = 0, fill, edge, mid = '#d63a5a') => {
  let p = '';
  for (let i = 0; i < 5; i++) p += `<g transform="rotate(${i * 72})">${path(`M0,0C${f1(-r * 0.7)},${f1(-r * 0.5)} ${f1(-r * 0.55)},${f1(-r * 1.1)} ${f1(-r * 0.12)},${f1(-r * 1.0)}L0,${f1(-r * 0.86)}L${f1(r * 0.12)},${f1(-r * 1.0)}C${f1(r * 0.55)},${f1(-r * 1.1)} ${f1(r * 0.7)},${f1(-r * 0.5)} 0,0Z`, fill, edge, 0.6)}</g>`;
  p += circ(0, 0, r * 0.16, mid);
  for (let i = 0; i < 5; i++) p += line(0, 0, Math.cos(rad(i * 72 - 54)) * r * 0.38, Math.sin(rad(i * 72 - 54)) * r * 0.38, mid, 0.6);
  return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot})">${p}</g>`;
};
const rough = (c, sc = 1.6) => c._rough || (c._rough = c.filter(`<feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="4" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="${sc}" xChannelSelector="R" yChannelSelector="G"/>`, 'x="-5%" y="-5%" width="110%" height="110%"'));

export default {
  id: 'sakura',
  pal: (x) => x
    ? { bg: '#0f1030', ink: '#f6ecff', red: '#ff8fb0', blk: '#fff4d8', pink: '#ffb4cf', pink2: '#ff7aa8', sun: '#ffe9a8', skin: '#fff0e0', panel: '#171a46', line: '#ffd9a0', vermil: '#ff6a8a', gold: '#ffd98a', branch: '#c8a3d8' }
    : { bg: '#f4efe4', ink: '#17130f', red: '#bf2d1c', blk: '#17130f', pink: '#f6c4d0', pink2: '#e58aa4', sun: '#cf3a24', skin: '#f6e4cf', panel: '#f1ebdd', line: '#17130f', vermil: '#cf3a24', gold: '#b88a2a', branch: '#3a2a22' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, c.x ? c.lg([[0, '#0b0c28'], [1, '#2a1650']], 0, 0, 0, 1) : c.lg([[0, '#f8f4ea'], [1, '#e9e0cc']], 0, 0, 0, 1));
    g += c.grain(W, H, c.x ? 0.15 : 0.35, 0.05, c.x ? '0.6 0.5 0.8' : '0.55 0.45 0.3');
    // niebla de tinta al pie
    g += `<g opacity="${c.x ? 0.5 : 0.18}" filter="url(#${c.blur(10)})">${ell(60, 345, 120, 26, c.x ? '#6a4ab0' : '#2a2a2a')}${ell(210, 8, 90, 16, c.x ? '#6a4ab0' : '#2a2a2a')}</g>`;
    g += rect(8, 8, 234, 334, 'none', P.ink, 1.4, 'opacity=".85"');
    // rama en una esquina
    g += path('M250,14C214,24 186,18 160,34', 'none', P.branch, 2.4) + path('M200,22C196,12 190,8 182,6M176,28C174,38 168,44 160,46', 'none', P.branch, 1.4);
    g += blossom(c, 214, 20, 7, 20, P.pink, 'none') + blossom(c, 188, 12, 5, 70, P.pink, 'none') + blossom(c, 168, 40, 6, 0, P.pink2, 'none');
    g += `<g transform="translate(250 350) rotate(180)">${path('M250,14C214,24 186,18 160,34', 'none', P.branch, 0)}</g>`;
    g += path('M0,336C30,330 52,336 84,326', 'none', P.branch, 2) + blossom(c, 40, 332, 5.5, 10, P.pink, 'none') + blossom(c, 70, 328, 4.5, 40, P.pink2, 'none');
    return g;
  },

  suit(c, s, o = {}) {
    const P = c.pal, d = shapeOf(s), col = RED(s) ? (c.x && o.big ? '#d8305a' : P.vermil) : (c.x && o.big ? '#2a1a5a' : P.blk);
    const f = o.small ? '' : ` filter="url(#${rough(c, 2.2)})"`;
    let g = `<g${f}>` + path(d, col, 'none', 0, c.x ? '' : 'opacity=".96"');
    if (!o.small) {
      g += path(d, c.rg([[0, '#fff', c.x ? 0.5 : 0.22], [1, '#fff', 0]], 0.3, 0.3, 0.7), 'none', 0) + path(d, 'none', col, 2.2, 'transform="scale(.9)" opacity=".5"');
      g += path('M-30,-12Q-22,-26 -8,-30', 'none', c.x ? '#fff' : '#f4efe4', 2.6, 'opacity=".7"');
    }
    return g + '</g>';
  },
  index(c, rank, s) {
    const P = c.pal, col = RED(s) ? P.red : P.blk;
    return text(24, 51, rank, rank === '10' ? 28 : 34, col, { font: FONT_SERIF, w: 800, ls: rank === '10' ? -2 : 0, halo: c.x ? '#0f1030' : '#f4efe4', haloW: 3 }) + grp(this.suit(c, s, { small: true }), 'translate(24 77) scale(.26)');
  },

  panel(c, s, Q) {
    const P = c.pal;
    let g = rect(Q.x, Q.y, Q.w, Q.h, P.panel, P.ink, 1.4);
    g += circ(125, 116, 44, P.sun, 'none', 0, `opacity="${c.x ? 0.95 : 0.88}"`) + circ(125, 234, 44, P.sun, 'none', 0, `opacity="${c.x ? 0.95 : 0.88}"`);
    if (c.x) g += c.glow(125, 116, 70, '#ffe9a8', 0.5) + c.glow(125, 234, 70, '#ffe9a8', 0.5);
    g += c.clip(`M${Q.x},${Q.y}H${Q.x + Q.w}V${Q.y + Q.h}H${Q.x}Z`, `<g opacity=".18">${rect(Q.x, 150, Q.w, 12, P.ink)}${rect(Q.x, 192, Q.w, 12, P.ink)}</g>`);
    return g + rect(Q.x + 3, Q.y + 3, Q.w - 6, Q.h - 6, 'none', P.ink, 0.5);
  },
  court(c, rank, s) {
    const P = c.pal, k = P.ink, robe = RED(s) ? '#1a1612' : '#26201a', obi = RED(s) ? P.vermil : P.gold;
    let g = `<g filter="url(#${rough(c, 1.4)})">`;
    const body = 'M12,119L20,96Q40,82 58,80L88,80Q108,82 126,96L134,119Z';
    g += path(body, c.x ? '#2a1d52' : robe, k, 1.6) + path('M58,80L73,106L88,80L80,78L73,92L66,78Z', '#f2ead8', k, 1.2) + rect(28, 108, 90, 11, obi, 'none', 0, 'opacity=".95"');
    g += path('M20,96L10,70L28,68L34,92M126,96L136,70L118,68L112,92', c.x ? '#2a1d52' : robe, k, 1.4);
    g += path('M58,80L73,106', 'none', k, 1.2);
    const head = 'M60,46C60,34 66,29 73,29C80,29 86,34 86,46C86,58 80,68 73,68C66,68 60,58 60,46Z';
    g += path('M66,66L66,80L80,80L80,66Z', P.skin, k, 1) + path(head, P.skin, k, 1.4);
    g += path('M65,47Q68,45 71,47M75,47Q78,45 81,47', 'none', k, 1.2) + path('M71,59Q73,60 75,59', 'none', P.vermil, 1.6);
    if (rank === 'K') {
      g += path('M54,44C52,22 62,12 73,12C84,12 94,22 92,44L100,50L46,50Z', '#2a2420', k, 1.6) + path('M46,50C56,46 90,46 100,50L106,60L40,60Z', '#2a2420', k, 1.4) + path('M52,34H94', 'none', P.gold, 2);
      g += path('M73,12C60,4 56,-4 62,-10C66,-2 70,2 73,2C76,2 80,-2 84,-10C90,-4 86,4 73,12Z', P.gold, k, 1.2, 'transform="translate(0 6)"') + path('M62,60C66,66 80,66 84,60', 'none', k, 1.2);
      g += path('M20,96L16,119M126,96L130,119', 'none', P.vermil, 3) + path('M30,90H44M102,90H116M26,98H42M104,98H120', 'none', P.vermil, 1.6);
    } else if (rank === 'Q') {
      g += path('M56,48C48,22 62,10 73,10C84,10 98,22 90,48C92,40 86,32 73,32C60,32 54,40 56,48Z', '#14100c', k, 1.2) + path('M62,18C60,8 70,2 76,6C82,2 90,8 84,18Z', '#14100c', k, 1.2);
      g += path('M60,14L40,4M64,12L50,0', 'none', P.gold, 1.6) + blossom(c, 56, 14, 6, 0, P.pink, k, P.vermil) + blossom(c, 90, 16, 5, 30, P.pink, k, P.vermil) + path('M62,48Q73,52 84,48', 'none', 'none');
      g += path('M96,100L116,76A28,28 0 0 1 134,98Z', '#f6e9d0', k, 1.2) + path('M104,96L118,80M112,98L124,86M120,100L130,90', 'none', P.vermil, 1);
    } else {
      g += path('M26,50L73,10L120,50Z', '#c6a45c', k, 1.6) + path('M36,48L73,16L110,48', 'none', k, 1) + path('M48,44L73,22M60,48L73,28M86,48L73,28M98,44L73,22', 'none', k, 0.7) + path('M62,46Q73,50 84,46', 'none', k, 1.2, 'opacity=".5"');
      g += path('M108,119L124,60', 'none', k, 3.4) + path('M104,96L130,90', 'none', P.vermil, 2.4) + path('M120,66L130,56', 'none', k, 2.4);
      g += path('M20,70C22,50 28,40 34,38', 'none', k, 0);
    }
    return g + '</g>';
  },
  divider(c, s, Q) {
    const P = c.pal;
    return line(Q.x + 3, 175, Q.x + Q.w - 3, 175, P.ink, 1.3) + circ(125, 175, 15, P.panel, P.ink, 1.4) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.2)');
  },

  ace(c, s) {
    const P = c.pal;
    let g = circ(125, 175, 92, P.sun, 'none', 0, `opacity="${c.x ? 0.9 : 0.8}"`) + (c.x ? c.glow(125, 175, 120, '#ffe9a8', 0.5) : '');
    g += grp(this.suit(c, s, { big: true }), 'translate(125 178) scale(1.08)');
    g += path('M20,300C60,280 90,300 130,292', 'none', P.branch, 0);
    g += blossom(c, 56, 84, 9, 10, P.pink, P.ink) + blossom(c, 198, 266, 9, 40, P.pink, P.ink) + blossom(c, 76, 262, 6, 0, P.pink2, P.ink) + blossom(c, 184, 88, 6, 20, P.pink2, P.ink);
    return g;
  },

  back(c) {
    const P = c.pal;
    let g = this.face(c, 'S', 'A');
    // luna/sol grande
    g += circ(125, 150, 78, P.sun, 'none', 0, `opacity="${c.x ? 1 : 0.9}"`) + (c.x ? c.glow(125, 150, 120, '#ffe9a8', 0.55) : '');
    // montaña y niebla en lavado
    g += `<g filter="url(#${rough(c, 3)})">` + path('M0,300L70,242L100,268L150,206L190,258L216,236L250,300Z', c.x ? '#2a1a58' : '#2e2a28', 'none', 0, 'opacity=".9"') + '</g>';
    g += `<g filter="url(#${c.blur(7)})">${rect(0, 262, 250, 22, c.x ? '#9a7ad8' : '#f4efe4', 'none', 0, 'opacity=".8"')}</g>`;
    // rama de cerezo atravesando
    g += `<g filter="url(#${rough(c, 2)})">` + path('M-4,92C40,100 74,70 120,86C158,98 190,76 254,40', 'none', P.branch, 7) + '</g>' + path('M60,90C54,70 46,58 36,50M120,86C124,66 134,56 146,50M168,90C176,106 186,114 198,118M96,80C90,98 84,108 72,116', 'none', P.branch, 2.6);
    for (const [x, y, r, a, f] of [[36, 50, 10, 0, 0], [146, 50, 11, 30, 1], [198, 118, 10, 10, 0], [72, 116, 9, 50, 1], [100, 84, 12, 20, 0], [184, 80, 12, 0, 1], [228, 52, 9, 40, 0], [18, 96, 8, 10, 1], [130, 76, 8, 0, 0]]) g += blossom(c, x, y, r, a, f ? P.pink2 : P.pink, c.x ? 'none' : P.ink);
    // sello hanko
    g += `<g transform="translate(206 300)">${rect(0, 0, 22, 22, P.vermil, 'none', 0, 'opacity=".92"')}${path('M5,5H17M11,5V17M5,11H17M5,17H17', 'none', c.x ? '#0f1030' : '#f4efe4', 1.6)}</g>`;
    return g;
  },

  fx(c, kind) {
    return fx.drift(c, { n: 16, color: '#ffc4d8', r: 2.6, dy: 110, dx: -26, dur: 5.5, shape: 'petal', op: 0.95, area: [8, 4, 242, 120] }) + fx.drift(c, { n: 8, color: '#ffc4d8', r: 2.6, dy: 90, dx: 30, dur: 6, shape: 'petal', op: 0.9, area: [8, 120, 242, 250], seed: 3 }) + fx.aura(c, { color: '#ffb0d0', w: 4 }) + fx.sparkles(c, { n: 6, color: '#fff4c8', size: 4, area: [12, 12, 238, 338] });
  },
};
