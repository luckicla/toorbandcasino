// Pantallas de entrada y salida de cada modo de juego (Blackjack / Hold'em), con la música acompañando.
// Solo transform/opacity. La carga real (conexión, motor) ocurre detrás mientras se ve la animación.
import { music } from './audio/music.js';
import { store } from './store.js';

const MODES = {
  blackjack: { title: 'Blackjack', sub: 'Veintiuno ante El Cartomante', glyph: '21' },
  holdem: { title: "Texas Hold'em", sub: 'El bote espera a los valientes', glyph: '♠' },
  slots: { title: 'El Oráculo', sub: 'Los rodillos del destino', glyph: '☽' },
  roulette: { title: 'La Rueda del Destino', sub: 'Haced juego: la bola decide', glyph: '37' },
};
let cssDone = false;
function ensureCss() {
  if (cssDone) return; cssDone = true;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../css/modeintro.css', import.meta.url).href;
  document.head.append(l);
  const g = document.createElement('link'); g.rel = 'stylesheet'; g.href = new URL('../css/roulette-intro.css', import.meta.url).href; // entrada de la ruleta (agente G)
  document.head.append(g);
}
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

function cards(n, cls) {
  const wrap = el('div', cls);
  for (let i = 0; i < n; i++) { const c = el('span', 'mi-card'); c.style.setProperty('--i', i); c.style.setProperty('--n', n); wrap.append(c); }
  return wrap;
}

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Sala de espera (solo online): jugadores, cuenta atrás y chat. Devuelve { el, ready: Promise, destroy }. */
function lobby(socket, seconds) {
  const wrap = el('div', 'mi-lobby');
  const list = el('ul', 'mi-players');
  const count = el('div', 'mi-count', `La mano empieza en <b>${seconds}</b>`);
  const log = el('div', 'mi-chatlog');
  const form = el('form', 'mi-chatform');
  const input = el('input'); input.type = 'text'; input.maxLength = 200; input.placeholder = 'Escribe a la mesa…'; input.autocomplete = 'off';
  const send = el('button', 'btn sm', 'Enviar'); send.type = 'submit';
  form.append(input, send);
  const readyBtn = el('button', 'btn gold mi-ready', 'Estoy listo'); readyBtn.type = 'button';
  wrap.append(el('div', 'mi-lcol', ''), el('div', 'mi-rcol', ''));
  wrap.firstChild.append(el('div', 'mi-lh', 'En la mesa'), list, count, readyBtn);
  wrap.lastChild.append(el('div', 'mi-lh', 'Chat'), log, form);
  const offs = [];
  const addMsg = (m) => {
    const line = el('div', 'mi-msg', `<b>${esc(m.from || 'Mesa')}</b> ${esc(m.text)}`);
    log.append(line); log.scrollTop = log.scrollHeight;
  };
  let left = seconds, deadline = Date.now() + seconds * 1000, resolve, finished = false;
  const ready = new Promise((r) => { resolve = r; });
  const finish = () => { if (finished) return; finished = true; clearInterval(tick); count.innerHTML = '¡Que empiece el juego!'; resolve(); };
  const paint = () => { left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000)); count.innerHTML = left > 0 ? `La mano empieza en <b>${left}</b>` : '¡Que empiece el juego!'; };
  const setPlayers = (room) => {
    const ps = room?.players || [];
    const rdy = new Set((room?.lobby?.ready || []).map(String));
    list.replaceChildren(...ps.map((p) => el('li', rdy.has(String(p.id)) || p.bot ? 'mi-isready' : '', `<span class="mi-dot"></span>${esc(p.displayName || p.username || p.name || 'Jugador')}${rdy.has(String(p.id)) ? ' ✓' : ''}`)));
    if (!ps.length) list.append(el('li', 'mi-empty', 'Esperando jugadores…'));
    // La cuenta atrás manda el servidor: plazo (until) medido contra su reloj (serverNow), así no depende de que los relojes coincidan.
    if (room && Object.hasOwn(room, 'lobby')) {
      if (room.lobby) { deadline = Date.now() + Math.max(0, Number(room.lobby.until) - Number(room.lobby.serverNow)); paint(); if (rdy.size && room.lobby.ready.map(String).includes(String(selfId()))) { readyBtn.disabled = true; readyBtn.textContent = '¡Listo!'; } }
      else finish(); // el servidor ha empezado la mano (todos listos o plazo vencido)
    }
  };
  const selfId = () => { try { return store.user?.id; } catch { return null; } };
  setPlayers(null);
  try {
    offs.push(socket.on('room', (m) => setPlayers(m.room)));
    offs.push(socket.on('chat', (m) => addMsg(m)));
  } catch { /* */ }
  form.addEventListener('submit', (e) => { e.preventDefault(); const t = input.value.trim(); if (!t) return; try { socket.send({ t: 'chat', text: t }); } catch { /* */ } input.value = ''; });
  const tick = setInterval(() => { paint(); if (left <= 0) finish(); }, 250);
  // «Estoy listo» se lo dice al servidor; la sala se abre cuando TODOS lo están (o vence el plazo) y él lo anuncia.
  readyBtn.addEventListener('click', () => { readyBtn.disabled = true; readyBtn.textContent = '¡Listo!'; try { socket.send({ t: 'ready' }); } catch { /* */ } });
  return { el: wrap, ready, finish, destroy() { clearInterval(tick); offs.forEach((f) => { try { f?.(); } catch { /* */ } }); }, setPlayers };
}

/** Muestra la entrada. Devuelve done(): llama cuando la mesa esté lista; se espera un mínimo para que la animación luzca.
 *  Con { socket, wait: 10 } (online) hay sala de espera: jugadores, chat y cuenta atrás (o «Estoy listo»). */
export function showModeIntro(mode, { label = '', socket = null, wait = 0 } = {}) {
  ensureCss();
  const m = MODES[mode] || MODES.blackjack;
  const ov = el('div', 'mode-intro mi-' + (MODES[mode] ? mode : 'blackjack'));
  ov.setAttribute('role', 'status'); ov.setAttribute('aria-live', 'polite');
  const box = el('div', 'mi-box');
  box.append(
    el('div', 'mi-glyph', m.glyph),
    cards(5, 'mi-fan'),
    el('div', 'mi-kicker', '✦ Entrando en la mesa ✦'),
    el('h2', 'mi-title', m.title),
    el('p', 'mi-sub', label ? `${label} · ${m.sub}` : m.sub),
    el('div', 'mi-bar', '<i></i>'),
  );
  const lb = socket && wait > 0 ? lobby(socket, wait) : null;
  if (lb) { box.append(lb.el); ov.classList.add('mi-haslobby'); }
  ov.append(el('div', 'mi-rays'), box);
  document.body.append(ov);
  requestAnimationFrame(() => ov.classList.add('on'));
  try { music.drown(true); music.stinger?.('arcano'); } catch { /* sin audio */ }
  let closed = false;
  const minShow = new Promise((r) => setTimeout(r, 1900));
  const fn = function done({ now = false } = {}) {
    if (closed) return; closed = true;
    Promise.all([minShow, now || !lb ? null : lb.ready]).then(() => {
      lb?.destroy();
      ov.classList.add('out');
      try { music.drown(false); music.setScene?.(mode); } catch { /* */ }
      setTimeout(() => ov.remove(), 700);
    });
  };
  fn.setRoom = (room) => {
    lb?.setPlayers(room);
    const md = room?.mode; // en salas online el modo real llega con `room`: se corrige título, subtítulo y colores
    if (md && MODES[md] && md !== mode) {
      mode = md;
      ov.classList.remove('mi-blackjack', 'mi-holdem', 'mi-roulette'); ov.classList.add('mi-' + md);
      if (md === 'roulette') lb?.finish(); // la ruleta no tiene sala de espera: se entra y se apuesta en cualquier momento
      const t = ov.querySelector('.mi-title'); if (t) t.textContent = MODES[md].title;
      const g = ov.querySelector('.mi-glyph'); if (g) g.textContent = MODES[md].glyph;
      const s = ov.querySelector('.mi-sub'); if (s) s.textContent = (label ? label + ' · ' : '') + MODES[md].sub;
    }
  };
  return fn;
}

/** Transición de salida: tapa la pantalla, ejecuta go() (navegar) y se retira cuando ha cargado el menú. */
export function showModeOutro(go, { mode = 'blackjack' } = {}) {
  ensureCss();
  const ov = el('div', 'mode-intro mode-outro mi-' + (MODES[mode] ? mode : 'blackjack'));
  const box = el('div', 'mi-box');
  box.append(cards(5, 'mi-fan mi-gather'), el('div', 'mi-kicker', '✦ Las cartas vuelven al mazo ✦'), el('h2', 'mi-title mi-small', 'Volviendo al umbral'), el('div', 'mi-bar', '<i></i>'));
  ov.append(el('div', 'mi-rays'), box);
  document.body.append(ov);
  requestAnimationFrame(() => ov.classList.add('on'));
  try { music.drown(true); music.stinger?.('perder', { gain: 0.4 }); } catch { /* */ }
  setTimeout(() => {
    try { go?.(); } catch (e) { console.error(e); }
    setTimeout(() => { ov.classList.add('out'); try { music.drown(false); } catch { /* */ } setTimeout(() => ov.remove(), 700); }, 750);
  }, 950);
}
