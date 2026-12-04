// Tablero de las Ánimas — madera quemada, alfabeto espiritista y fantasmas con corona.
import { fit } from '../textfit.js';
import { W, H, path, circ, ell, rect, line, grp, at, text, shapeOf, SUIT_KEY, RED, fx, leafD, starD, f1, rad, rng, FONT_SERIF } from './kit.js';

const arcText = (c, str, cx, cy, r, a0, a1, size, fill, ls = 0, flip = false) => {
  const id = c.nid('t');
  const P = (a) => `${f1(cx + Math.cos(rad(a - 90)) * r)},${f1(cy + Math.sin(rad(a - 90)) * r)}`;
  c.defs.push(`<path id="${id}" d="M${P(flip ? a1 : a0)}A${r},${r} 0 0 ${flip ? 0 : 1} ${P(flip ? a0 : a1)}"/>`);
  // el texto sobre el arco no puede pasar de la longitud del arco (si no, la fuente ancha pierde las letras de los extremos)
  const ft = fit(str, rad(a1 - a0) * r * 0.94, size, { ls, min: 0.5 }); size = ft.size; ls = ft.ls;
  return `<text font-family="${FONT_SERIF}" font-size="${size}" font-weight="700" letter-spacing="${ls}" fill="${fill}" text-anchor="middle"><textPath href="#${id}" startOffset="50%">${str}</textPath></text>`;
};
// fantasma-sábana (en coords de medio panel 146×115)
function ghost(c, { crown, hat, veil, candle, s }) {
  const P = c.pal, L = P.burn;
  let g = '';
  const sheet = 'M30,119C28,96 34,72 48,56C54,44 64,38 73,38C82,38 92,44 98,56C112,72 118,96 116,119L104,119L98,112L88,119L78,112L68,119L58,112L48,119Z';
  g += path(sheet, c.x ? c.rg([[0, '#f2fff7'], [1, '#8fe8be']], 0.5, 0.35, 0.7) : P.sheet, L, 2.2);
  g += path('M44,119C46,100 50,86 56,76M102,119C100,100 96,86 90,76M73,86C72,98 73,108 73,119', 'none', L, 1, 'opacity=".4"');
  g += ell(63, 60, 6.5, 9, L) + ell(83, 60, 6.5, 9, L) + ell(73, 78, 5, 8, L);
  g += circ(61, 58, 1.8, c.x ? '#7dffc4' : '#e8c46a') + circ(81, 58, 1.8, c.x ? '#7dffc4' : '#e8c46a');
  if (crown) g += path('M54,46L52,26L62,36L73,20L84,36L94,26L92,46Z', P.gold, L, 1.8) + circ(73, 30, 2.6, P.red, L, 1) + circ(60, 40, 1.8, P.red, L, 0.8) + circ(86, 40, 1.8, P.red, L, 0.8);
  if (veil) g += path('M48,56C40,40 52,24 73,24C94,24 106,40 98,56C104,70 112,88 112,112', 'none', P.gold, 2.2) + path('M62,28Q73,18 84,28', P.gold, L, 1.4) + path('M73,14l3,8h-6z', P.red, L, 1);
  if (hat) g += path('M46,46C50,40 60,38 73,38C86,38 96,40 100,46L112,50L90,34L73,12L56,34L34,50Z', '#2a1a10', L, 1.8) + path('M54,42H92', 'none', P.gold, 2) + path('M92,36C104,22 112,26 112,34', 'none', P.red, 2);
  if (candle) g += rect(112, 80, 8, 39, P.sheet, L, 1.6) + path('M116,78C110,70 116,62 116,58C120,64 122,72 116,78Z', P.gold, L, 1) + ell(116, 70, 12, 14, c.rg([[0, P.gold, 0.5], [1, P.gold, 0]]));
  return g;
}

export default {
  id: 'ouija',
  pal: (x) => x
    ? { bg: '#0b1511', wood: '#101d17', paint: '#a8ffd2', burn: '#04100b', red: '#ff5a6a', blk: '#7dffc4', sheet: '#e6fff2', gold: '#baffd8', line: '#7dffc4', panel: '#07110d' }
    : { bg: '#d6ad72', wood: '#b9894e', paint: '#2a1709', burn: '#1c0f06', red: '#a6241c', blk: '#24140a', sheet: '#f3e6c6', gold: '#d9a53a', line: '#2a1709', panel: '#2a1a10' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, c.x ? c.lg([[0, '#142a21'], [1, '#07110d']], 0, 0, 1, 1) : c.lg([[0, '#e2bd85'], [0.5, '#cfa569'], [1, '#b98a4e']], 0, 0, 1, 1));
    // veta
    const R = rng(7);
    for (let i = 0; i < 26; i++) { const y = R() * H, a = (R() - 0.5) * 14; g += path(`M0,${f1(y)}C80,${f1(y + a)} 170,${f1(y - a)} 250,${f1(y + a / 2)}`, 'none', c.x ? '#2f6a52' : '#7a5230', 0.5 + R() * 0.8, `opacity="${c.x ? 0.5 : 0.28}"`); }
    g += c.grain(W, H, c.x ? 0.2 : 0.3, 0.7, '0.2 0.12 0.05');
    g += rect(10, 10, 230, 330, 'none', P.paint, 2.2) + rect(15, 15, 220, 320, 'none', P.paint, 0.8);
    // alfabeto minúsculo en los bordes (decorativo)
    g += text(125, 27, 'A B C D E F G H I J K L M', 6, P.paint, { w: 700, ls: 1.6, maxW: 190, ex: 'opacity=".55"' }) + text(125, 330, 'N O P Q R S T U V W X Y Z', 6, P.paint, { w: 700, ls: 1.6, maxW: 190, ex: 'opacity=".55"' });
    return g;
  },

  suit(c, s, o = {}) {
    const P = c.pal, d = shapeOf(s), col = RED(s) ? P.red : P.blk;
    let g = path(d, c.x ? c.rg([[0, '#ffffff', 0.9], [0.5, col], [1, col]], 0.45, 0.4, 0.8) : col);
    if (!o.small) {
      g += path(d, 'none', P.burn, 3);
      g += path(d, 'none', P.paint === '#2a1709' ? '#e7c88a' : '#d8fff0', 1.1, 'transform="scale(.7)" opacity=".5"');
      g += path('M-30,-18Q-22,-30 -10,-32', 'none', '#fff', 2.6, 'opacity=".45"');
    } else g += path(d, 'none', P.burn, 5);
    return g;
  },

  panel(c, s, Q) {
    const P = c.pal;
    return rect(Q.x, Q.y, Q.w, Q.h, P.panel, P.paint, 1.6) + rect(Q.x + 3, Q.y + 3, Q.w - 6, Q.h - 6, 'none', P.gold, 0.8)
      + c.clip(`M${Q.x},${Q.y}H${Q.x + Q.w}V${Q.y + Q.h}H${Q.x}Z`, c.glow(125, 120, 60, c.x ? '#7dffc4' : '#e8c46a', 0.3) + c.glow(125, 230, 60, c.x ? '#7dffc4' : '#e8c46a', 0.3));
  },

  court(c, rank, s) {
    const P = c.pal;
    let g = path(`M110,22A22,22 0 1 0 128,${54}A17,17 0 1 1 110,22Z`, P.gold, 'none', 0, 'opacity=".5" transform="translate(-60 -4) scale(.8)"');
    g += path(starD(4, 22, 26, 5, 1.5), P.gold, 'none', 0, 'opacity=".6"') + path(starD(4, 126, 70, 4, 1.2), P.gold, 'none', 0, 'opacity=".6"');
    g += ghost(c, { crown: rank === 'K' || rank === 'Q', veil: rank === 'Q', hat: rank === 'J', candle: rank === 'J', s });
    if (rank === 'K') g += path('M30,95C20,95 18,108 30,110L40,106', P.sheet, P.burn, 1.6) + line(124, 119, 124, 62, P.gold, 3) + circ(124, 58, 6, P.red, P.burn, 1.4);
    return g;
  },

  divider(c, s, Q) {
    const P = c.pal;
    return line(Q.x + 3, 175, Q.x + Q.w - 3, 175, P.paint, 1.4) + circ(125, 175, 15, P.panel, P.gold, 1.6) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.2)');
  },

  ace(c, s) {
    const P = c.pal;
    let g = circ(125, 175, 88, 'none', P.paint, 1.8) + circ(125, 175, 80, 'none', P.paint, 0.8);
    g += arcText(c, 'ABCDEFGHIJKLM', 125, 175, 70, -70, 70, 11, P.paint, 6) + arcText(c, 'NOPQRSTUVWXYZ', 125, 175, 70, 110, 250, 11, P.paint, 6, true);
    g += at(125, 100, `<path d="M0,-12L8,0L0,12L-8,0Z" fill="${P.gold}" stroke="${P.burn}" stroke-width="1.2"/>`, 0.8) + at(125, 250, `<path d="M0,-12L8,0L0,12L-8,0Z" fill="${P.gold}" stroke="${P.burn}" stroke-width="1.2"/>`, 0.8);
    g += grp(this.suit(c, s, { big: true }), 'translate(125 175) scale(.95)');
    return g;
  },

  back(c) {
    const P = c.pal;
    let g = this.face(c, 'S', 'A').replace(/<text[^>]*>[^<]*<\/text>/g, '');
    g += arcText(c, 'ABCDEFGHIJKLM', 125, 232, 112, -50, 50, 17, P.paint, 6) + arcText(c, 'NOPQRSTUVWXYZ', 125, 252, 108, -50, 50, 17, P.paint, 6);
    g += text(125, 302, '1 2 3 4 5 6 7 8 9 0', 13, P.paint, { w: 700, ls: 4, maxW: 170 });
    g += text(60, 74, 'SÍ', 21, P.paint, { ls: 2, maxW: 50 }) + text(190, 74, 'NO', 21, P.paint, { ls: 2, maxW: 50 }) + text(125, 326, 'ADIÓS', 11, P.paint, { ls: 6, maxW: 100 });
    // sol y luna
    g += circ(40, 36, 8, P.gold, P.burn, 1.4) + circ(40, 36, 3, P.burn);
    for (let i = 0; i < 12; i++) { const a = i * 30; g += line(40 + Math.cos(rad(a)) * 11, 36 + Math.sin(rad(a)) * 11, 40 + Math.cos(rad(a)) * 17, 36 + Math.sin(rad(a)) * 17, P.burn, 1.6); }
    g += path('M211,26A11,11 0 1 0 211,48A8,8 0 1 1 211,26Z', P.gold, P.burn, 1.4);
    // plancheta
    const plan = path('M0,-46C26,-30 34,10 22,40C14,56 -14,56 -22,40C-34,10 -26,-30 0,-46Z', c.x ? 'rgba(160,255,210,.14)' : 'rgba(60,35,15,.4)', P.burn, 2.6) + circ(0, -4, 15, c.x ? 'rgba(160,255,210,.3)' : 'rgba(255,240,200,.3)', P.paint, 2) + circ(0, 36, 3, P.paint) + circ(-8, 28, 2, P.paint) + circ(8, 28, 2, P.paint);
    const cls = c.x ? c.anim('0%{transform:translate(-26px,-6px) rotate(-8deg)}50%{transform:translate(22px,-16px) rotate(6deg)}100%{transform:translate(-6px,8px) rotate(-3deg)}', { dur: 6, dir: 'alternate' }) : '';
    g += `<g transform="translate(125 224) scale(.82)"><g${cls ? ` class="${cls}"` : ''}>${plan}</g></g>`;
    return g;
  },

  fx(c, kind) {
    const gr = '#7dffc4';
    const wisps = fx.drift(c, { n: 14, color: gr, r: 3, dy: -80, dx: 14, dur: 5, shape: 'petal', op: 0.55 });
    return fx.aura(c, { color: gr, w: 5 }) + wisps + fx.sparkles(c, { n: 7, color: '#d8fff0', size: 4, area: [12, 12, 238, 338] }) + fx.sheen(c, { color: gr, op: 0.3, w: 60, dur: 5, blend: 'screen' });
  },
};
