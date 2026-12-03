// #/table/:roomId — mesa online a pantalla completa.
import { mountTableView } from '../tablehost.js';

export const title = 'Mesa';
export const fullscreen = true;

export function mount(root, { params, navigate }) {
  return mountTableView(root, { online: true, roomId: params.roomId, onExit: () => navigate('/rooms') });
}
