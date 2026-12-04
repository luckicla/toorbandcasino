// #/offline/:mode — práctica contra bots, a pantalla completa. Antes de empezar se elige qué se ve de las cartas de los rivales.
import { mountTableView } from '../tablehost.js';
import { openModal, h } from '../ui.js';
import { revealPicker, getSavedReveal, saveReveal } from '../reveal.js';

export const title = 'Práctica';
export const fullscreen = true;

export function mount(root, { params, navigate }) {
  const mode = params.mode === 'holdem' ? 'holdem' : 'blackjack';
  let reveal = getSavedReveal(mode);
  let dead = false, dispose = null, modal = null;
  const picker = revealPicker(reveal, (v) => { reveal = v; });
  modal = openModal({
    title: 'Mesa de práctica', dismissible: false,
    content: h('div', h('div.field', h('span.field-label', 'Cartas de los rivales'), picker)),
    actions: [
      { label: 'Volver', kind: 'ghost', onClick: () => { navigate('/play'); } },
      { label: 'Empezar', kind: 'gold', onClick: async () => {
        saveReveal(mode, reveal);
        const d = await mountTableView(root, { mode, online: false, reveal, onExit: () => navigate('/play') });
        if (dead) await d?.(); else dispose = d;
      } },
    ],
  });
  return async () => { dead = true; modal?.close(); await dispose?.(); };
}
