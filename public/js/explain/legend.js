// Leyenda de La Tirada, reglas rápidas de Blackjack y Hold'em, e ilustraciones de modo.
// Todo con iconos, cartas en miniatura y frases cortas (sin párrafos).
import { h, icoEl, miniCard, tagChip, targetChip } from './dom.js';
import { arcanaImg } from './arcana.js';
import { arcanaVisual, parseTag } from '../../shared/arcana-visual.js';
import { arcanaOf } from '../assets.js';

const chip = (ic, text, cls = '') => h('span.xchip.xl-chip' + (cls ? '.' + cls : ''), icoEl(ic, 14), h('span.xchip-t', text));
const tile = (ic, title, art, chips, cls = '') => h('section.xl-tile' + (cls ? '.' + cls.split(' ').join('.') : ''),
  h('h4.xl-title', icoEl(ic, 18), h('span', title)),
  h('div.xl-art', art),
  chips?.length ? h('div.xl-chips', chips) : null);
const cards = (list) => h('span.dg-cards.xl-cards', list.map((c) => miniCard(c)));
const cardsAnim = (list, start = 0, gap = 0.45) => h('span.dg-cards.xl-cards.xl-anim', list.map((c, i) => { const m = miniCard(c); m.style.setProperty('--i', start + i * gap); return m; }));
const arrow = () => h('span.dg-arrow', { html: '<svg viewBox="0 0 24 12" width="24" height="12" aria-hidden="true"><path d="M1 6h19M15 1.500L21 6l-6 4.500" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"/></svg>' });

function candles(total = 6, lit = null) {
  const row = h('span.xcandles', { role: 'img', 'aria-label': 'Seis velas de éter' });
  for (let i = 0; i < total; i++) row.append(h('i' + (lit == null ? '.wave' : i < lit ? '.on' : ''), { style: { '--i': i }, html: `<svg viewBox="0 0 24 24" width="28" height="38" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="fl" d="M12 1.500c2.200 2.700 2.800 4.600 0 6.800-2.800-2.200-2.200-4.100 0-6.800z"/><rect x="8.500" y="9" width="7" height="13" rx="1"/></svg>` }));
  return row;
}

/* ═════════════ La Tirada ═════════════ */
export function legendTirada() {
  const ex = (id) => h('span.xl-ex', { 'data-arcana': id }, arcanaImg(id, 'xl-img'));
  const tiles = [
    tile('ether', 'Éter = velas', h('div.xl-row', candles(6)), [chip('card', '1 al empezar'), chip('plus', '+1 cada mano'), chip('limit', 'máx. 6')], 'xl-ether'),
    tile('card', 'Invocar', h('div.xl-row', ex('tower'), arrow(), h('span.xl-fxbox', icoEl('destroy', 30))), [chip('rounds', 'en tu turno'), chip('lock', '1 vez por mano'), chip('ether', 'pagas velas')]),
    tile('up', 'Derecho vs invertido',
      h('div.xl-row.xl-pair',
        h('div.xl-side.up', h('span.xl-ex', { 'data-arcana': 'sun' }, arcanaImg('sun', 'xl-img')), targetChip('self'), h('small', 'te beneficia')),
        h('span.xl-vs', 'vs'),
        h('div.xl-side.rev', h('span.xl-ex.flip', { 'data-arcana': 'sun' }, arcanaImg('sun', 'xl-img', true)), targetChip('rival'), h('small', 'maldice'))),
      [chip('up', 'derecho: tú', 'good'), chip('down', 'invertido: rival o banca', 'bad')]),
    tile('omen', 'Presagio',
      h('div.xl-row.xl-omen',
        h('span.xl-deck', [0, 1, 2].map((i) => h('i', { style: { '--i': i } }))), arrow(),
        h('span.xl-ex.glow', { 'data-arcana': 'wheel' }, arcanaImg('wheel', 'xl-img')),
        h('span.xl-seats', [0, 1, 2, 3].map((i) => h('i', { style: { '--i': i }, html: '' })))),
      [chip('omen', 'al empezar la mano'), chip('t_table', 'afecta a toda la mesa')], 'xl-presage'),
    tile('peek', 'Pasa el ratón por una carta',
      h('div.xl-row', h('span.xl-ex', { 'data-arcana': 'magician' }, arcanaImg('magician', 'xl-img')), arrow(), h('span.xl-fxbox.hov', icoEl('peek', 30))),
      [chip('peek', 'detalle de cada arcano'), chip('pin', 'clic = fijar'), chip('hand', 'móvil: mantén pulsado')]),
    tile('rank', 'Niveles I – III',
      h('div.xl-row.xl-levels', ['I', 'II', 'III'].map((r, i) => h('span.xl-lv', h('b', r), h('span.xcost-c', { html: Array.from({ length: 3 - i }, () => icoEl('ether', 14).innerHTML).join('') })))),
      [chip('best', 'más potente'), chip('ether', 'cuesta menos')]),
  ];
  return h('div.xl-grid', tiles);
}

/* ═════════════ Reglas: Blackjack ═════════════ */
export function rulesBlackjack() {
  const meter = h('div.xl-meter', h('i', { style: { '--v': '100%' } }), h('b', '21'));
  return h('div.xl-grid',
    tile('trophy', 'Objetivo', h('div.xl-row', cardsAnim(['KS', '5H', '6D']), h('span.dg-tot.max.big', '21'), meter), [chip('win', 'más cerca de 21 que la banca'), chip('skull', 'pasarte = pierdes', 'bad')]),
    tile('card', 'Valores', h('div.xl-row.xl-vals', h('span.xl-val', cards(['AS']), h('b', '1 u 11')), h('span.xl-val', cards(['KS', 'QH', 'JD']), h('b', '10')), h('span.xl-val', cards(['7C']), h('b', '7'))), []),
    tile('hand', 'Tu turno', h('div.xl-row.xl-acts',
      h('span.xl-act', icoEl('draw', 24), h('b', 'Pedir')), h('span.xl-act', icoEl('stand', 24), h('b', 'Plantarte')), h('span.xl-act', icoEl('double', 24), h('b', 'Doblar'))),
      [chip('rounds', 'doblar: con tus 2 primeras cartas'), chip('lock', 'sin dividir')]),
    tile('t_dealer', 'La banca', h('div.xl-row', cardsAnim(['KD', '?'], 0.3), arrow(), cardsAnim(['KD', '7S'], 1.2), h('span.dg-tot', '17')), [chip('stand', 'se planta con 17+'), chip('draw', 'pide con 16 o menos')]),
    tile('win', 'Blackjack', h('div.xl-row', cardsAnim(['AS', 'KH']), arrow(), h('span.xl-pay', h('b', '3 : 2'))), [chip('chips', 'A + figura/10 = paga 3 a 2'), chip('card', '2 barajas por mano')]),
  );
}

/* ═════════════ Reglas: Hold'em ═════════════ */
const HANDS = [
  ['Escalera real', 'AS KS QS JS 10S', 5], ['Escalera de color', '9H 8H 7H 6H 5H', 5], ['Póker', 'QS QH QD QC 4D', 4], ['Full', 'KS KD KH 9C 9D', 5],
  ['Color', 'AD JD 8D 6D 3D', 5], ['Escalera', '9S 8H 7D 6C 5S', 5], ['Trío', '7S 7H 7D KC 2D', 3], ['Doble pareja', 'JS JH 4D 4C AS', 4],
  ['Pareja', 'AS AH 9D 6C 3S', 2], ['Carta alta', 'AS JH 9D 6C 3S', 1],
];
export function handRankings() {
  return h('ol.xl-hands', HANDS.map(([name, cs, core], i) => h('li', h('b.xl-hn', String(i + 1)),
    h('span.dg-cards', cs.split(' ').map((c, k) => miniCard(c, k < core ? '' : 'dimmed'))), h('span.xl-hname', name))));
}
export function rulesHoldem() {
  const board = h('div.xl-board',
    h('span.xl-ph', h('small', 'Preflop'), cardsAnim(['AS', 'KD'], 0.2, 0.3)),
    h('span.xl-ph', h('small', 'Flop'), cardsAnim(['QH', 'JC', '2D'], 1.1, 0.25)),
    h('span.xl-ph', h('small', 'Turn'), cardsAnim(['10S'], 2.2)),
    h('span.xl-ph', h('small', 'River'), cardsAnim(['3C'], 3.1)));
  return h('div.xl-grid',
    tile('board', 'Así avanza la mano', board, [chip('blind', 'ciegas'), chip('peek', '2 cartas tuyas'), chip('board', '5 en la mesa'), chip('showdown', 'showdown')], 'xl-wide'),
    tile('hand', 'Tu turno', h('div.xl-row.xl-acts',
      [['fold', 'Retirarte'], ['stand', 'Pasar'], ['tie', 'Igualar'], ['bet', 'Subir'], ['chips', 'All-in']].map(([i, t]) => h('span.xl-act', icoEl(i, 22), h('b', t)))), [chip('win', 'gana la mejor mano de 5'), chip('card', '2 tuyas + 5 de la mesa')]),
    tile('trophy', 'Manos, de mayor a menor', handRankings(), [], 'xl-wide xl-rank'),
  );
}

/* ═════════════ Ilustración de modo (selector de juego) ═════════════ */
const REPS = {
  blackjack: [['high_priestess', 'upright'], ['tower', 'reversed'], ['chariot', 'upright'], ['sun', 'reversed']],
  holdem: [['wheel', 'upright'], ['high_priestess', 'reversed'], ['death', 'reversed'], ['world', 'reversed']],
};
export function repChips(mode) {
  const m = mode === 'blackjack' ? 'bj' : 'holdem';
  return h('div.xm-reps', REPS[mode].map(([id, o]) => {
    const v = arcanaVisual(id, m, o, 1);
    return h('span.xm-rep.o-' + o, { 'data-arcana': id, 'data-mode': m, tabindex: '-1' },
      h('span.xm-repc', arcanaImg(id, 'xm-img', o === 'reversed')),
      h('span.xm-rept', h('b', arcanaOf(id).name.replace(/^(El|La|Los) /, '')), tagChip(v.tags[0], { size: 12, cls: 'mini' }), targetChip(v.target, m)));
  }));
}
export function modeIllustration(mode) {
  if (mode === 'blackjack') {
    return h('div.xm.xm-bj', { 'aria-hidden': 'true' },
      h('div.xm-lane', h('span.dg-who.w-dealer', icoEl('t_dealer', 14), h('span.dg-wl', 'Banca')), cardsAnim(['KD', '?'], 0.3), h('span.dg-tot', '¿?')),
      h('div.xm-lane', h('span.dg-who.w-you', icoEl('t_self', 14), h('span.dg-wl', 'Tú')), cardsAnim(['9S', '7H', '5C'], 0.9, 0.5), h('span.dg-tot.max', '21')),
      h('div.xm-goal', icoEl('trophy', 14), h('b', '21'), h('small', 'sin pasarte')));
  }
  return h('div.xm.xm-he', { 'aria-hidden': 'true' },
    h('div.xm-lane', h('span.dg-who.w-you', icoEl('t_self', 14), h('span.dg-wl', 'Tú')), cardsAnim(['AS', 'AD'], 0.3)),
    h('div.xm-lane', h('span.dg-who.w-board', icoEl('t_board', 14), h('span.dg-wl', 'Mesa')), cardsAnim(['AH', '7C', '7D', 'KS', '2C'], 1.0, 0.35)),
    h('div.xm-goal', icoEl('trophy', 14), h('b', 'Full'), h('small', 'la mejor de 5')));
}

/* ═════════════ Panel de ayuda (modal) ═════════════ */
export async function openHelp({ mode = null, tab = null } = {}) {
  const { openModal } = await import('../ui.js');
  const { ensureExplainCss } = await import('../tooltip.js');
  await ensureExplainCss();
  const key = mode === 'holdem' ? 'holdem' : mode === 'blackjack' ? 'blackjack' : null;
  const tabs = [['tirada', 'La Tirada', 'ether'], ['reglas', key === 'holdem' ? "Reglas del Hold'em" : key === 'blackjack' ? 'Reglas del Blackjack' : 'Reglas', 'book']];
  let cur = tab || 'tirada';
  let rulesMode = key || 'blackjack';
  const body = h('div.xl-body');
  const bar = h('div.xl-tabs', { role: 'tablist' });
  const sub = h('div.seg.xl-sub');
  const paint = () => {
    bar.replaceChildren(...tabs.map(([k, label, ic]) => h('button.xl-tab' + (cur === k ? '.on' : ''), { type: 'button', role: 'tab', 'aria-selected': String(cur === k), onclick: () => { cur = k; paint(); } }, icoEl(ic, 16), h('span', label))));
    sub.replaceChildren(...(cur === 'reglas' ? [['blackjack', 'Blackjack'], ["holdem", "Hold'em"]].map(([k, l]) => h('button', { type: 'button', class: rulesMode === k ? 'on' : '', onclick: () => { rulesMode = k; paint(); } }, l)) : []));
    sub.hidden = cur !== 'reglas' || !!key;
    body.replaceChildren(cur === 'tirada' ? legendTirada() : rulesMode === 'holdem' ? rulesHoldem() : rulesBlackjack());
  };
  paint();
  return openModal({ title: 'Cómo se juega', wide: true, className: 'xl-modal', content: h('div', bar, sub, body) });
}

/** Tira de iconos para el hub («Tu Tirada»): éter, presagio, derecho/invertido + botón de ayuda. */
export function tiradaLegend() {
  const c = (ic, t) => h('span.xchip.xl-chip', icoEl(ic, 14), h('span.xchip-t', t));
  return h('div.xhint.xlegend', { style: 'justify-content:center;margin-top:.9rem' },
    c('ether', 'Éter'), c('omen', 'Presagio'), c('up', 'Derecho'), c('down', 'Invertido'),
    h('button.xtopbtn', { type: 'button', title: 'Cómo funciona La Tirada', 'aria-label': 'Cómo funciona La Tirada', onclick: () => openHelp({ tab: 'tirada' }), html: icoEl('help', 20).innerHTML }));
}
