// Pinta el marcado ligero de los textos de arcanos (shared/arcana-markup.js) como DOM:
//   números en dorado, chips de objetivo y palabras clave con el color de su familia.
import { parseMarkup } from '../../shared/arcana-markup.js';
import { h, icoEl } from './dom.js';

const TG_ICO = { rival: 't_rival', banca: 't_dealer', tú: 't_self', mesa: 't_board' };

/** Nodos DOM de un texto con marcado. */
export function richNodes(str) {
  return parseMarkup(str).map((t) => {
    if (t.t === 'num') return h('b.xn', t.v);
    if (t.t === 'kw') return h('b.xk.xk-' + t.k, t.v);
    if (t.t === 'tg') return h('span.xt.xt-' + (t.k === 'tú' ? 'tu' : t.k), icoEl(TG_ICO[t.k], 11), h('span', t.v));
    return document.createTextNode(t.v);
  });
}

/** Elemento <tag> (por defecto span.xr) con el texto resaltado. */
export const richEl = (str, tag = 'span.xr') => h(tag, richNodes(str));
