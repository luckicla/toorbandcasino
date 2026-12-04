// Explicador visual de un arcano: carta, rareza, coste por nivel y rejilla 2×2
// (Blackjack | Hold'em × Derecho | Invertido) con iconos, chip de objetivo, mini-diagrama y Presagio.
import { arcanaSVG, arcanaOf, rarityLabel } from '../assets.js';
import { arcanaVisual, omenVisual, costLevels, PHASE_INFO } from '../../shared/arcana-visual.js';
import { h, icoEl, tagChip, targetChip, reqChip, ico } from './dom.js';
import { renderDemo } from './diagram.js';

const ROMAN = ['I', 'II', 'III'];
const urlCache = new Map();
/** URL de datos de la carta (sin ids duplicados en el DOM; reutilizable en miniatura). */
export function arcanaImgSrc(id) {
  if (!urlCache.has(id)) urlCache.set(id, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(arcanaSVG(id, { variant: 'noir' })));
  return urlCache.get(id);
}
export function arcanaImg(id, cls = '', flipped = false) {
  return h('img.xa-img' + (cls ? '.' + cls : '') + (flipped ? '.flip' : ''), { src: arcanaImgSrc(id), alt: '', draggable: 'false', 'aria-hidden': 'true' });
}

const ORI = { upright: { label: 'Derecho', ico: 'up' }, reversed: { label: 'Invertido', ico: 'down' } };
const MODES = [['bj', 'Blackjack', 'mode_bj'], ['holdem', "Hold'em", 'mode_he']];

function costRow(id, level, mine, onPick) {
  const costs = costLevels(id);
  return h('div.xa-costs', { role: 'group', 'aria-label': 'Coste en velas de éter por nivel' },
    costs.map((c, i) => {
      const L = i + 1;
      const b = h('button.xcost' + (level === L ? '.on' : '') + (mine === L ? '.me' : ''), {
        type: 'button', title: `Nivel ${ROMAN[i]}: ${c} ${c === 1 ? 'vela' : 'velas'} de éter${mine === L ? ' (tu nivel)' : ''}`, 'aria-pressed': level === L ? 'true' : 'false',
        onclick: (e) => { e.stopPropagation(); onPick?.(L); },
      }, h('b.xcost-l', ROMAN[i]), h('span.xcost-c', { html: Array.from({ length: c }, () => ico('ether', 13)).join('') }), h('span.sr', `${c}`));
      return b;
    }));
}

function cell(id, mode, orient, level, current) {
  const v = arcanaVisual(id, mode, orient, level);
  const info = ORI[orient];
  const c = h('div.xa-cell.o-' + orient + (current ? '.cur' : ''), { 'data-mode': mode, 'data-ori': orient });
  c.append(
    h('div.xa-chead',
      h('span.xa-ori', arcanaImg(id, 'mini', orient === 'reversed'), h('span.xa-oril', info.label)),
      targetChip(v.target, mode)),
    h('div.xa-tags', v.tags.map((t) => tagChip(t, { size: 13 }))),
    renderDemo(v.demo, { mode, skip: new Set(v.tags.map((t) => t.label)) }),
    h('div.xa-when', { title: PHASE_INFO.turn.hint }, icoEl('rounds', 12), h('span', PHASE_INFO.turn.label), v.req.map((r) => reqChip(r))),
    h('p.xa-txt', v.text));
  return c;
}

function omenBlock(id, mode) {
  const modes = mode ? MODES.filter((m) => m[0] === mode) : MODES;
  return h('div.xa-omen',
    h('div.xa-omen-h', icoEl('omen', 16), h('b', 'Presagio'), h('small', 'si sale al empezar la mano: afecta a toda la mesa')),
    h('div.xa-omen-b', modes.map(([k, label, ic]) => {
      const o = omenVisual(id, k);
      return h('div.xa-omen-r.m-' + k, h('span.xa-omen-m', icoEl(ic, 13), h('span', label)), h('span.xa-omen-t', o.tags.map((t) => tagChip(t, { size: 12 }))));
    })));
}

/**
 * Pinta el explicador en `el` (se vacía antes).
 * opts: { level: 1|2|3|null (nivel del jugador, se resalta), mode: 'bj'|'blackjack'|'holdem'|null (modo actual, se resalta),
 *         compact: bool (sin cabecera con carta grande) }
 */
export function renderArcanaExplainer(el, id, opts = {}) {
  const def = arcanaOf(id);
  const mode = opts.mode === 'blackjack' ? 'bj' : opts.mode || null;
  const mine = opts.level ? Math.max(1, Math.min(3, +opts.level)) : null;
  let shown = mine || 1;
  el.classList.add('xa');
  el.dataset.arcana = id;
  el.classList.toggle('xa-isomen', !!opts.omen);
  const paint = () => {
    el.replaceChildren();
    const head = h('header.xa-head' + (opts.compact ? '.compact' : ''),
      !opts.compact && h('div.xa-card', arcanaImg(id, 'big')),
      h('div.xa-id',
        h('div.xa-name', h('span.xa-roman', def.roman), h('h3', def.name)),
        h('div.xa-meta', h('span.chip.r-' + def.rarity, rarityLabel(def.rarity)),
          h('span.xa-lv', mine ? `Tu nivel: ${ROMAN[mine - 1]}` : 'Niveles I–III')),
        h('div.xa-cost-l', h('span.xa-cl', icoEl('ether', 13), 'Velas de éter'), costRow(id, shown, mine, (L) => { shown = L; paint(); }))));
    const grid = h('div.xa-grid',
      h('div.xa-corner'),
      MODES.map(([k, label, ic]) => h('div.xa-col.m-' + k + (mode === k ? '.cur' : ''), icoEl(ic, 16), h('b', label))),
      ['upright', 'reversed'].map((o) => [
        h('div.xa-rowh.o-' + o, h('span', ORI[o].label)),
        MODES.map(([k]) => cell(id, k, o, shown, mode === k)),
      ]));
    el.append(head, grid, omenBlock(id, mode));
  };
  paint();
  return el;
}

/** Elemento nuevo con el explicador. */
export const arcanaExplainer = (id, opts) => renderArcanaExplainer(h('div'), id, opts);
