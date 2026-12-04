// Pantallas de entrada y salida de cada modo de juego (Blackjack / Hold'em), con la música acompañando.
// Solo transform/opacity. La carga real (conexión, motor) ocurre detrás mientras se ve la animación.
import { music } from './audio/music.js';

const MODES = {
  blackjack: { title: 'Blackjack', sub: 'Veintiuno ante El Cartomante', glyph: '21' },
  holdem: { title: "Texas Hold'em", sub: 'El bote espera a los valientes', glyph: '♠' },
};
let cssDone = false;
function ensureCss() {
  if (cssDone) return; cssDone = true;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../css/modeintro.css', import.meta.url).href;
  document.head.append(l);
}
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

function cards(n, cls) {
  const wrap = el('div', cls);
  for (let i = 0; i < n; i++) { const c = el('span', 'mi-card'); c.style.setProperty('--i', i); c.style.setProperty('--n', n); wrap.append(c); }
  return wrap;
}

/** Muestra la entrada. Devuelve done(): llama cuando la mesa esté lista; se espera un mínimo para que la animación luzca. */
export function showModeIntro(mode, { label = '' } = {}) {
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
  ov.append(el('div', 'mi-rays'), box);
  document.body.append(ov);
  requestAnimationFrame(() => ov.classList.add('on'));
  try { music.drown(true); music.stinger?.('arcano'); } catch { /* sin audio */ }
  const t0 = performance.now();
  let closed = false;
  return function done() {
    if (closed) return; closed = true;
    const wait = Math.max(0, 1900 - (performance.now() - t0));
    setTimeout(() => {
      ov.classList.add('out');
      try { music.drown(false); music.setScene?.(mode); } catch { /* */ }
      setTimeout(() => ov.remove(), 700);
    }, wait);
  };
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
