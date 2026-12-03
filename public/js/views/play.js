// Elegir juego (Blackjack / Texas Hold'em) y luego Online u Offline.
import { playingCardSVG } from '../assets.js';
import { h, fromHTML } from '../ui.js';
import { icon } from '../icons.js';

export const title = 'Jugar';

const MODES = {
  blackjack: { name: 'Blackjack', tag: 'Veintiuna', desc: 'Acércate a 21 sin pasarte. Los Arcanos tuercen el destino de la banca… o el tuyo.', cards: [{ r: 'A', s: 'S' }, { r: 'K', s: 'H' }] },
  holdem: { name: "Texas Hold'em", tag: 'Póquer', desc: 'Dos cartas ocultas, cinco en la mesa. Farolea, apuesta y deja que el Presagio decida.', cards: [{ r: 'A', s: 'S' }, { r: 'A', s: 'D' }] },
};

export function mount(root, { navigate }) {
  let mode = null;
  const stage = h('div.play-stage');
  const wrap = h('div.page', h('div.page-title', h('h1', 'Elige tu juego'), h('p', 'Dos mesas, un mismo destino.')), stage);
  root.append(wrap);

  const modeCard = (key) => {
    const m = MODES[key];
    const [a, b] = m.cards;
    return h('button.mode-card.noir' + (mode === key ? '.hot.sel' : ''), { type: 'button', onClick: () => { mode = key; render(); setTimeout(() => stage.querySelector('.how')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); } },
      h('div.mode-art', fromHTML(playingCardSVG(a), 'pc pc-a'), fromHTML(playingCardSVG(b), 'pc pc-b')),
      h('span.caps.dim.small', m.tag), h('h2', m.name), h('p', m.desc));
  };

  function render() {
    const modes = h('div.modes', modeCard('blackjack'), modeCard('holdem'));
    const out = [modes];
    if (mode) {
      const m = MODES[mode];
      out.push(
        h('div.divider', h('i')),
        h('div.how', h('h2.center.caps', { style: 'font-size:1rem;letter-spacing:.3em;color:var(--gold-hi)' }, `${m.name}: ¿cómo quieres jugar?`),
          h('div.how-grid',
            h('button.how-card.noir', { type: 'button', onClick: () => navigate('/rooms?mode=' + mode) },
              h('span.how-ico', { html: icon('globe', 40) }), h('h3', 'Online'), h('p', 'Salas con otros jugadores y bots. Apuestas con tus Óbolos.'), h('span.btn.gold.sm', 'Ver salas')),
            h('button.how-card.noir', { type: 'button', onClick: () => navigate('/offline/' + mode) },
              h('span.how-ico', { html: icon('solo', 40) }), h('h3', 'Offline'), h('p', 'Práctica contra bots, aquí mismo. Fichas de práctica: no gastas Óbolos.'), h('span.btn.sm', 'Empezar ya')))));
    }
    stage.replaceChildren(...out);
  }
  render();
}
