// Perfil público de otro jugador + acciones de amistad.
import { A } from '../api.js';
import { socket } from '../socket.js';
import { statsBlock } from '../statsview.js';
import { h, avatar, toast, toastError, loading, errorState, confirmDialog, busy } from '../ui.js';
import { icon } from '../icons.js';

export const title = (info) => '@' + (info?.params?.username || '');

export function mount(root, { params, navigate }) {
  const username = params.username;
  const page = h('div.page.page-narrow.stack');
  root.append(page);
  page.append(loading('Buscando su rastro…'));
  let u = null;

  async function load() {
    try { const r = await A.user(username); u = r.user; paint(); }
    catch (e) { page.replaceChildren(errorState(e.status === 404 ? 'No existe ningún jugador con ese nombre.' : e, e.status === 404 ? null : load), h('div.row.center', h('a.btn.sm', { href: '#/friends' }, 'Buscar jugadores'))); }
  }

  function actions() {
    const f = u.friendship;
    const act = (label, kind, fn, ico) => { const b = h('button.btn.sm' + (kind ? '.' + kind : ''), { type: 'button' }, ico && h('span', { html: icon(ico, 16) }), label); b.addEventListener('click', busy(b, async () => { try { await fn(); } catch (e) { toastError(e); } })); return b; };
    if (f === 'self') return [h('a.btn.sm', { href: '#/profile' }, 'Editar mi perfil')];
    if (f === 'none') return [act('Añadir amigo', 'gold', async () => { await A.friendRequest(u.username); u.friendship = 'outgoing'; toast('Solicitud enviada.', 'ok'); paint(); }, 'plus')];
    if (f === 'outgoing') return [h('button.btn.sm', { type: 'button', disabled: true }, h('span', { html: icon('clock', 16) }), 'Pendiente'), act('Cancelar solicitud', 'ghost', async () => { await A.friendRemove(u.username); u.friendship = 'none'; toast('Solicitud cancelada.', 'info'); paint(); })];
    if (f === 'incoming') return [act('Aceptar', 'gold', async () => { await A.friendAccept(u.username); u.friendship = 'friends'; toast(`Ahora ${u.displayName || u.username} es tu amigo.`, 'ok'); paint(); }, 'check'),
      act('Rechazar', 'ghost', async () => { await A.friendDecline(u.username); u.friendship = 'none'; paint(); })];
    if (f === 'friends') {
      const out = [];
      const pres = socket.presence.get(u.username);
      if (pres?.roomId) out.push(h('a.btn.sm.gold', { href: '#/table/' + encodeURIComponent(pres.roomId) }, 'Unirse a su mesa'));
      out.push(act('Eliminar amigo', 'ghost', async () => {
        if (!(await confirmDialog({ title: 'Eliminar amigo', text: `¿Quitar a ${u.displayName || u.username} de tus amigos?`, confirmLabel: 'Eliminar', danger: true }))) return;
        await A.friendRemove(u.username); u.friendship = 'none'; toast('Amigo eliminado.', 'info'); paint();
      }, 'trash'));
      return out;
    }
    return [];
  }

  function paint() {
    const f = u.friendship;
    page.replaceChildren(
      h('section.parch.profile-head',
        h('div.profile-id', avatar(u, 120, 'xl'),
          h('div', h('h2', u.displayName || u.username), h('p.dim', { style: 'margin:0' }, '@' + u.username),
            h('div.row', { style: 'gap:.5rem;margin-top:.6rem' }, h('span.chip', 'Nivel ' + (u.level ?? 1)), f === 'friends' && h('span.chip.ok', 'Amigo'), f === 'incoming' && h('span.chip.crimson', 'Quiere ser tu amigo')))),
        u.bio ? h('p.profile-bio', u.bio) : h('p.profile-bio.faint', 'Este jugador aún no ha escrito nada.')),
      h('div.row.center.profile-actions', actions()),
      h('section.noir', h('h3.panel-title', 'Gestas'), statsBlock(u.stats)));
  }
  load();
}
