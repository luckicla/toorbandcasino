// Amigos: búsqueda, solicitudes y lista con presencia en tiempo real.
import { A } from '../api.js';
import { socket } from '../socket.js';
import { h, toast, toastError, loading, errorState, emptyState, debounce, busy, confirmDialog } from '../ui.js';
import { icon } from '../icons.js';
import { avatarWithFrame, titleUnder } from '../cosmeticsui.js';

export const title = 'Amigos';

export function mount(root, { navigate }) {
  let data = null, alive = true, poll = 0;
  const page = h('div.page.page-narrow.stack');
  root.append(page);

  const searchIn = h('input.input', { type: 'search', placeholder: 'Buscar por nombre de usuario…', autocomplete: 'off', 'aria-label': 'Buscar jugador', maxlength: '20' });
  const results = h('div.f-results');
  const lists = h('div.stack');

  const known = () => new Set([...(data?.friends || []), ...(data?.incoming || []), ...(data?.outgoing || [])].map((u) => u.username));
  const statusOf = (u) => {
    if (data?.friends.some((f) => f.username === u)) return 'friends';
    if (data?.incoming.some((f) => f.username === u)) return 'incoming';
    if (data?.outgoing.some((f) => f.username === u)) return 'outgoing';
    return 'none';
  };

  const userRow = (u, right, extra) => h('div.f-row', { onClick: (e) => { if (!e.target.closest('button, a.btn')) navigate('/u/' + encodeURIComponent(u.username)); }, role: 'link', tabindex: '0', onKeydown: (e) => { if (e.key === 'Enter') navigate('/u/' + encodeURIComponent(u.username)); } },
    avatarWithFrame(u, 46, '', { animate: false }), h('div.f-main', h('b', u.displayName || u.username), titleUnder(u, 18), h('small.dim', '@' + u.username, extra && ' · ', extra)), h('div.f-right', right));

  const act = (label, kind, fn, ico, withText) => { const b = h('button.btn.sm' + (kind ? '.' + kind : '') + (withText ? '.has-label' : ''), { type: 'button', title: label, 'aria-label': label }, ico ? h('span', { html: icon(ico, 16) }) : null, (!ico || withText) ? label : null); b.addEventListener('click', busy(b, async () => { try { await fn(); } catch (e) { toastError(e); } })); return b; };

  /* ── Búsqueda ── */
  const doSearch = debounce(async () => {
    const q = searchIn.value.trim();
    if (q.length < 2) { results.replaceChildren(q ? h('p.hint.center', 'Escribe al menos 2 letras.') : ''); return; }
    results.replaceChildren(loading('Buscando…'));
    try {
      const { users } = await A.users(q);
      if (searchIn.value.trim() !== q) return;
      if (!users.length) { results.replaceChildren(h('p.dim.center', `Ningún jugador responde a «${q}».`)); return; }
      results.replaceChildren(h('div.f-list', users.map((u) => {
        const st = statusOf(u.username);
        let btn;
        if (st === 'friends') btn = h('span.chip.ok', 'Amigo');
        else if (st === 'outgoing') btn = h('span.chip', 'Pendiente');
        else if (st === 'incoming') btn = act('Aceptar', 'gold', async () => { await A.friendAccept(u.username); toast('Amistad sellada.', 'ok'); await refresh(); doSearch(); });
        else btn = act('Añadir', 'gold', async () => { await A.friendRequest(u.username); toast(`Solicitud enviada a ${u.displayName || u.username}.`, 'ok'); await refresh(); doSearch(); }, 'plus', true);
        return userRow(u, btn);
      })));
    } catch (e) { results.replaceChildren(errorState(e, doSearch)); }
  }, 320);
  searchIn.addEventListener('input', doSearch);

  /* ── Listas ── */
  const merged = () => (data?.friends || []).map((f) => { const p = socket.presence.get(f.username); return p ? { ...f, online: p.online, roomId: p.roomId } : f; })
    .sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0) || (a.displayName || a.username).localeCompare(b.displayName || b.username));

  function paintLists() {
    if (!data) return;
    const out = [];
    if (data.incoming.length) out.push(h('section.noir', h('h3.panel-title', `Solicitudes recibidas · ${data.incoming.length}`), h('div.f-list', data.incoming.map((u) =>
      userRow(u, [act('Aceptar', 'gold', async () => { await A.friendAccept(u.username); toast(`${u.displayName || u.username} es ahora tu amigo.`, 'ok'); await refresh(); }, 'check'),
        act('Rechazar', 'ghost', async () => { await A.friendDecline(u.username); await refresh(); }, 'close')])))));
    if (data.outgoing.length) out.push(h('section.noir', h('h3.panel-title', `Solicitudes enviadas · ${data.outgoing.length}`), h('div.f-list', data.outgoing.map((u) =>
      userRow(u, act('Cancelar', 'ghost', async () => { await A.friendRemove(u.username); toast('Solicitud cancelada.', 'info'); await refresh(); }), 'Pendiente')))));
    const fr = merged();
    const online = fr.filter((f) => f.online).length;
    out.push(h('section.noir', h('h3.panel-title', `Tus amigos · ${online}/${fr.length} en línea`),
      fr.length ? h('div.f-list', fr.map((f) => userRow(f, [
        f.roomId && h('a.btn.sm.gold', { href: '#/table/' + encodeURIComponent(f.roomId) }, 'Unirse'),
        act('Eliminar', 'ghost', async () => { if (await confirmDialog({ title: 'Eliminar amigo', text: `¿Quitar a ${f.displayName || f.username} de tus amigos?`, confirmLabel: 'Eliminar', danger: true })) { await A.friendRemove(f.username); await refresh(); } }, 'trash')],
        h('span.pres', h('span.dot' + (f.online ? '.on' : '')), f.roomId ? 'En una mesa' : f.online ? 'En línea' : 'Desconectado'))))
        : emptyState('Aún no tienes amigos.', 'Busca a un jugador por su nombre de usuario y envíale una solicitud.')));
    lists.replaceChildren(...out);
  }

  async function refresh() {
    try { data = await A.friends(); data.friends ||= []; data.incoming ||= []; data.outgoing ||= []; paintLists(); }
    catch (e) { if (!data) lists.replaceChildren(errorState(e, refresh)); else if (alive) toastError(e); }
  }

  page.append(h('div.page-title', h('h1', 'Amigos'), h('p', 'Buena compañía para una mala racha.')),
    h('section.noir', h('h3.panel-title', 'Buscar jugadores'), h('div.search-wrap', h('span', { html: icon('search', 20) }), searchIn), results), lists);
  lists.append(loading('Llamando a tus amigos…'));
  refresh();
  const offP = socket.onPresence(() => paintLists());
  poll = setInterval(() => { if (!document.hidden) refresh(); }, 20000);
  return () => { alive = false; clearInterval(poll); offP(); doSearch.cancel(); };
}
