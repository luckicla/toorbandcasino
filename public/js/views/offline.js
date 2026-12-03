// #/offline/:mode — práctica contra bots, a pantalla completa.
import { mountTableView } from '../tablehost.js';

export const title = 'Práctica';
export const fullscreen = true;

export function mount(root, { params, navigate }) {
  const mode = params.mode === 'holdem' ? 'holdem' : 'blackjack';
  return mountTableView(root, { mode, online: false, onExit: () => navigate('/play') });
}
