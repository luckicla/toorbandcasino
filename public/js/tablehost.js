// Monta la capa de la mesa (public/js/table/*) en un contenedor a pantalla completa.
import { socket } from './socket.js';
import { A } from './api.js';
import { store } from './store.js';
import { h, loading, errorState, toast, fmt } from './ui.js';

const CANDIDATES = ['/js/table/index.js', '/js/table/table.js', '/js/table/main.js', '/js/table/mount.js'];

async function loadMountTable() {
  let lastErr = null;
  for (const path of CANDIDATES) {
    try {
      const m = await import(path);
      if (typeof m.mountTable === 'function') return m.mountTable;
      if (typeof m.default === 'function') return m.default;
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('La mesa aún no está disponible.');
}

export async function mountTableView(root, { mode, online, roomId, onExit }) {
  const holder = h('div.table-host');
  const status = h('div.table-status', loading(online ? 'Tomando asiento…' : 'Preparando la mesa…'));
  root.append(holder, status);
  let dispose = null, dead = false;
  const offLeft = online ? socket.on('left', (m) => {
    if (m.refunded > 0) toast(`Has dejado la mesa. Se te devuelven ${fmt(m.refunded)} Óbolos.`, 'info', 4500);
    A.me().then((r) => store.setUser(r.user)).catch(() => {});
  }) : null;

  const fail = (err, retry) => { status.replaceChildren(h('div.noir.table-fail', errorState(err, retry), h('div.row.center', h('button.btn.sm.ghost', { type: 'button', onClick: () => onExit?.() }, 'Volver')))); };

  async function start() {
    status.replaceChildren(loading(online ? 'Tomando asiento…' : 'Preparando la mesa…'));
    let mountTable;
    try { mountTable = await loadMountTable(); } catch (e) { console.error(e); return fail('La mesa de juego no se ha podido cargar. Inténtalo de nuevo en unos instantes.', start); }
    if (dead) return;
    let useMode = mode;
    if (online) {
      const ok = await socket.ready(8000);
      if (dead) return;
      if (!ok) return fail('No hay conexión en tiempo real con el servidor.', start);
      // Entramos primero para conocer el modo de la sala y detectar errores (saldo, sala llena…) antes de montar la mesa.
      const info = await new Promise((res) => {
        const offR = socket.on('room', (m) => done({ room: m.room }));
        const offE = socket.on('error', (m) => done({ error: m.error || 'No se pudo entrar en la sala.' }));
        const t = setTimeout(() => done({}), 6000);
        function done(r) { clearTimeout(t); offR(); offE(); res(r); }
        socket.send({ t: 'join', roomId });
      });
      if (dead) return;
      if (info.error) return fail(info.error, start);
      useMode = info.room?.mode || useMode;
    }
    if (dead) return;
    try {
      const res = await mountTable(holder, { mode: useMode, online: !!online, roomId, socket: online ? socket : undefined, onExit });
      dispose = res;
      status.remove();
    } catch (e) { console.error(e); fail(e?.message || 'La mesa se ha roto.', start); }
  }
  await start();

  return async () => {
    dead = true;
    try {
      if (typeof dispose === 'function') await dispose();
      else if (dispose?.destroy) await dispose.destroy();
      else if (dispose?.unmount) await dispose.unmount();
      else if (dispose?.dispose) await dispose.dispose();
    } catch (e) { console.error(e); }
    offLeft?.();
    if (online) A.me().then((r) => store.setUser(r.user)).catch(() => {});
    holder.remove();
  };
}
