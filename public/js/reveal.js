// Regla «cartas de los rivales» (config.reveal del motor): none = tapadas · one = la primera que recibe cada rival · all = todas.
// Datos, selector visual (mini-ilustración + una línea), chip pequeño y recuerdo en localStorage. Sin dependencias (también lo usa la mesa).

export const REVEALS = ['none', 'one', 'all'];
export const DEFAULT_REVEAL = { blackjack: 'all', holdem: 'none' };
export const REVEAL_INFO = {
  none: { label: 'Ninguna', text: 'Las cartas de los rivales van siempre tapadas.' },
  one: { label: 'Una', text: 'Ves la primera carta que recibe cada rival.' },
  all: { label: 'Todas', text: 'Ves todas las cartas de los rivales.' },
};

export const normReveal = (mode, v) => (REVEALS.includes(v) ? v : DEFAULT_REVEAL[mode] || 'none');
const KEY = (mode) => 'tbc.reveal.' + (mode === 'holdem' ? 'holdem' : 'blackjack');
export function getSavedReveal(mode) {
  try { return normReveal(mode, globalThis.localStorage?.getItem(KEY(mode))); } catch { return normReveal(mode); }
}
export function saveReveal(mode, v) {
  try { globalThis.localStorage?.setItem(KEY(mode), normReveal(mode, v)); } catch { /* sin almacenamiento */ }
}

const NS = 'http://www.w3.org/2000/svg';
const PIPS = {
  H: ['M0 -1.5C-6 -8 -10 0 0 8C10 0 6 -8 0 -1.5Z', '#8e1b24'],
  D: ['M0 -8L5.5 0L0 8L-5.5 0Z', '#8e1b24'],
  S: ['M0 -8C10 0 8 6 2.5 4.5L3.5 9L-3.5 9L-2.5 4.5C-8 6 -10 0 0 -8Z', '#130d08'],
};
function sv(tag, attrs, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
  for (const k of kids) e.append(k);
  return e;
}

/** Tres cartas en abanico: `up` = cuáles van boca arriba. */
function miniCards(up) {
  const pips = ['H', 'S', 'D'];
  const svg = sv('svg', { viewBox: '0 0 84 56', width: '84', height: '56', 'aria-hidden': 'true', focusable: 'false', class: 'reveal-art' });
  [-9, 0, 9].forEach((rot, i) => {
    const g = sv('g', { transform: `translate(${10 + i * 24} 12) rotate(${rot} 11 32)` });
    if (up[i]) {
      const [d, fill] = PIPS[pips[i]];
      g.append(sv('rect', { x: 0, y: 0, width: 22, height: 32, rx: 2.5, fill: '#ecdcb0', stroke: '#7a5f2a', 'stroke-width': 1.2 }),
        sv('path', { d, fill, transform: 'translate(11 16) scale(.8)' }));
    } else {
      g.append(sv('rect', { x: 0, y: 0, width: 22, height: 32, rx: 2.5, fill: '#3a0f16', stroke: '#b8913f', 'stroke-width': 1.2 }),
        sv('rect', { x: 3, y: 3, width: 16, height: 26, rx: 1.5, fill: 'none', stroke: '#7a5f2a', 'stroke-width': .8 }),
        sv('path', { d: 'M11 7L17 16L11 25L5 16Z', fill: 'none', stroke: '#b8913f', 'stroke-width': .9 }),
        sv('circle', { cx: 11, cy: 16, r: 1.6, fill: '#b8913f' }));
    }
    svg.append(g);
  });
  return svg;
}
export const revealArt = (v) => miniCards(v === 'all' ? [1, 1, 1] : v === 'one' ? [1, 0, 0] : [0, 0, 0]);

const CSS = `
.reveal-pick { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .5rem; margin: 0; padding: 0; border: 0; }
.reveal-opt { display: flex; flex-direction: column; align-items: center; gap: .25rem; padding: .55rem .4rem .6rem; text-align: center; cursor: pointer;
  background: rgba(8, 6, 11, .7); border: 1px solid var(--gold-lo, #7a5f2a); color: var(--text-dim, #a8996f); font: inherit; transition: .2s; min-height: 44px; }
.reveal-opt:hover { border-color: var(--gold, #b8913f); color: var(--text, #e6d9b8); }
.reveal-opt:focus-visible { outline: 2px solid var(--gold-hi, #e8c56d); outline-offset: 2px; }
.reveal-opt[aria-checked="true"] { border-color: var(--gold-hi, #e8c56d); background: rgba(184, 145, 63, .16); color: var(--parch-hi, #ecdcb0); box-shadow: 0 0 0 1px var(--gold-hi, #e8c56d) inset; }
.reveal-opt .reveal-art { max-width: 100%; height: auto; }
.reveal-opt b { font-family: var(--font-title, Georgia, serif); font-size: .74rem; letter-spacing: .16em; text-transform: uppercase; font-weight: 600; }
.reveal-hint { margin: .45rem 0 0; font-size: .86rem; color: var(--text-dim, #a8996f); text-align: center; min-height: 1.3em; }
.chip.reveal-chip { gap: .3rem; padding: .2rem .55rem; font-size: .6rem; }
.chip.reveal-chip svg { width: 27px; height: 14px; flex: none; }
@media (max-width: 420px) { .reveal-opt b { font-size: .66rem; letter-spacing: .1em; } .reveal-opt .reveal-art { width: 68px; } }
`;
let cssDone = false;
export function ensureRevealCss() {
  if (cssDone || typeof document === 'undefined') return;
  cssDone = true;
  const st = document.createElement('style');
  st.dataset.reveal = '1';
  st.textContent = CSS;
  document.head.append(st);
}

/**
 * Selector visual de 3 opciones. `onChange(valor)` se llama al elegir. Devuelve el elemento (con .value y .set(v)).
 */
export function revealPicker(value, onChange, { label = 'Cartas de los rivales' } = {}) {
  ensureRevealCss();
  let cur = REVEALS.includes(value) ? value : 'none';
  const box = document.createElement('div');
  box.className = 'reveal-pick';
  box.setAttribute('role', 'radiogroup');
  box.setAttribute('aria-label', label);
  const hint = document.createElement('p');
  hint.className = 'reveal-hint';
  hint.setAttribute('aria-live', 'polite');
  const btns = REVEALS.map((v) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'reveal-opt'; b.dataset.reveal = v;
    b.setAttribute('role', 'radio');
    b.append(revealArt(v), Object.assign(document.createElement('b'), { textContent: REVEAL_INFO[v].label }));
    b.title = REVEAL_INFO[v].text;
    b.addEventListener('click', () => set(v, true));
    b.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const n = REVEALS[(REVEALS.indexOf(cur) + d + REVEALS.length) % REVEALS.length];
      set(n, true);
      btns[REVEALS.indexOf(n)].focus();
    });
    return b;
  });
  function paint() {
    btns.forEach((b) => { const on = b.dataset.reveal === cur; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
    hint.textContent = REVEAL_INFO[cur].text;
  }
  function set(v, user = false) {
    if (!REVEALS.includes(v)) return;
    cur = v; paint();
    if (user) onChange?.(v);
  }
  box.append(...btns);
  paint();
  const wrap = document.createElement('div');
  wrap.className = 'reveal-picker';
  wrap.append(box, hint);
  Object.defineProperty(wrap, 'value', { get: () => cur });
  wrap.set = (v) => set(v, false);
  return wrap;
}

/** Texto corto de la regla, para chips y cabeceras. */
export const revealText = (v) => 'Cartas: ' + REVEAL_INFO[normReveal('holdem', v)].label;
export const revealTitle = (v) => 'Cartas de los rivales: ' + REVEAL_INFO[normReveal('holdem', v)].label.toLowerCase() + '. ' + REVEAL_INFO[normReveal('holdem', v)].text;

/** Chip pequeño con la regla (lista de salas). `mode` solo sirve para el valor por defecto si falta `reveal`. */
export function revealChip(reveal, mode) {
  ensureRevealCss();
  const v = normReveal(mode, reveal);
  const c = document.createElement('span');
  c.className = 'chip reveal-chip';
  c.dataset.reveal = v;
  c.title = revealTitle(v);
  const art = miniCards(v === 'all' ? [1, 1, 1] : v === 'one' ? [1, 0, 0] : [0, 0, 0]);
  art.setAttribute('viewBox', '4 6 78 42');
  art.removeAttribute('width'); art.removeAttribute('height');
  c.append(art, document.createTextNode(revealText(v)));
  return c;
}
