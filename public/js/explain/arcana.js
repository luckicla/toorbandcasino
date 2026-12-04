// Ficha de un arcano: nombre + rareza + «descansa N manos», UNA línea Derecho y UNA línea Invertido (texto resaltado con
// shared/arcana-markup.js) y Presagio opcional. Mini-diagrama y flavor, solo al fijar la ficha.
import { arcanaSVG, arcanaOf, rarityLabel } from '../assets.js';
import { arcanaVisual } from '../../shared/arcana-visual.js';
import { arcanaText, omenText, arcanaRest, REST_BY_LEVEL } from '../../shared/arcana.js';
import { h, icoEl } from './dom.js';
import { richNodes } from './rich.js';
import { renderDemo } from './diagram.js';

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

/* ── Adaptadores de datos: lo ÚNICO que depende del formato de shared/arcana.js ──
   effectOf  → texto (con marcado ligero: [n] {rival} *verbo*; ver shared/arcana-markup.js) de UNA línea por orientación.
   restOf    → manos de descanso del arcano (número) o null si el dato aún no existe.
   omenOf    → texto del presagio (opcional) o ''.
   demoOf    → mini-diagrama «antes → después» (solo con la ficha fijada) o null. */
const effectOf = (id, orient, ctx) => arcanaText(id, ctx.mode || 'bj', orient, ctx.level || 1);
/** Manos de descanso: del nivel si se conoce («3»); si no, de los tres niveles («3 / 2 / 1»). */
const restOf = (level) => (level ? String(arcanaRest(level)) : REST_BY_LEVEL.join(' / '));
const omenOf = (id, mode) => { try { return omenText(id, mode || 'bj'); } catch { return ''; } };
function demoOf(id, orient, ctx) {
  try {
    const v = arcanaVisual(id, ctx.mode || 'bj', orient, ctx.level || 1);
    return v ? renderDemo(v.demo, { mode: ctx.mode || 'bj', skip: new Set(v.tags.map((t) => t.label)) }) : null;
  } catch { return null; }
}

function line(id, orient, ctx) {
  const info = ORI[orient];
  const demo = demoOf(id, orient, ctx);
  return h('div.xa-row.o-' + orient,
    h('p.xa-line', h('span.xa-ori', icoEl(info.ico, 16), h('b', info.label)), h('span.xa-t', richNodes(effectOf(id, orient, ctx)))),
    demo ? h('div.xa-more', demo) : null); // el mini-diagrama solo se ve con la ficha fijada
}

/**
 * Pinta el explicador en `el` (se vacía antes).
 * opts: { level: 1|2|3|null, mode: 'bj'|'blackjack'|'holdem'|null (modo de la mesa, si lo hay), omen: bool (la carta es el Presagio),
 *         full: bool (muestra siempre mini-diagramas y flavor; por defecto solo con la ficha fijada) }
 */
export function renderArcanaExplainer(el, id, opts = {}) {
  const def = arcanaOf(id);
  const mode = opts.mode === 'blackjack' ? 'bj' : opts.mode || null;
  const ctx = { mode, level: opts.level ? Math.max(1, Math.min(3, +opts.level)) : null };
  const rest = restOf(ctx.level);
  const omen = omenOf(id, mode);
  el.classList.add('xa');
  el.classList.toggle('xa-full', !!opts.full);
  el.dataset.arcana = id;
  el.classList.toggle('xa-isomen', !!opts.omen);
  el.replaceChildren(
    h('header.xa-head',
      h('div.xa-card', arcanaImg(id, 'big')),
      h('div.xa-id',
        h('div.xa-name', h('span.xa-roman', def.roman), h('h3', def.name)),
        h('div.xa-meta', h('span.chip.r-' + def.rarity, rarityLabel(def.rarity)),
          h('span.xa-rest', { title: 'Tras invocarlo, el arcano descansa estas manos (niveles I, II, III: 3, 2, 1)' }, icoEl('rounds', 13), h('span', `Descansa `), h('b.xn', rest), h('span', rest === '1' ? ' mano' : ' manos'))),
        def.flavor ? h('p.xa-flavor', `«${def.flavor}»`) : null)),
    h('div.xa-rows', line(id, 'upright', ctx), line(id, 'reversed', ctx)),
    omen ? h('p.xa-omen', icoEl('omen', 14), h('span.xa-t', h('b', opts.omen ? 'Presagio: ' : 'Presagio (opcional): '), richNodes(omen))) : null);
  return el;
}

/** Elemento nuevo con el explicador. */
export const arcanaExplainer = (id, opts) => renderArcanaExplainer(h('div'), id, opts);
