// Toorband Casino — caché del arte generado por código. Sin dependencias; funciona en navegador y en Node.
//
// El arte (arcanos, barajas, cajas, sobres) es DETERMINISTA: misma entrada -> mismo dibujo (solo cambian los
// ids internos, que `uid()` saca de Math.random). Regenerar un arcano cuesta de 2 a 7 ms en un PC normal
// (x4 en un portátil viejo) y se hacía cada vez que se pintaba una carta. Aquí se memoiza SIN tocar las
// funciones de dibujo: se envuelven las exportadas (ver public/js/assets.js y public/js/decks.js).
//
// Ids: un SVG en línea con ids repetidos (gradientes, patrones, filtros, clipPath) en la misma página es un
// riesgo real: `url(#id)` resuelve al PRIMER elemento con ese id y, si esa copia está en un contenedor
// `display:none`, el degradado/patrón/filtro no se pinta en ninguna copia. Por eso cada llamada devuelve una
// copia con los ids renombrados (barato: una pasada de regex sobre la plantilla) y `raw()` da la plantilla.

const IDREF = /(\bid="|url\(#|url\('#|url\("#|href="#)([A-Za-z_][\w:.\-]*)/g;
let INST = 0;

/** Ids definidos por la plantilla (los únicos que hay que renombrar). */
export function svgIds(svg) {
  const ids = new Set();
  for (const m of String(svg).matchAll(/\bid="([^"]+)"/g)) ids.add(m[1]);
  return ids;
}

/** Copia de `svg` con todos los ids propios renombrados (`id` -> `id_k`). `ids` se puede reutilizar entre llamadas. */
export function uniquifyIds(svg, ids = svgIds(svg), tag = (++INST).toString(36)) {
  if (!ids.size) return svg;
  const suf = '_' + tag; // «_» es válido en un Name XML (el SVG puede cargarse también como imagen)
  return svg.replace(IDREF, (all, pre, name) => (ids.has(name) ? pre + name + suf : all));
}

/** ¿Contiene <text>? (en <img>/blob las tipografías web de la página NO están disponibles: ver svgImageUrl). */
export const hasText = (svg) => /<text[\s>]/.test(svg);
/** ¿Contiene CSS o animaciones propias? (conviene dejarlo en línea para no perder el efecto en vivo). */
export const hasLiveStyle = (svg) => /<style[\s>]|<animate|<set\s/.test(svg);

/**
 * Memoiza una función que devuelve un string SVG.
 * - key: (…args) => string. Por defecto JSON de los argumentos.
 * - maxChars: tope de memoria (caracteres de plantilla) con expulsión LRU.
 * - uniq: devolver copias con ids únicos (por defecto sí). Con uniq:false se devuelve el mismo string.
 * La función devuelta tiene `.raw(...args)` (plantilla compartida, ids sin renombrar: para <img>/blob),
 * `.clear()` y `.stats()`.
 */
export function memoArt(fn, { key, maxChars = 24_000_000, uniq = true } = {}) {
  const store = new Map(); // key -> { svg, ids }
  let chars = 0, hits = 0, misses = 0;
  const keyOf = key || ((...a) => (a.length ? JSON.stringify(a) : ''));
  const entry = (args) => {
    const k = keyOf(...args);
    let e = store.get(k);
    if (e) { store.delete(k); store.set(k, e); hits++; return e; } // LRU: reinsertar al final
    misses++;
    const svg = fn(...args);
    e = { svg, ids: typeof svg === 'string' ? svgIds(svg) : null };
    if (typeof svg === 'string') {
      store.set(k, e); chars += svg.length;
      for (const kk of store.keys()) { if (chars <= maxChars || store.size <= 1) break; chars -= store.get(kk).svg.length; store.delete(kk); }
    }
    return e;
  };
  const wrapped = (...args) => {
    const e = entry(args);
    return uniq && e.ids ? uniquifyIds(e.svg, e.ids) : e.svg;
  };
  wrapped.raw = (...args) => entry(args).svg;
  wrapped.clear = () => { store.clear(); chars = 0; };
  wrapped.stats = () => ({ entries: store.size, chars, hits, misses });
  return wrapped;
}

// ───────── SVG -> <img> (solo navegador) ─────────
// Un <img src=blob:…> son 1 nodo del DOM en vez de cientos/miles (un arcano trae 650–1400 elementos) y el
// navegador rasteriza la imagen una vez y la reutiliza. LIMITACIÓN: un SVG usado como imagen es un documento
// aislado: no ve las tipografías web de la página (Cinzel / IM Fell se sustituyen por Georgia) ni el CSS de la
// página. Úsese para arte SIN <text> (arcanaArt, dorsos, escenas) o para SVG con texto solo si la sustitución
// de fuente es aceptable (`{ allowText: true }`).

const urlCache = new Map();
const canBlob = () => typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';

/**
 * blob: URL (cacheada por contenido) para un SVG. Devuelve '' si el SVG tiene <text> y no se permite.
 * `fontCss`: reglas @font-face con la tipografía EMBEBIDA como data: URL (src:url(data:font/woff2;base64,…)). Es la única
 * forma de que un SVG-imagen pinte el texto con la misma fuente que en línea (las URL externas están bloqueadas en
 * imágenes SVG). Implica allowText. Si no hay Blob (Node), cae a data: URL.
 */
export function svgImageUrl(svg, { allowText = false, fontCss = '' } = {}) {
  let s = String(svg || '');
  if (!s.includes('<svg')) return '';
  if (!allowText && !fontCss && hasText(s)) return '';
  let src = /xmlns=/.test(s.slice(0, 200)) ? s : s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  if (fontCss) src = src.replace(/<svg[^>]*>/, (m) => m + '<style>' + fontCss + '</style>');
  let u = urlCache.get(src);
  if (!u) {
    u = canBlob()
      ? URL.createObjectURL(new Blob([src], { type: 'image/svg+xml' }))
      : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src);
    urlCache.set(src, u);
  }
  return u;
}

/** Libera todas las blob: URL creadas (llamar solo si ya no queda ningún <img> que las use). */
export function revokeSvgImageUrls() {
  if (canBlob()) for (const u of urlCache.values()) if (u.startsWith('blob:')) URL.revokeObjectURL(u);
  urlCache.clear();
}

/** <img> listo para insertar con el SVG como imagen (o null si no procede: ver svgImageUrl). */
export function svgImg(svg, { className = '', alt = '', allowText = false, fontCss = '', decoding = 'async' } = {}) {
  if (typeof document === 'undefined') return null;
  const src = svgImageUrl(svg, { allowText, fontCss });
  if (!src) return null;
  const img = document.createElement('img');
  img.src = src; img.alt = alt; img.decoding = decoding; img.draggable = false;
  if (className) img.className = className;
  return img;
}
