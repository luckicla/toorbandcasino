// Ventanas informativas de la ruleta: cómo se juega y recuento de números. Todo con aviso fijo de azar y moneda ficticia.
import { h, openModal, fmt } from '../ui.js';
import { PAYS, KIND_NAME, colorOf, COLOR_ES, chanceOf, RTP, SERIES_INFO } from '../../shared/roulette.js';

const NOTICE = 'Cada giro es independiente; la rueda no tiene memoria.';
const pct = (x) => (Math.round(x * 1000) / 10).toString().replace('.', ',') + ' %';

export function openHelp(cfg = {}) {
  const rows = [
    ['straight', 'Un número', [17]], ['split', 'Dos números contiguos', [17, 20]], ['street', 'Tres de una fila', [16, 17, 18]],
    ['corner', 'Cuatro en cuadro', [17, 18, 20, 21]], ['sixline', 'Dos filas (seis números)', [16, 17, 18, 19, 20, 21]],
    ['dozen', 'Docena (12 números)', [2]], ['column', 'Columna (12 números)', [1]],
    ['red', 'Rojo o negro', []], ['odd', 'Par o impar', []], ['low', 'Falta (1-18) o pasa (19-36)', []],
  ];
  const chance = (kind, nums) => (kind === 'dozen' || kind === 'column' ? 12 / 37 : chanceOf(kind, nums));
  const table = h('table.rl-help-t', h('thead', h('tr', h('th', 'Apuesta'), h('th', 'Paga'), h('th', 'Probabilidad'))),
    h('tbody', rows.map(([kind, desc, nums]) => h('tr', h('td', h('b', KIND_NAME[kind].replace(/ \(.*/, '')), h('small', desc)), h('td', `${PAYS[kind]} a 1`), h('td', pct(kind === 'red' || kind === 'odd' || kind === 'low' ? 18 / 37 : chance(kind, nums)))))));
  const content = h('div.rl-help',
    h('p', 'Ruleta europea con un solo 0. Coloca fichas en el tapete antes de que acabe el tiempo; cuando se cierran las apuestas, la bola cae en un número y se pagan las apuestas ganadoras.'),
    h('h4', 'Cómo apostar'),
    h('ul', h('li', 'Arrastra una ficha al tapete, o elige una ficha y toca una casilla. Las zonas entre números son caballos, cuadros, transversales y seisenas.'),
      h('li', 'Clic derecho o pulsación larga sobre tus fichas para quitar una. «Deshacer», «Borrar», «Repetir» y «Doblar» te ahorran tiempo; «Series» coloca varias fichas a la vez.'),
      h('li', 'Pulsa «Listo» cuando termines: si todos están listos, la ronda se acorta. Atajos: 1-4 elige ficha, Z deshacer, C borrar, R repetir, D doblar, Enter listo.')),
    h('h4', 'Pagos'),
    table,
    h('p.rl-help-s', `Todas las apuestas tienen la misma ventaja de la casa (1 de cada 37; retorno esperado ${pct(RTP)}). Ninguna apuesta es «mejor» que otra.`),
    h('h4', 'Límites de esta mesa'),
    h('ul', h('li', `Ficha mínima: ${fmt(cfg.base || 10)} Óbolos. Fichas: ${(cfg.chips || [10, 50, 100, 250]).map(fmt).join(' · ')}.`),
      h('li', `Máximo por casilla interior: ${fmt(cfg.maxInside || 100)}; exterior: ${fmt(cfg.maxOutside || 500)}; por ronda: ${fmt(cfg.maxTotal || 1000)}.`)),
    h('h4', 'Series'),
    h('ul', ['voisins', 'orphans', 'tiers', 'neighbors'].map((k) => h('li', h('b', SERIES_INFO[k].name + ': '), SERIES_INFO[k].desc + '.'))),
    h('p.rl-help-n', 'Moneda ficticia: los Óbolos no tienen valor real ni se pueden canjear. ' + NOTICE));
  openModal({ title: 'La Rueda del Destino', content, wide: true, actions: [{ label: 'Entendido', kind: 'gold' }] });
}

export function openStats(history, cfg = {}) {
  const counts = new Array(37).fill(0);
  for (const n of history) if (n >= 0 && n <= 36) counts[n]++;
  const max = Math.max(1, ...counts);
  const total = history.length;
  const grid = h('div.rl-stats-g', counts.map((c, n) => h('div.rl-stat', { title: `${n}: ${c}` }, h('i', { style: { height: (c / max) * 100 + '%' } }), h('b.' + colorOf(n), String(n)), h('small', String(c)))));
  const by = (f) => history.filter(f).length;
  const groups = [
    ['Rojo', by((n) => colorOf(n) === 'red')], ['Negro', by((n) => colorOf(n) === 'black')], ['Cero', by((n) => n === 0)],
    ['Impar', by((n) => n > 0 && n % 2 === 1)], ['Par', by((n) => n > 0 && n % 2 === 0)],
    ['1-18', by((n) => n >= 1 && n <= 18)], ['19-36', by((n) => n >= 19)],
    ['1ª docena', by((n) => n >= 1 && n <= 12)], ['2ª docena', by((n) => n >= 13 && n <= 24)], ['3ª docena', by((n) => n >= 25)],
  ];
  const content = h('div.rl-stats',
    h('p.rl-stats-n', NOTICE + ' Este recuento es solo informativo: no predice nada.'),
    total ? h('div', h('div.rl-stats-t', `Últimos ${total} números de esta mesa`), grid, h('div.rl-groups', groups.map(([k, v]) => h('span.rl-grp', h('small', k), h('b', String(v)))))) : h('p', 'Aún no ha girado la rueda en esta mesa.'));
  openModal({ title: 'Números de la mesa', content, wide: true, actions: [{ label: 'Cerrar', kind: 'gold' }] });
}
