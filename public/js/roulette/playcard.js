// Tarjeta «Ruleta» y su explicación en la pantalla Jugar (views/play.js). Mantiene todo lo de la ruleta fuera del archivo compartido.
import { h } from '../ui.js';
import { icon } from '../icons.js';
import { icoEl } from '../explain/dom.js';

let cssDone = false;
function ensureCss() {
  if (cssDone) return; cssDone = true;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../../css/roulette-play.css', import.meta.url).href; document.head.append(l);
}
const chipRow = (list) => h('div.xl-chips', list.map(([i, t]) => h('span.xchip.xl-chip', icoEl(i, 14), h('span.xchip-t', t))));

/** Tarjeta de modo. onPick() la selecciona (se muestra su explicación debajo). */
export function rouletteCard({ selected = false, onPick } = {}) {
  ensureCss();
  const img = h('img.rl-card-img', { alt: '', width: 220, height: 170, draggable: 'false' });
  Promise.all([import('../../shared/art/roulette/card.js'), import('../../shared/art/cache.js')]).then(([c, k]) => { img.src = k.svgImageUrl(c.rouletteCardSVG.raw(), { allowText: false }); }).catch(() => {});
  return h('button.mode-card.noir.rl-mode' + (selected ? '.hot.sel' : ''), { type: 'button', onClick: onPick },
    h('div.mode-art.rl-art', img),
    h('span.caps.dim.small', 'Multijugador'), h('h2', 'Ruleta'),
    h('p', 'La Rueda del Destino: ruleta europea con física de la bola, tapete místico y mesas de hasta 8 jugadores.'),
    chipRow([['coin', 'Fichas arrastrables'], ['t_table', 'Hasta 8 en mesa'], ['omen', 'Giro compartido']]));
}

/** Explicación y botones Online / Offline. */
export function rouletteHow({ navigate }) {
  ensureCss();
  const steps = [['coin', 'Colocas fichas'], ['rounds', 'No va más'], ['omen', 'Gira la bola'], ['trophy', 'Cobras si cae']];
  return h('div.how',
    h('h2.center.caps', { style: 'font-size:1rem;letter-spacing:.3em;color:var(--gold-hi)' }, 'Ruleta: así se juega'),
    h('ol.xs', steps.map(([i, t]) => h('li', icoEl(i, 20), h('span', t)))),
    h('section.noir.xm-block.rl-howbox',
      h('h3.panel-title', 'Una mesa honrada'),
      h('ul.rl-howlist',
        h('li', 'Ruleta europea, un solo 0. Pleno 35 a 1, caballo 17, transversal 11, cuadro 8, seisena 5, docenas y columnas 2, simples 1.'),
        h('li', 'Todas las apuestas tienen la misma ventaja de la casa (1 de 37): ninguna es mejor que otra. Cada giro es independiente.'),
        h('li', 'El número lo decide el servidor. Todos ven la misma bola y celebran los premios de la mesa.')),
      h('div.xhint', { style: 'justify-content:center' }, h('span.xchip.xl-chip', icoEl('refund', 14), h('span.xchip-t', 'Moneda ficticia: Óbolos sin valor real')))),
    h('h2.center.caps', { style: 'font-size:1rem;letter-spacing:.3em;color:var(--gold-hi);margin-top:1.4rem' }, '¿Cómo quieres jugar?'),
    h('div.how-grid',
      h('button.how-card.noir', { type: 'button', onClick: () => navigate('/rooms?mode=roulette') },
        h('span.how-ico', { html: icon('globe', 40) }), h('h3', 'Online'), chipRow([['t_table', 'Mesas públicas y privadas'], ['coin', 'Apuestas Óbolos']]), h('span.btn.gold.sm', 'Ver salas')),
      h('button.how-card.noir', { type: 'button', onClick: () => navigate('/offline/roulette') },
        h('span.how-ico', { html: icon('solo', 40) }), h('h3', 'Offline'), chipRow([['t_rival', 'Con jugadores simulados'], ['coin', 'Fichas de práctica']]), h('span.btn.sm', 'Empezar ya'))));
}
