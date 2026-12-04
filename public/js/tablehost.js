// Monta la capa de la mesa (public/js/table/*) en un contenedor a pantalla completa.
import { socket } from './socket.js';
import { A } from './api.js';
import { store } from './store.js';
import { h, loading, errorState, toast, fmt, confirmDialog } from './ui.js';
import { setLeaveGuard } from './leaveguard.js';
import { showModeIntro, showModeOutro } from './modeintro.js';

const CANDIDATES = ['./table/index.js', './table/table.js', './table/main.js', './table/mount.js'];
const JOIN_WAIT_MS = 20_000;     // máximo esperando sala/error al sentarse (Supabase tiene sus propios tiempos por debajo)
const STATE_WATCH_MS = 5_000;    // sin estado tras montar la mesa: se reenvía el join (idempotente) y, al tercer intento, botón de reintento
const LEFT_REASONS = {
  closed: 'La sala se ha cerrado.', disconnected: 'Te has desconectado de la mesa.', afk: 'Te has retirado por inactividad.',
  busted: 'Te has quedado sin fichas.', kicked: 'Te han retirado de la mesa.', shutdown: 'El servidor se está reiniciando.',
  full: 'La sala está llena.', error: 'No se ha podido mantener tu asiento.',
};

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

export async function mountTableView(root, { mode, online, roomId, onExit, reveal, omen, deck, stakes }) {
  const holder = h('div.table-host');
  const status = h('div.table-status', loading(online ? 'Tomando asiento…' : 'Preparando la mesa…'));
  root.append(holder, status);
  let dispose = null, dead = false, leaving = false;
  const overlays = [];             // avisos sobre la mesa (anfitrión reconectando, sin respuesta)
  let hostTimer = 0, watchTimer = 0, offState = null;
  const clearHostWait = () => { clearInterval(hostTimer); hostTimer = 0; const i = overlays.findIndex((o) => o.dataset.kind === 'host'); if (i >= 0) overlays.splice(i, 1)[0].remove(); };
  const cover = (kind, ...kids) => h('div', {
    dataset: { kind }, role: 'status', 'aria-live': 'polite',
    style: { position: 'fixed', inset: '0', zIndex: '9500', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '12px', padding: '24px', textAlign: 'center', background: 'rgba(8,6,14,.82)', color: '#eadfc4', font: '600 18px/1.4 Georgia, serif' },
  }, ...kids);
  // El anfitrión (que ejecuta la mesa en su navegador) recarga: mesa congelada y cuenta atrás hasta que vuelva o se cierre la sala.
  function showHostWait(until) {
    clearHostWait();
    const n = h('strong', { style: { fontSize: '34px' } }, '');
    const box = cover('host', h('div', 'El anfitrión se está reconectando…'), n, h('div', { style: { fontSize: '14px', opacity: '.75' } }, 'La mesa está en pausa. Si no vuelve, la sala se cierra y recuperas tus fichas.'));
    const tick = () => { n.textContent = `${Math.max(0, Math.ceil((until - Date.now()) / 1000))} s`; };
    tick(); hostTimer = setInterval(tick, 250);
    overlays.push(box); root.append(box);
  }
  const offHost = online ? socket.on('host', (m) => { if (dead) return; if (m.state === 'reconnecting') showHostWait(m.until || Date.now() + (m.ms || 30000)); else clearHostWait(); }) : null;
  const offLeft = online ? socket.on('left', (m) => {
    setLeaveGuard(null);
    clearHostWait();
    const why = m.reason && m.reason !== 'leave' ? LEFT_REASONS[m.reason] : '';
    if (why) toast(`${why}${m.refunded > 0 ? ` Se te devuelven ${fmt(m.refunded)} Óbolos.` : ''}`, 'info', 5500);
    else if (m.refunded > 0) toast(`Has dejado la mesa. Se te devuelven ${fmt(m.refunded)} Óbolos.`, 'info', 4500);
    A.me().then((r) => store.setUser(r.user)).catch(() => {});
    // Expulsión/cierre desde fuera: la mesa ya no tiene asiento, se vuelve a las salas (tras dejar leer el aviso).
    if (why && !leaving && !dead) setTimeout(() => { if (!dead && !leaving) { leaving = true; onExit?.(); } }, 2500);
  }) : null;

  let introDone = null;
  const endIntro = (o) => { try { introDone?.(o); } catch { /* */ } introDone = null; };
  const fail = (err, retry) => { endIntro({ now: true }); status.replaceChildren(h('div.noir.table-fail', errorState(err, retry), h('div.row.center', h('button.btn.sm.ghost', { type: 'button', onClick: () => onExit?.() }, 'Volver')))); };

  async function start() {
    if (!introDone) introDone = showModeIntro(mode || 'blackjack', { label: online ? 'En línea' : 'Práctica', socket: online ? socket : null, wait: online ? 10 : 0 });
    status.replaceChildren(loading(online ? 'Tomando asiento…' : 'Preparando la mesa…'));
    let mountTable;
    try { mountTable = await loadMountTable(); } catch (e) { console.error(e); return fail('La mesa de juego no se ha podido cargar. Inténtalo de nuevo en unos instantes.', start); }
    if (dead) return;
    let useMode = mode;
    let roomDeck = deck || null;   // baraja de la sala: online la dicta la sala; en práctica, la elegida
    if (online) {
      const ok = await socket.ready(8000);
      if (dead) return;
      if (!ok) return fail('No hay conexión en tiempo real con el servidor.', start);
      // Entramos primero para conocer el modo de la sala y detectar errores (saldo, sala llena…) antes de montar la mesa.
      const info = await new Promise((res) => {
        const offR = socket.on('room', (m) => done({ room: m.room }));
        const offE = socket.on('error', (m) => done({ error: m.error || 'No se pudo entrar en la sala.' }));
        const offL = socket.on('left', (m) => { if (m.reason && m.reason !== 'leave') done({ error: LEFT_REASONS[m.reason] || 'No se pudo entrar en la sala.' }); });
        // Si el anfitrión está recargando, hay cuenta atrás: se espera hasta que acabe.
        const offH = socket.on('host', (m) => { if (m.state === 'reconnecting') { clearTimeout(t); t = setTimeout(() => done({}), (m.ms || 30000) + 8000); } });
        let t = setTimeout(() => done({}), JOIN_WAIT_MS);
        function done(r) { clearTimeout(t); offR(); offE(); offL(); offH(); res(r); }
        socket.send({ t: 'join', roomId });
      });
      if (dead) return;
      if (info.error) return fail(info.error, start);
      // Sin sala ni error: nada ha contestado. No se monta una mesa a ciegas (modo equivocado, «Tomando asiento…» eterno).
      if (!info.room) return fail('La mesa no responde. Comprueba tu conexión e inténtalo de nuevo.', start);
      useMode = info.room?.mode || useMode;
      if (info.room?.deck) roomDeck = info.room.deck;
      try { introDone?.setRoom?.(info.room); } catch { /* */ }
    }
    if (dead) return;
    try {
      const askLeave = () => confirmDialog({
        title: 'Salir de la mesa',
        text: online ? (useMode === 'roulette' ? 'Si te levantas, recuperas las fichas que tienes en la mesa. Las apuestas de la ronda en curso que aún no han girado se te devuelven.' : 'Si te levantas ahora, la mano en curso se da por perdida y recuperas el resto de tus fichas.') : '¿Seguro que quieres dejar la partida de práctica?',
        confirmLabel: 'Salir', cancelLabel: 'Seguir jugando', danger: true,
      });
      const exitTable = () => { leaving = true; setLeaveGuard(null); showModeOutro(() => onExit?.(), { mode: useMode }); };
      if (online) watchFirstState();
      const res = await mountTable(holder, { mode: useMode, online: !!online, roomId, reveal, omen, deck: roomDeck, stakes, socket: online ? socket : undefined, onExit: exitTable, confirmExit: askLeave });
      setLeaveGuard(askLeave);
      dispose = res;
      status.remove();
      endIntro();
    } catch (e) { console.error(e); fail(e?.message || 'La mesa se ha roto.', start); }
  }
  /** Tras montar la mesa online: si nadie manda el estado (join perdido, anfitrión mudo) se reintenta y, al final, se ofrece reintentar. */
  function watchFirstState() {
    clearInterval(watchTimer); offState?.();
    let tries = 0, got = false;
    const stop = () => { clearInterval(watchTimer); watchTimer = 0; offState?.(); offState = null; };
    offState = socket.on('state', () => { got = true; stop(); const i = overlays.findIndex((o) => o.dataset.kind === 'retry'); if (i >= 0) overlays.splice(i, 1)[0].remove(); });
    watchTimer = setInterval(() => {
      if (dead || got) return stop();
      if (overlays.some((o) => o.dataset.kind === 'host' || o.dataset.kind === 'retry')) return; // ya hay un aviso a la vista
      if (++tries <= 2) { socket.send({ t: 'join', roomId }); return; } // idempotente: el anfitrión/servidor reenvía sala y estado
      const box = cover('retry', h('div', 'La mesa no responde.'), h('div', { style: { fontSize: '14px', opacity: '.75' } }, 'No hemos recibido el estado de la partida.'),
        h('div.row.center', { style: { display: 'flex', gap: '10px' } },
          h('button.btn.sm', { type: 'button', onClick: () => { const i = overlays.indexOf(box); if (i >= 0) overlays.splice(i, 1); box.remove(); tries = 0; socket.send({ t: 'join', roomId }); } }, 'Reintentar'),
          h('button.btn.sm.ghost', { type: 'button', onClick: () => { leaving = true; setLeaveGuard(null); onExit?.(); } }, 'Volver')));
      overlays.push(box); root.append(box);
    }, STATE_WATCH_MS);
  }
  await start();

  return async () => {
    dead = true; endIntro({ now: true });
    setLeaveGuard(null);
    clearInterval(watchTimer); clearInterval(hostTimer); offState?.();
    for (const o of overlays.splice(0)) o.remove();
    try {
      if (typeof dispose === 'function') await dispose();
      else if (dispose?.destroy) await dispose.destroy();
      else if (dispose?.unmount) await dispose.unmount();
      else if (dispose?.dispose) await dispose.dispose();
    } catch (e) { console.error(e); }
    offLeft?.(); offHost?.();
    if (online) A.me().then((r) => store.setUser(r.user)).catch(() => {});
    holder.remove();
  };
}
