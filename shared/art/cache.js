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

// ───────── SVG con texto -> <img> + SVG diminuto solo con los <text> ─────────
/**
 * Separa un SVG en el dibujo SIN <text> y los <text> (para pintar el dibujo como <img> y el texto en línea, donde sí
 * existen las tipografías web). Cada texto conserva sus grupos ascendentes <g transform="…" clip-path="url(#id)"> (p. ej. el
 * índice girado 180° de las cartas o el recorte de los sobres; los <clipPath> usados se copian en `defs`). No procede
 * (null) si hay CSS/animaciones propias, texto con url(#…), o un texto dentro de un grupo con otro atributo (filter, opacity…),
 * porque no se puede sacar sin cambiar el dibujo.
 * Devuelve { body, texts, defs, viewBox }; `texts` son cadenas SVG ya envueltas en sus grupos. Ver `overlaySvg`.
 */
export function splitSvgText(raw) {
  raw = String(raw || '');
  if (!raw.includes('<svg') || hasLiveStyle(raw)) return null;
  const texts = [];
  const stack = [];
  const clips = new Set();
  let ok = true;
  const body = raw.replace(/<g\b[^>]*?(\/?)>|<\/g>|<text\b[\s\S]*?<\/text>/g, (m, selfClose) => {
    if (m.startsWith('<text')) {
      if (m.includes('url(')) ok = false;
      for (const t of stack) {
        if (!/^<g(?: (?:transform|clip-path)="[^"]*")+>$/.test(t)) ok = false;
        for (const c of t.matchAll(/clip-path="url\(#([^)]+)\)"/g)) clips.add(c[1]);
      }
      texts.push(stack.join('') + m + '</g>'.repeat(stack.length));
      return '';
    }
    if (m === '</g>') stack.pop(); else if (!selfClose) stack.push(m);
    return m;
  });
  if (!ok) return null;
  let defs = '';
  for (const id of clips) {
    const d = raw.match(new RegExp('<clipPath\\b[^>]*\\bid="' + id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"[\\s\\S]*?</clipPath>'));
    if (!d) return null;
    defs += d[0];
  }
  return { body, texts, defs, viewBox: (raw.match(/viewBox="([^"]+)"/) || [])[1] || '' };
}

/** SVG diminuto con los textos de `splitSvgText` (y sus clipPath, con ids propios para no chocar con otras copias). */
export function overlaySvg(sp, attrs = '') {
  if (!sp.texts.length) return '';
  const inner = (sp.defs ? `<defs>${sp.defs}</defs>` : '') + sp.texts.join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${sp.viewBox || '0 0 100 100'}"${attrs ? ' ' + attrs : ''}>${sp.defs ? uniquifyIds(inner) : inner}</svg>`;
}

/**
 * HTML de `<div class="arc-img flow"><img …>[<svg>textos</svg>]</div>` para un SVG (cadena), o la propia cadena si no procede
 * (sin DOM, con foil/animaciones, texto dentro de grupos…). Mismo dibujo con 1–2 nodos en vez de cientos y la imagen
 * se rasteriza una sola vez. Los ids no importan: la imagen es un documento aparte.
 */
export function svgImgHtml(raw, { label = '' } = {}) {
  if (typeof document === 'undefined') return raw;
  const sp = splitSvgText(raw);
  if (!sp) return raw;
  const src = svgImageUrl(sp.body, { allowText: true });
  if (!src) return raw;
  const lbl = String(label).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const txt = overlaySvg(sp, lbl ? `role="img" aria-label="${lbl}"` : 'aria-hidden="true"');
  return `<div class="arc-img flow"><img src="${src}" alt="" decoding="async" draggable="false">${txt}</div>`;
}
