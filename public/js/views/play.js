// Elegir juego (Blackjack / Texas Hold'em) y luego Online u Offline.
// Las explicaciones son visuales: mini-ilustración de cada mesa, pasos con iconos y arcanos de ejemplo (con tooltip).
import { playingCardSVG } from '../assets.js';
import { h, fromHTML } from '../ui.js';
import { icon } from '../icons.js';
import { icoEl } from '../explain/dom.js';
import { modeIllustration, repChips, openHelp } from '../explain/legend.js';
import { ensureExplainCss } from '../tooltip.js';

export const title = 'Jugar';

const MODES = {
  blackjack: {
    name: 'Blackjack', tag: 'Veintiuna', cards: [{ r: 'A', s: 'S' }, { r: 'K', s: 'H' }],
    chips: [['trophy', 'Llega a 21'], ['skull', 'No te pases'], ['t_dealer', 'Gana a la banca']],
    steps: [['coin', 'Apuestas'], ['card', '2 cartas'], ['hand', 'Pedir o plantarte'], ['t_dealer', 'Juega la banca']],
  },
  holdem: {
    name: "Texas Hold'em", tag: 'Póquer', cards: [{ r: 'A', s: 'S' }, { r: 'A', s: 'D' }],
    chips: [['peek', '2 cartas ocultas'], ['board', '5 en la mesa'], ['trophy', 'Mejor mano de 5']],
    steps: [['blind', 'Ciegas'], ['card', '2 cartas'], ['board', 'Flop · Turn · River'], ['showdown', 'Showdown']],
  },
};

export function mount(root, { navigate }) {
  let mode = null;
  ensureExplainCss();
  const stage = h('div.play-stage');
  const wrap = h('div.page', h('div.page-title', h('h1', 'Elige tu juego'), h('div.xhint', { style: 'justify-content:center' }, [['rounds', 'Descansa'], ['omen', 'Presagio opcional'], ['up', 'Derecho'], ['down', 'Invertido']].map(([i, t]) => h('span.xchip', icoEl(i, 14), h('span.xchip-t', t))))), stage);
  root.append(wrap);

  const chipRow = (list) => h('div.xl-chips', list.map(([i, t]) => h('span.xchip.xl-chip', icoEl(i, 14), h('span.xchip-t', t))));

  const modeCard = (key) => {
    const m = MODES[key];
    const [a, b] = m.cards;
    return h('button.mode-card.noir' + (mode === key ? '.hot.sel' : ''), { type: 'button', onClick: () => { mode = key; render(); setTimeout(() => stage.querySelector('.how')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); } },
      h('div.mode-art', fromHTML(playingCardSVG(a), 'pc pc-a'), fromHTML(playingCardSVG(b), 'pc pc-b')),
      h('span.caps.dim.small', m.tag), h('h2', m.name), modeIllustration(key), chipRow(m.chips));
  };

  function render() {
    const modes = h('div.modes', modeCard('blackjack'), modeCard('holdem'));
    const out = [modes];
    if (mode) {
      const m = MODES[mode];
      out.push(
        h('div.divider', h('i')),
        h('div.how',
          h('h2.center.caps', { style: 'font-size:1rem;letter-spacing:.3em;color:var(--gold-hi)' }, `${m.name}: así se juega`),
          h('ol.xs', m.steps.map(([i, t]) => h('li', icoEl(i, 20), h('span', t)))),
          h('section.noir.xm-block', h('h3.panel-title', 'Los arcanos en esta mesa'), repChips(mode),
            h('div.xhint', { style: 'justify-content:center' },
              h('span.xchip.xl-chip.good', icoEl('up', 14), h('span.xchip-t', 'Derecho: te beneficia')),
              h('span.xchip.xl-chip.bad', icoEl('down', 14), h('span.xchip-t', 'Invertido: maldice')),
              h('button.btn.sm.ghost', { type: 'button', onClick: () => openHelp({ mode, tab: 'reglas' }) }, icoEl('book', 16), 'Reglas rápidas'))),
          h('h2.center.caps', { style: 'font-size:1rem;letter-spacing:.3em;color:var(--gold-hi);margin-top:1.4rem' }, '¿Cómo quieres jugar?'),
          h('div.how-grid',
            h('button.how-card.noir', { type: 'button', onClick: () => navigate('/rooms?mode=' + mode) },
              h('span.how-ico', { html: icon('globe', 40) }), h('h3', 'Online'),
              chipRow([['t_table', 'Con jugadores y bots'], ['coin', 'Apuestas Óbolos']]), h('span.btn.gold.sm', 'Ver salas')),
            h('button.how-card.noir', { type: 'button', onClick: () => navigate('/offline/' + mode) },
              h('span.how-ico', { html: icon('solo', 40) }), h('h3', 'Offline'),
              chipRow([['t_rival', 'Contra bots'], ['coin', 'Fichas de práctica']]), h('span.btn.sm', 'Empezar ya')))));
    }
    stage.replaceChildren(...out);
  }
  render();
}
