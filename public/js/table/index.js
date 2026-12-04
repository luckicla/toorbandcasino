// Toorband Casino · mesa de juego (Blackjack y Texas Hold'em, online y offline).
//
//   mountTable(el, { mode:'blackjack'|'holdem', online, roomId, onExit, api?, socket? }) -> { destroy() }
//
// `api` y `socket` son opcionales (por defecto js/api.js y js/socket.js); sirven para pruebas y dev.html.
import { h, loadArt } from './kit.js';
import { createBlackjackRenderer } from './blackjack.js';
import { createHoldemRenderer } from './holdem.js';
import { createOfflineController, YOU } from './offline.js';
import { music } from '../audio/music.js';

const CSS_HREF = new URL('../../css/table.css', import.meta.url).href;
const MOB_HREF = new URL('../../css/mobile-table.css', import.meta.url).href;

function ensureSheet(re, href) {
  const have = [...document.querySelectorAll('link[rel="stylesheet"]')].find((l) => re.test(l.getAttribute('href') || ''));
  if (have) return Promise.resolve();
  return new Promise((res) => {
    const l = h('link', { rel: 'stylesheet', href });
    l.onload = l.onerror = () => res();
    document.head.append(l);
    setTimeout(res, 1800);
  });
}
// table.css primero y mobile-table.css después (mismo peso de selector: gana el último)
const ensureCss = () => ensureSheet(/\/css\/table\.css(\?|$)/, CSS_HREF).then(() => ensureSheet(/\/css\/mobile-table\.css(\?|$)/, MOB_HREF));

/** Baraja equipada del jugador: opts.deck, el usuario del store. Nunca rompe la mesa. */
async function deckPainters(opts) {
  try {
    let deck = opts.deck;
    if (!deck) { try { deck = (await import('../store.js')).store.user?.equippedDeck; } catch { /* dev.html sin store */ } }
    if (!deck || (typeof deck === 'object' && !deck.id)) return null;
    const m = await import('../decks.js');
    await m.loadDecks();
    return m.tablePainters(deck);
  } catch (e) { console.warn('[mesa] baraja no disponible, uso la clásica', e); return null; }
}

async function pickExport(path, names) {
  const m = await import(path);
  for (const n of names) if (m[n] != null) return m[n];
  return m.default;
}

export function mountTable(el, opts = {}) {
  const mode = opts.mode === 'holdem' ? 'holdem' : 'blackjack';
  const online = !!opts.online;
  music.setScene(mode);
  let destroyed = false, renderer = null, ctrl = null, left = false, help = null;
  const offs = [];
  let socket = null, chatFn = null;

  const root = h('div', { class: 'tbl-root' });
  el.textContent = '';
  el.append(root);
  if (!el.style.minHeight && el.clientHeight < 320) el.style.minHeight = 'min(100dvh, 780px)';
  root.append(h('div', { class: 'tbl-boot' }, 'Preparando la mesa…'));

  const leave = () => {
    if (left) return;
    left = true;
    if (online && socket) { try { socket.send({ t: 'leave' }); } catch { /* sin conexión */ } }
  };
  let asking = false;
  const exit = async () => {
    if (asking) return;
    if (!left && opts.confirmExit) { asking = true; let ok = false; try { ok = await opts.confirmExit(); } finally { asking = false; } if (!ok || destroyed) return; }
    leave(); ctrl?.destroy(); try { opts.onExit?.(); } catch { /* ignore */ }
  };

  (async () => {
    const [art0] = await Promise.all([loadArt(), ensureCss()]);
    if (destroyed) return;
    // La baraja equipada sale del usuario ya cargado (/api/me al arrancar la SPA, actualizado al equipar), online y offline.
    const deckP = await deckPainters(opts);
    if (destroyed) return;
    const art = deckP ? { ...art0, pcard: deckP.card, pback: deckP.back } : art0;
    const ctx = {
      art, online, exit,
      label: online ? 'En línea' : 'Práctica',
      send: () => ({ error: 'Sin conexión.' }),
      chat: online ? (t) => chatFn?.(t) : null,
    };
    root.textContent = '';
    renderer = (mode === 'blackjack' ? createBlackjackRenderer : createHoldemRenderer)(root, ctx);
    renderer.wait(online ? 'Tomando asiento en la mesa…' : 'Barajando el Mazo del Destino…');
    import('../explain/table.js').then((m) => { if (!destroyed) help = m.mountTableHelp(root, mode); }).catch((e) => console.warn('[mesa] ayuda no disponible', e)); // botón «?» + insignias
    try {
      if (online) await startOnline(ctx);
      else await startOffline(ctx);
    } catch (e) {
      if (!destroyed) { renderer.wait('No se pudo abrir la mesa.'); renderer.toast(String(e?.message || e)); }
    }
  })();

  async function startOnline(ctx) {
    socket = opts.socket || (await pickExport('../socket.js', ['socket']));
    if (destroyed) return;
    chatFn = (text) => socket.send({ t: 'chat', text });
    ctx.send = (action) => { socket.send({ t: 'act', action }); };
    const on = (type, fn) => { const off = socket.on(type, fn); if (typeof off === 'function') offs.push(off); };
    on('state', (m) => { renderer.render(m && m.view ? m.view : m); });
    on('events', (m) => renderer.events(m && m.events ? m.events : m));
    on('chat', (m) => renderer.chat(m));
    on('room', (m) => renderer.room(m && m.room ? m.room : m));
    on('error', (m) => renderer.toast((m && (m.error || m.message)) || 'Error de la mesa'));
    // la reconexión y el re-join los gestiona socket.js (_open → join de la sala actual)
    socket.send({ t: 'join', roomId: opts.roomId });
  }

  async function startOffline(ctx) {
    // api(path, opts) inyectado, o el cliente real de js/api.js (get(path) / api('GET', path))
    let getFn = opts.api ? (p) => opts.api(p) : null;
    if (!getFn) {
      try {
        const m = await import('../api.js');
        getFn = m.get ? (p) => m.get(p) : m.api ? (p) => m.api('GET', p) : null;
      } catch { getFn = null; }
    }
    const get = async (p) => { try { return getFn ? await getFn(p) : null; } catch { return null; } };
    const [collection, me, engine] = await Promise.all([
      get('api/collection'),
      get('api/me'),
      import(`../../shared/engine/${mode === 'blackjack' ? 'blackjack' : 'holdem'}.js`),
    ]);
    if (destroyed) return;
    const user = me?.user || null;
    ctrl = createOfflineController({
      mode, engine, collection,
      knownArcana: ctx.art.ARCANA.map((a) => a.id),
      reveal: opts.reveal,
      youName: user?.displayName || user?.username || 'Tú',
      youAvatar: user?.avatarUrl || null,
      onView: (v) => renderer.render(v),
      onEvents: (e) => renderer.events(e),
      onError: (m) => { console.warn('[mesa offline]', m); },
    });
    ctx.send = (action) => ctrl.act(action);
    if (user?.cosmetics) renderer.room({ players: [{ id: YOU, cosmetics: user.cosmetics }] }); // retrato y marco propios en la mesa de práctica
    ctrl.start();
  }

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      leave();
      for (const off of offs) { try { off(); } catch { /* ignore */ } }
      help?.destroy();
      ctrl?.destroy();
      renderer?.destroy();
      root.remove();
    },
  };
}

export default mountTable;
