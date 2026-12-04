// #/offline/:mode — práctica contra bots, a pantalla completa. Antes de empezar se elige qué se ve de las cartas de los rivales.
import { mountTableView } from '../tablehost.js';
import { openModal, h } from '../ui.js';
import { revealPicker, getSavedReveal, saveReveal } from '../reveal.js';
import { deckPicker, loadMyDecks } from '../roomdeck.js';
import { equippedDeck } from '../decks.js';
import { omenSwitch } from '../omenopt.js';

export const title = 'Práctica';
export const fullscreen = true;

// Ruleta («La Rueda del Destino»): sin cartas ni barajas; solo se elige la ficha mínima de la mesa de práctica.
function mountRoulettePractice(root, { navigate }) {
  let stakes = 'low', dead = false, dispose = null, modal = null;
  const names = { low: 'Ficha mínima 10 Óbolos', mid: 'Ficha mínima 50 Óbolos', high: 'Ficha mínima 250 Óbolos' };
  const sel = h('select.input', { 'aria-label': 'Apuestas de la mesa', onChange: (e) => { stakes = e.target.value; } }, Object.entries(names).map(([k, v]) => h('option', { value: k }, v)));
  modal = openModal({
    title: 'Mesa de práctica · La Rueda del Destino', dismissible: false,
    content: h('div', h('p', 'Ruleta europea contra el azar y algunos jugadores simulados. Las fichas de práctica no tocan tu saldo.'), h('div.field', h('span.field-label', 'Apuestas'), sel)),
    actions: [
      { label: 'Volver', kind: 'ghost', onClick: () => { navigate('/play'); } },
      { label: 'Empezar', kind: 'gold', onClick: async () => {
        const d = await mountTableView(root, { mode: 'roulette', online: false, stakes, onExit: () => navigate('/play') });
        if (dead) await d?.(); else dispose = d;
      } },
    ],
  });
  return async () => { dead = true; modal?.close(); await dispose?.(); };
}

export function mount(root, { params, navigate }) {
  if (params.mode === 'roulette') return mountRoulettePractice(root, { navigate });
  const mode = params.mode === 'holdem' ? 'holdem' : 'blackjack';
  let reveal = getSavedReveal(mode);
  let omen = false;
  let dead = false, dispose = null, modal = null;
  const picker = revealPicker(reveal, (v) => { reveal = v; });
  let deck = equippedDeck(); // baraja de la mesa de práctica: la equipada, o la que elijas entre las tuyas
  const deckSel = deckPicker({ value: deck, onChange: (d) => { deck = d; } });
  loadMyDecks().then(({ owned }) => { if (!dead) { deckSel.setOwned(owned); deck = deckSel.value; } }).catch(() => {});
  modal = openModal({
    title: 'Mesa de práctica', dismissible: false,
    content: h('div', h('div.field', h('span.field-label', 'Cartas de los rivales'), picker), h('div.field', h('span.field-label', 'Baraja de la mesa'), deckSel), h('div.field', omenSwitch(omen, (v) => { omen = v; }))),
    actions: [
      { label: 'Volver', kind: 'ghost', onClick: () => { navigate('/play'); } },
      { label: 'Empezar', kind: 'gold', onClick: async () => {
        saveReveal(mode, reveal);
        const d = await mountTableView(root, { mode, online: false, reveal, deck, omen, onExit: () => navigate('/play') });
        if (dead) await d?.(); else dispose = d;
      } },
    ],
  });
  return async () => { dead = true; modal?.close(); await dispose?.(); };
}
