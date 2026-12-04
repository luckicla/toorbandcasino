// Explicaciones visuales · utilidades de DOM e iconos de grabado (trazo fino, currentColor).
// Independiente de ui.js (para poder importarse desde ui.js sin ciclos).
import { TAG_INFO, TARGET_INFO, REQ_INFO } from '../../shared/arcana-visual.js';

export function h(tag, props, ...kids) {
  const m = /^([a-z][a-z0-9-]*)?((?:\.[\w-]+)*)$/i.exec(tag) || [null, 'div', ''];
  const el = document.createElement(m[1] || 'div');
  if (m[2]) el.className = m[2].slice(1).split('.').join(' ');
  if (props && !(props instanceof Node) && typeof props !== 'string' && !Array.isArray(props)) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className += (el.className ? ' ' : '') + v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? el.style.setProperty(a, b) : (el.style[a] = b);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
  } else if (props != null) kids.unshift(props);
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}

const T = (t, size = 13) => `<text x="12" y="${size + 4}" text-anchor="middle" font-size="${size}" font-weight="700" fill="currentColor" stroke="none" font-family="Georgia,serif">${t}</text>`;

const P = {
  draw: '<rect x="4" y="4" width="10" height="14" rx="1.5"/><path d="M18 8v8M14.5 12h7"/>',
  best: '<circle cx="12" cy="12" r="8.5"/><path d="M12 17V7M8 11l4-4 4 4"/>',
  worst: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v10M8 13l4 4 4-4"/>',
  destroy: '<path d="M13.5 2L5 13.5h6L9.5 22 19 9.5h-6z" fill="currentColor" fill-opacity=".22"/>',
  burn: '<path d="M12 2.5c.8 4.2 5.5 5.5 5.5 10.7a5.5 5.5 0 01-11 0c0-2.2 1-3.6 2.2-4.8.1 2 .9 3 2 3.3C10.4 8.4 10.2 5.6 12 2.5z" fill="currentColor" fill-opacity=".2"/>',
  peek: '<path d="M2 12c3-5.5 6.5-8 10-8s7 2.5 10 8c-3 5.5-6.5 8-10 8s-7-2.5-10-8z"/><circle cx="12" cy="12" r="3.4"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  expose: '<path d="M2 15c3-5 6.5-7 10-7s7 2 10 7c-3 5-6.5 7-10 7s-7-2-10-7z"/><circle cx="12" cy="15" r="3"/><path d="M12 2v3M5 4.5l1.6 2M19 4.5l-1.6 2"/>',
  deck: '<rect x="8" y="7" width="12" height="14" rx="1.5"/><path d="M5 17V5.5A1.5 1.5 0 016.5 4H16"/>',
  swap: '<path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  swapAll: '<rect x="3" y="4" width="8" height="12" rx="1.2"/><rect x="13" y="8" width="8" height="12" rx="1.2" fill="currentColor" fill-opacity=".14"/><path d="M13 5h4M15 3l2 2-2 2"/>',
  protect: '<path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
  chips: '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v4c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 11v4c0 1.7 3.1 3 7 3s7-1.3 7-3v-4"/>',
  bet: '<circle cx="12" cy="12" r="9"/><path d="M12 17V8M8.5 11.500L12 8l3.500 3.500"/>',
  pay: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M8.500 13.500L12 17l3.500-3.500"/>',
  ether: '<path d="M12 2c2 2.5 2.6 4.2 0 6.2-2.6-2-2-3.7 0-6.2z" fill="currentColor" fill-opacity=".35"/><rect x="9" y="9" width="6" height="12" rx="1"/><path d="M12 8.2v1"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  force: '<path d="M3 12h12M10 7l5 5-5 5M20 5v14"/>',
  limit: '<path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/>',
  reach: '<path d="M6 21V3.5M6 5h12l-3 4 3 4H6"/>',
  stand: '<circle cx="12" cy="12" r="9"/><rect x="8.5" y="8.5" width="7" height="7" rx="1" fill="currentColor" fill-opacity=".2"/>',
  fold: '<rect x="6" y="3" width="12" height="18" rx="1.5"/><path d="M3.5 4l17 16"/>',
  bonus: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M7 12h10"/>',
  cut: '<circle cx="12" cy="12" r="9"/><path d="M7 12h10"/>',
  refund: '<path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/><circle cx="12" cy="12" r="2.6"/>',
  double: T('×2', 14),
  rank: '<path d="M12 20V5M7 10l5-5 5 5M7 20h10"/>',
  suit: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 018-2.5A4.5 4.5 0 0120 9c0 6-8 11-8 11z" fill="currentColor" fill-opacity=".18"/>',
  blind: '<circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5" fill="currentColor" fill-opacity=".14"/>',
  pot: '<path d="M8.5 3.5h7L14 7h-4zM10 7c-4.5 3-6 7-6 10a3 3 0 003 3h10a3 3 0 003-3c0-3-1.500-7-6-10"/><path d="M12 12v6M10 13.500h3a1.300 1.300 0 010 2.600h-2"/>',
  board: '<rect x="2.500" y="7" width="6" height="10" rx="1"/><rect x="9" y="7" width="6" height="10" rx="1"/><rect x="15.500" y="7" width="6" height="10" rx="1"/>',
  compare: '<path d="M12 4v16M6 20h12M4 7h16M7 7l-3 7a3.500 3.500 0 006 0zM17 7l-3 7a3.500 3.500 0 006 0z"/>',
  showdown: '<path d="M4 20L18 6M14 3h7v7M20 20L6 6M10 3H3v7"/>',
  silence: '<path d="M3 9.500v5h4l5 4v-13l-5 4zM16.500 9.500l5 5M21.500 9.500l-5 5"/>',
  total: T('±', 18),
  hand21: T('21', 14),
  tie: '<path d="M5 9h14M5 15h14"/>',
  win: '<path d="M3.500 17.500L2.500 7.500l5.500 4 4-7 4 7 5.500-4-1 10zM5 21h14"/>',
  rule: '<path d="M6 3.500h12v14.500a2 2 0 01-2 2H8a2 2 0 01-2-2zM9 8h6M9 12h6M9 16h3.500"/>',
  rounds: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  dealer: '<path d="M3 10l9-6 9 6zM5.500 10v8M10 10v8M14 10v8M18.500 10v8M3 20.500h18"/>',
  // objetivos
  t_self: '<circle cx="12" cy="8" r="3.800"/><path d="M4.500 20.500c0-4.200 3.300-6.500 7.500-6.500s7.500 2.300 7.500 6.500"/>',
  t_rival: '<circle cx="12" cy="12" r="6.500"/><circle cx="12" cy="12" r="1.600" fill="currentColor"/><path d="M12 2.500v4M12 17.500v4M2.500 12h4M17.500 12h4"/>',
  t_dealer: '<path d="M3 10l9-6 9 6zM5.500 10v8M10 10v8M14 10v8M18.500 10v8M3 20.500h18"/>',
  t_board: '<rect x="2.500" y="7" width="6" height="10" rx="1"/><rect x="9" y="7" width="6" height="10" rx="1"/><rect x="15.500" y="7" width="6" height="10" rx="1"/>',
  t_table: '<circle cx="9" cy="8" r="3.200"/><path d="M3 20c0-3.600 2.700-6 6-6s6 2.400 6 6"/><circle cx="17" cy="9" r="2.400"/><path d="M16.500 14.200c2.600.2 4.500 2.100 4.500 5.300"/>',
  // leyenda y reglas
  up: '<rect x="6" y="4" width="12" height="17" rx="1.800"/><path d="M12 16V9M9 12l3-3 3 3"/>',
  down: '<rect x="6" y="4" width="12" height="17" rx="1.800"/><path d="M12 9v7M9 13l3 3 3-3"/>',
  omen: '<path d="M2 12c3-5.500 6.500-8 10-8s7 2.500 10 8c-3 5.500-6.500 8-10 8s-7-2.500-10-8z"/><circle cx="12" cy="12" r="3.400"/><path d="M12 1v2M4 3.500l1.300 1.600M20 3.500l-1.300 1.600"/>',
  mode_bj: '<rect x="3.500" y="3" width="11" height="16" rx="1.800" transform="rotate(-8 9 11)"/><rect x="9.500" y="5" width="11" height="16" rx="1.800" transform="rotate(8 15 13)" fill="currentColor" fill-opacity=".1"/>' + T('21', 8).replace('y="12"', 'y="9.500"').replace('x="12"', 'x="15"'),
  mode_he: '<path d="M12 3c3 4 7 5.500 7 9.500a4 4 0 01-6.500 3c.200 2 .800 3.500 2 5H9.500c1.200-1.500 1.800-3 2-5A4 4 0 015 12.500C5 8.500 9 7 12 3z" fill="currentColor" fill-opacity=".15"/>',
  hand: '<path d="M7 12V6.500a1.500 1.500 0 013 0V11M10 11V4.500a1.500 1.500 0 013 0V11M13 11V5.500a1.500 1.500 0 013 0V12M16 12V8.500a1.500 1.500 0 013 0V15c0 4-2.500 6.500-6.500 6.500-3 0-4.500-1.500-6-4.200L4 13.500a1.500 1.500 0 012.500-1.500z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  skull: '<path d="M12 3C7.500 3 5 6 5 10c0 2.300 1 3.700 2.500 4.600V18h9v-3.400C18 13.700 19 12.300 19 10c0-4-2.500-7-7-7z"/><circle cx="9.300" cy="10.500" r="1.600"/><circle cx="14.700" cy="10.500" r="1.600"/><path d="M10 18v3M12 18v3M14 18v3"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.200 9.300a2.900 2.900 0 015.600.9c0 2-2.800 2.300-2.800 4.300M12 17.300v.2"/>',
  coin: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="6" stroke-dasharray="1.500 2"/><circle cx="12" cy="12" r="2.200" fill="currentColor"/>',
  door: '<path d="M6 21V4h9l3 2v15M3 21h18"/><circle cx="13" cy="13" r=".8" fill="currentColor"/>',
  card: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M12 8.500l1.400 2.800 3 .4-2.200 2.100.5 3-2.700-1.500-2.700 1.500.5-3-2.200-2.100 3-.4z" stroke-width="1"/>',
  seat: '<path d="M6 20v-9a6 6 0 0112 0v9M4 20h16M8 20v-4h8v4"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 01-10 0zM7 6H4v1.500A3.500 3.500 0 007.500 11M17 6h3v1.500A3.500 3.500 0 0116.500 11M12 14v4M8 21h8M9.500 18h5"/>',
  pin: '<path d="M9 3h6l-1 6 3 3H7l3-3zM12 12v9"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  book: '<path d="M4 5.500C4 4.600 4.600 4 5.500 4H11v16H5.500C4.600 20 4 19.400 4 18.500zM20 5.500c0-.9-.6-1.500-1.500-1.500H13v16h5.500c.9 0 1.500-.6 1.500-1.500z"/>',
};

export function ico(name, size = 18, cls = '') {
  const body = P[name] || P.rule;
  return `<svg class="xi ${cls}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
export const icoEl = (name, size = 18, cls = '') => h('span.xi-w', { html: ico(name, size, cls), 'aria-hidden': 'true' });
export const hasIco = (n) => n in P;

/* ── Cartas en miniatura (HTML) ── */
const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
export function parseCard(str) {
  const m = /^(\?|(10|[2-9JQKA])([SHDC]))([*!~]?)$/.exec(str);
  if (!m) return { hidden: true, flag: '' };
  return m[1] === '?' ? { hidden: true, flag: m[4] } : { r: m[2], s: m[3], flag: m[4], hidden: false };
}
export function miniCard(str, extra = '') {
  const c = typeof str === 'string' ? parseCard(str) : str;
  const el = h('i.mc' + (c.hidden ? '.hid' : c.s === 'H' || c.s === 'D' ? '.red' : '.blk') + (extra ? '.' + extra.split(' ').join('.') : ''));
  if (c.hidden) el.append(h('b.mc-back', { html: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 10q8-9 16 0q-8 9-16 0z" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="10" cy="10" r="2.2" fill="currentColor"/></svg>' }));
  else el.append(h('b.mc-r', c.r), h('u.mc-s', SUIT[c.s]));
  if (c.flag === '*') el.append(h('s.mc-flag.seen', { html: ico('peek', 10), title: 'Solo tú la ves' }));
  else if (c.flag === '!') el.append(h('s.mc-flag.pub', { html: ico('expose', 10), title: 'Visible para toda la mesa' }));
  else if (c.flag === '~') el.classList.add('chg');
  return el;
}
export const miniCards = (list, extra) => list.map((c) => miniCard(c, extra));

/* ── Chips ── */
export function tagChip(tag, { size = 14, cls = '' } = {}) {
  return h('span.xchip.k-' + tag.k + (cls ? '.' + cls : ''), { title: tag.label }, icoEl(tag.ico, size), h('span.xchip-t', tag.label));
}
export function targetChip(target, mode) {
  const info = TARGET_INFO[target] || TARGET_INFO.self;
  return h('span.xchip.xtarget.tg-' + target, { title: info.hint }, icoEl('t_' + target, 14), h('span.xchip-t', info.label));
}
export function reqChip(req) {
  const info = REQ_INFO[req];
  return h('span.xchip.xreq', { title: info?.hint || '' }, icoEl('rounds', 13), h('span.xchip-t', info?.label || req));
}
export { TAG_INFO };
