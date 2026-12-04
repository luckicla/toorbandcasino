// Apertura de sobre «estilo Balatro / Hearthstone, pero mística».
//   1. El sobre llega flotando, la escena se oscurece y el fondo gira.
//   2. Cargas el sobre (mantén pulsado, haz clic varias veces o desliza por la tira): vibra, se encienden las runas del borde.
//      Al pasar el umbral empieza «el ritual» (el stinger 'sobre' dura 2,75 s) y el rasgado cae justo en su golpe final.
//   3. Rasgado de la tira con papel y oro, luz desde dentro, las cartas salen en arco y se colocan boca abajo
//      con un aura del color de su rareza (suspense: delata la carta antes de voltearla).
//   4. Volteo por rareza: común sencillo · rara con anillo azul · épica con explosión púrpura y runas · mítica con
//      rayos a pantalla completa, cámara lenta, sacudida y destello del fondo. Foil holográfico que sigue al ratón.
//   5. Resumen con «Abrir otro» y «Ver colección».
// Rendimiento: solo transform/opacity; las partículas van en UN canvas (openfx.js); el SVG de cada carta se genera una vez
// y se cachea; will-change solo mientras anima.
import { h, fromHTML, clamp, reducedMotion, fmt } from './ui.js';
import { arcanaSVG, cardBackSVG, packSVG, arcanaOf, rarityLabel, ITEM_INFO } from './assets.js';
import { icon, coin } from './icons.js';
import { loadDecks, deckName } from './decks.js';
import { playBoxOpening, forceCloseBoxOpening } from './boxopening.js';
import { store } from './store.js';
import { createFx, rayTexture } from './openfx.js';
import { svgImg } from '../shared/art/cache.js';

const RAR_ORDER = { comun: 0, raro: 1, epico: 2, mitico: 3 };
const RC = { comun: '#cbc5b4', raro: '#5aa8ff', epico: '#b878ff', mitico: '#ffd35c' };
const GOLD = ['#ffe9a8', '#ffd25a', '#fff6d6', '#e8c56d'];
const PAPER = ['#f3e7c4', '#e6d3a0', '#fff8e0', '#d9c28a', '#c9a45a'];
const RAINBOW = ['#ff5fa8', '#5fd8ff', '#ffe95f', '#9d7bff', '#7dffb0'];
const DUSTC = ['#f1e2b6', '#d8c28a', '#ffffff'];

// Geometría del sobre (viewBox 320×460 del arte): la tira de sellado ocupa y ∈ [10, 46]; el rasgado va en y = 50.
const SVG_H = 460, TEAR = 50, TOP_H = 58, BOT_0 = 42;
const RUNE_N = 12;
const RITUAL_MS = 2750;     // duración del stinger 'sobre' hasta su golpe
const SPARK_MS = 420;       // el rasgado (chispa recorriendo la tira) termina justo en el golpe
const MYTH_HIT = 1500;      // el stinger 'mitica' sube 1,5 s y golpea
const LOCK_AT = 0.42;       // carga a partir de la cual el ritual ya no se detiene

/* ───────── Runas (trazos propios, no dependen de ninguna fuente) ───────── */
const RUNES = [
  'M2 15V1M2 5L8 1M2 9L8 5', 'M2 15V1L8 6V15', 'M2 15V1M2 4L8 8L2 12', 'M2 15V1M2 4L8 8M2 9L8 13', 'M2 15V1L8 4.5L2 8L8 15', 'M8 3L3 8L8 13',
  'M2 2L8 14M8 2L2 14', 'M2 15V1L8 4.5L2 8', 'M2 1V15M8 1V15M2 6L8 10', 'M5 15V1M1 5L5 1L9 5', 'M2 15V1L7 4L2 8L7 11.5L2 15', 'M5 1L1 5L5 8L9 5ZM3 15L5 8L7 15',
];
const runeSVG = (i, cls = '') => `<svg class="${cls}" viewBox="0 0 10 16" aria-hidden="true"><path d="${RUNES[i % RUNES.length]}"/></svg>`;
function mandalaSVG() {
  let g = '';
  for (let i = 0; i < 24; i++) g += `<g transform="rotate(${i * 15} 200 200) translate(196 6) scale(.55)"><path d="${RUNES[i % RUNES.length]}"/></g>`;
  let star = '';
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, b = ((i + 3) / 8) * Math.PI * 2; star += `M${(200 + 128 * Math.cos(a)).toFixed(1)} ${(200 + 128 * Math.sin(a)).toFixed(1)}L${(200 + 128 * Math.cos(b)).toFixed(1)} ${(200 + 128 * Math.sin(b)).toFixed(1)}`; }
  return `<svg viewBox="0 0 400 400" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="200" cy="200" r="196" stroke-width="1.2"/><circle cx="200" cy="200" r="170" stroke-width=".7"/><circle cx="200" cy="200" r="132" stroke-width=".9" stroke-dasharray="2 6"/><path d="${star}" stroke-width=".8"/><g stroke-width="1.6">${g}</g></g></svg>`;
}

/* ───────── Cachés y puentes opcionales (fondo WebGL y música) ───────── */
// El SVG de cada carta/sobre se genera UNA vez por escena; assets.js ya los memoiza (memoArt, ids únicos): no se regenera por fotograma ni entre aperturas.
const cached = (_key, fn) => fn();

/**
 * Arte pesado (arcano: ~650 elementos + filtros SVG; sobre: ~130 KB) → <img>: el navegador lo rasteriza UNA vez y luego solo mueve una textura
 * mientras vuela/gira (nada de re-evaluar feTurbulence ni cientos de paths al inclinar). Dentro de una imagen no existe la tipografía de la
 * página, así que los <text> se separan en un <svg> ligero superpuesto (2-3 nodos) y conservan Cinzel. El CSS animado del foil
 * (<style>) se quita: el brillo holográfico lo ponen las capas .pk-foil/.pk-glint (transform/opacity en el compositor).
 */
const artCache = new Map();
function artSplit(key, make, wrap = '') {
  let e = artCache.get(key);
  if (e) return e;
  const svg = make();
  const texts = [];
  const body = svg.replace(/<text[\s\S]*?<\/text>/g, (m) => { texts.push(m); return ''; }).replace(/<style[\s\S]*?<\/style>/g, '');
  const open = (svg.match(/<svg[^>]*>/) || [''])[0];
  e = { svg, body, over: texts.length ? open + (wrap ? `<g transform="${wrap}">` : '') + texts.join('') + (wrap ? '</g>' : '') + '</svg>' : '' };
  if (artCache.size > 40) artCache.delete(artCache.keys().next().value);
  artCache.set(key, e);
  return e;
}
/** Nodo con el arte como <img> (+ texto en vivo). `crop(str)` ajusta el viewBox (mitades del sobre). Sin Blob/imagen: SVG en línea como antes. */
function artNode(e, cls, decodes, crop = (x) => x) {
  const img = svgImg(crop(e.body), { className: 'pk-img' });
  if (!img) return fromHTML(crop(e.svg), cls);
  const box = fromHTML('', cls);
  box.append(img);
  if (e.over) box.insertAdjacentHTML('beforeend', crop(e.over));
  if (decodes && img.decode) decodes.push(img.decode().catch(() => {}));
  return box;
}

let bgRef = null;
if (typeof window !== 'undefined' && !window.tbcBg) import('./bg/index.js').then((m) => { bgRef = m.bg || m.default || null; }).catch(() => { /* sin fondo animado */ });
const BG = () => (typeof window !== 'undefined' && window.tbcBg) || bgRef || null;
const bgCall = (fn, ...a) => { try { const b = BG(); if (b && typeof b[fn] === 'function') return b[fn](...a); } catch { /* el fondo nunca rompe la apertura */ } return undefined; };

let musicRef = (typeof window !== 'undefined' && (window.music || window.toorbandMusic)) || null;
if (!musicRef) import('./audio/music.js').then((m) => { musicRef = m.music || m.default || null; }).catch(() => { /* sin música */ });
const mus = () => (typeof window !== 'undefined' && (window.music || window.toorbandMusic)) || musicRef;
/** Stingers de la banda sonora: sobre · comun · rara · epica · mitica · exotica. Fallan en silencio. */
const sting = (name, opts) => { try { const m = mus(); if (m && typeof m.stinger === 'function') m.stinger(name, opts); } catch { /* ignore */ } };
const drown = (on) => { try { const m = mus(); if (m && typeof m.drown === 'function') m.drown(on); } catch { /* ignore */ } };

const rnd = (a, b) => a + Math.random() * (b - a);
const tr = (x, y, a = 0, s = 1) => `translate(${x}px, ${y}px) rotate(${a}deg) scale(${s})`;
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

function normalize(items) {
  return (items || []).map((it) => {
    if (it.kind === 'deck') return { ...it, exotic: it.exotic !== false, name: deckName(it.id, it.exotic !== false), baseName: deckName(it.id), rarity: 'mitico' };
    if (it.kind === 'arcana') {
      const a = arcanaOf(it.id);
      return { ...it, name: a.name, rarity: a.rarity || 'comun', label: rarityLabel(a.rarity) };
    }
    const info = ITEM_INFO[it.id] || { name: it.id, icon: 'sparkle', rarity: 'comun' };
    return { ...it, kind: 'item', name: info.name, icon: info.icon, rarity: info.rarity, desc: info.desc, label: it.qty != null ? '×' + fmt(it.qty) : '' };
  });
}
/** Polvo que aporta un objeto del sobre (duplicado con polvo, o el propio ítem «polvo»). */
const dustOf = (it) => (it.kind === 'arcana' && !it.isNew && it.dupe ? Number(it.dust) || 0 : it.kind === 'item' && it.id === 'polvo' ? Number(it.qty) || 0 : 0);

/**
 * Abre el overlay y reproduce la animación. Devuelve una promesa que se resuelve al cerrar con
 * `{ again, collection }` (el llamador decide si abrir otro sobre; «Ver colección» ya navega solo).
 */
export async function playOpening(pack, rawItems, opts = {}) {
  if ((rawItems || []).some((it) => it.kind === 'deck')) { try { await loadDecks(); } catch { /* nombres por id */ } }
  return openingScene(pack, rawItems, opts);
}

function openingScene(pack, rawItems) {
  return new Promise((resolve) => {
    const all = normalize(rawItems);
    const items = all.filter((it) => it.kind !== 'deck');
    const deckItems = all.filter((it) => it.kind === 'deck');
    const n = items.length;
    const reduce = reducedMotion();           // solo reduce la sacudida (no el resto de efectos)
    const coarse = !!window.matchMedia?.('(pointer: coarse)').matches;
    const active = new Set(), pendingWaits = new Set(), timers = new Set();
    let skipped = false, ready = false, closed = false, phase = 'intro', rate = 1, view = 'row';
    let flippedCount = 0, running = 0, focusLock = false, finishing = false, revealing = false, boxScene = false, lastMythic = false;
    let dustTotal = 0, dustShown = 0;
    const result = { again: false, collection: false };
    const decksDone = [];

    const setPhase = (p) => { phase = p; overlay.dataset.phase = p; };

    /* ── Animación (Web Animations: solo transform/opacity) ── */
    const wcCount = new WeakMap();
    const wc = (el, d) => {
      const k = (wcCount.get(el) || 0) + d;
      wcCount.set(el, Math.max(0, k));
      el.style.willChange = k > 0 ? 'transform, opacity' : '';
    };
    const A = (el, kf, opt = {}) => {
      const a = el.animate(kf, { fill: 'both', ...opt });
      active.add(a); wc(el, 1);
      if (rate !== 1) a.playbackRate = rate;
      const p = a.finished.then(() => {}, () => {}).then(() => { active.delete(a); wc(el, -1); });
      p.anim = a;
      if (skipped) { try { a.finish(); } catch { /* ya terminada */ } }
      return p;
    };
    /** Anima el transform de un elemento desde donde esté hasta `to` y lo deja fijado en su estilo. */
    const mv = (el, to, ms, easing = 'cubic-bezier(.2,.9,.3,1)', mid) => {
      const cur = getComputedStyle(el).transform;
      for (const a of el.getAnimations()) if (a.effect?.getTiming().iterations !== Infinity) a.cancel();
      el.style.transform = cur && cur !== 'none' ? cur : '';
      const kf = [{ transform: el.style.transform || 'none' }, ...(mid ? [].concat(mid) : []), { transform: to }];
      const p = A(el, kf, { duration: ms, easing });
      return onDone(p, () => { el.style.transform = to; });
    };
    /** Al terminar la animación (solo si terminó, no si se canceló): fija el estado final y la libera. */
    const onDone = (p, fn) => p.then(() => {
      if (p.anim.playState !== 'finished') return;
      fn();
      try { p.anim.cancel(); } catch { /* ya */ }
    });
    const wait = (ms) => {
      if (skipped || ms <= 0) return Promise.resolve();
      return new Promise((res) => {
        const w = { res }; w.t = setTimeout(() => { pendingWaits.delete(w); res(); }, ms);
        pendingWaits.add(w);
      });
    };
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); if (!closed) fn(); }, ms); timers.add(t); return t; };
    const setRate = (r) => { rate = r; for (const a of active) { try { a.updatePlaybackRate(r); } catch { /* ignore */ } } };

    /* ── Geometría ── */
    let G = geo();
    function geo() {
      const W = window.innerWidth, H = window.innerHeight, narrow = W < 620;
      const cw = Math.round(clamp(Math.min(W * (narrow ? 0.38 : n > 3 ? 0.27 : 0.32), H * (narrow ? 0.26 : 0.29)), 82, 200));
      const ch = cw * 5 / 3;
      const spacing = n > 1 ? Math.min(cw * (narrow ? 0.9 : 0.94), (W * 0.9 - cw) / (n - 1)) : 0;
      const spread = n > 4 ? 6 : 8;
      const pos = items.map((_, i) => {
        const mid = i - (n - 1) / 2;
        return { x: mid * spacing, y: Math.abs(mid) ** 2 * cw * 0.045 + H * 0.01, a: mid * spread };
      });
      return { W, H, narrow, cw, ch, pos };
    }
    function sumLayout() {
      const { W, H, narrow, cw } = G;
      const panelH = narrow ? 176 : 148, top = Math.max(narrow ? 58 : 72, H * 0.1);
      const areaH = H - top - panelH - 12, gap = narrow ? 8 : 14, labH = narrow ? 32 : 38;
      let best = null;
      for (const rows of n > 3 ? [1, 2] : [1]) {
        const cols = Math.ceil(n / rows);
        const w = Math.min((W * 0.94 - (cols - 1) * gap) / cols, (((areaH - (rows - 1) * gap) / rows) - labH) * 0.6, 232);
        if (!best || w > best.w) best = { rows, cols, w };
      }
      const w = Math.max(56, best.w), hh = w * 5 / 3, totalH = best.rows * (hh + labH) + (best.rows - 1) * gap;
      const y0 = top + Math.max(0, (areaH - totalH) / 2);
      const pos = items.map((_, i) => {
        const r = Math.floor(i / best.cols), col = i % best.cols;
        const cnt = r < best.rows - 1 ? best.cols : n - best.cols * (best.rows - 1);
        return { x: (col - (cnt - 1) / 2) * (w + gap), y: y0 + r * (hh + labH + gap) + hh / 2 - H / 2 };
      });
      return { s: w / cw, w, hh, labH, pos };
    }
    const homeOf = (c) => tr(c.x, c.y, c.a, 1);
    const liftOf = (c, s = 1.1) => tr(c.x, c.y - G.ch * 0.07, 0, s);

    /* ── DOM ── */
    const decodes = [];                                   // decodificación del arte (se espera la del sobre antes de la entrada; la de las cartas va en segundo plano)
    const packArt = artSplit('pack:' + pack.id, () => packSVG(pack.id), 'translate(10 10)');
    const packHTML = packArt.svg;
    const cropOk = packHTML.includes('viewBox="0 0 320 460"');
    const topBox = cropOk ? { y0: 0, hh: TOP_H } : { y0: 0, hh: SVG_H };
    const botBox = cropOk ? { y0: BOT_0, hh: SVG_H - BOT_0 } : { y0: 0, hh: SVG_H };
    const crop2 = (x, box) => x.replace('viewBox="0 0 320 460"', `viewBox="0 ${box.y0} 320 ${box.hh}"`);
    const zigY = (i) => TEAR + (i % 2 ? 2.6 : -2.2) + Math.sin(i * 1.7) * 1.1;
    const zigPoly = (box, dir) => {
      const steps = 18, pts = [];
      for (let i = 0; i <= steps; i++) pts.push(`${(100 * i / steps).toFixed(1)}% ${(((zigY(i) - box.y0) / box.hh) * 100).toFixed(2)}%`);
      return dir === 'top' ? `polygon(0 0, 100% 0, ${pts.slice().reverse().join(', ')})` : `polygon(${pts.join(', ')}, 100% 100%, 0 100%)`;
    };
    const topEl = artNode(packArt, 'pk-part pk-top', decodes, (x) => (cropOk ? crop2(x, topBox) : x));
    const botEl = artNode(packArt, 'pk-part pk-bot', decodes, (x) => (cropOk ? crop2(x, botBox) : x));
    const packDecoded = Promise.all(decodes.splice(0));
    for (const [el, box, dir] of [[topEl, topBox, 'top'], [botEl, botBox, 'bottom']]) {
      el.style.top = (box.y0 / SVG_H * 100) + '%'; el.style.height = (box.hh / SVG_H * 100) + '%';
      el.style.clipPath = zigPoly(box, dir); el.style.webkitClipPath = el.style.clipPath;
    }
    topEl.style.transformOrigin = `100% ${((TEAR - topBox.y0) / topBox.hh * 100).toFixed(1)}%`;
    const tearPct = (TEAR / SVG_H * 100) + '%';
    const slit = h('div.pk-slit', { style: { top: tearPct } });
    const spark = h('div.pk-spark', { style: { top: tearPct } });
    const seam = h('div.pk-seam', { style: { top: `calc(${tearPct} - 1%)` } });
    const glow = h('div.pk-glow');
    const shadow = h('div.pk-shadow');
    const runesEl = h('div.pk-runes', Array.from({ length: RUNE_N }, (_, i) => {
      const P = [[22, -5.5], [50, -7], [78, -5.5], [108, 25], [108, 50], [108, 75], [78, 105.5], [50, 107], [22, 105.5], [-8, 75], [-8, 50], [-8, 25]][i];
      return h('span.pk-rune', { style: { left: P[0] + '%', top: P[1] + '%' }, html: runeSVG(i * 5 + 1) });
    }));
    const packInner = h('div.pk-pack', glow, botEl, seam, topEl, slit, spark);
    const floatEl = h('div.pk-float', shadow, runesEl, packInner);
    const packPos = h('div.pk-pack-pos', { role: 'button', tabindex: '0', 'aria-label': `${pack.name}: mantén pulsado o haz clic varias veces para rasgar el sobre` }, floatEl);
    const beam = h('div.pk-beam');
    const mandala = h('div.pk-mandala', { html: mandalaSVG() });
    // rayos: texturas pre-renderizadas (una vez) en vez de repeating-conic-gradient + mask-image sobre capas enormes
    const TEX = {
      rays: () => rayTexture({ color: '#e8c56d', alpha: 0.5, wedge: 1.2, period: 9, hold: 0, size: 640 }),
      burstA: () => rayTexture({ color: '#ffe287', alpha: 0.78, wedge: 3.5, period: 16, hold: 0.06, size: 640 }),
      burstB: () => rayTexture({ color: '#ff9646', alpha: 0.6, from: 7, wedge: 2, period: 11, hold: 0.06, size: 512 }),
      aura: () => rayTexture({ color: '#ffe082', alpha: 0.7, wedge: 4, period: 18, hold: 0.2, size: 256 }),
    };
    const rays = h('div.pk-rays', { style: { backgroundImage: TEX.rays() } }), rays2 = h('div.pk-rays.b');
    const cardsBox = h('div.pk-cards');
    const dim = h('div.pk-dim');
    const under = h('div.pk-under');
    cardsBox.append(dim);
    const shake = h('div.pk-shake', h('div.pk-glowbg'), mandala, rays, rays2, under, packPos, beam, cardsBox);
    const fx = createFx(shake);
    const world = h('div.pk-world', shake);
    const veil = h('div.pk-veil');
    const flash = h('div.pk-flash');
    const caption = h('div.pk-caption', { 'aria-live': 'polite' });
    const hint = h('p.pk-hint', '');
    const bar = h('div.pk-bar', h('i'));
    const btnAll = h('button.btn.gold', { type: 'button', hidden: true, onClick: () => revealAll() }, 'Revelar todo');
    const btnSkip = h('button.btn.ghost.sm', { type: 'button', onClick: () => skip() }, 'Saltar');
    const actions = h('div.pk-actions', btnSkip, btnAll);
    const dustNum = h('b', '+0');
    const dustPill = h('div.pk-dust', { 'aria-live': 'polite', title: 'Polvo arcano ganado' }, h('span.ico', { html: icon('dust', 18) }), h('span', 'Polvo'), dustNum);
    const btnClose = h('button.pk-close', { type: 'button', 'aria-label': 'Cerrar', html: icon('close', 20), onClick: () => close() });
    const slabels = h('div.pk-slabels');
    const btnAgain = h('button.btn.gold.lg', { type: 'button', onClick: () => { result.again = true; close(); } }, 'Abrir otro ', h('span.pk-price', h('span.coin-ico', { html: coin(18) }), fmt(pack.price ?? 0)));
    const btnColl = h('button.btn.ghost.lg', { type: 'button', onClick: () => { result.collection = true; try { location.hash = '#/collection'; } catch { /* sin hash */ } close(); } }, 'Ver colección');
    const sumChips = h('div.pk-sum-chips');
    const summary = h('div.pk-summary', h('div.pk-sum-title', 'El destino está echado'), sumChips, h('div.pk-sum-actions', btnAgain, btnColl));
    const overlay = h('div.opening.pk', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Apertura de ' + pack.name, style: { '--pw': 'min(330px, 58vw, 40vh)' } },
      h('div.op-bg'), veil, h('h2.op-title', pack.name), world, flash, slabels, caption, hint, bar, dustPill, btnClose, summary, actions);
    // Fondo WebGL (window.tbcBg): si existe, el overlay se vuelve transparente y se oculta la página para que se vea girar.
    const bgPrev = BG();
    let bgRelease = null, bgSaved = null;
    if (bgPrev) {
      overlay.classList.add('has-bg'); document.body.classList.add('pk-bg');
      try { bgRelease = typeof bgPrev.hold === 'function' ? bgPrev.hold('opening') : (bgPrev.setScene('opening'), null); } catch { /* sin escena */ }
      bgCall('setFocus', 0.5, 0.5);
      // el fondo WebGL baja de calidad mientras dura la apertura (la escena es oscura y el protagonismo es de las cartas): menos píxeles y 30 fps
      try {
        if (typeof bgPrev.configure === 'function') {
          const cur = bgPrev.configure({});
          bgSaved = { scale: cur.scale, fps: cur.fps };
          bgPrev.configure({ scale: Math.min(cur.scale ?? 0.5, 0.35), fps: Math.min(cur.fps ?? 60, 30) });
        }
      } catch { /* sin ajustes de calidad */ }
    }
    document.body.append(overlay);
    document.body.classList.add('modal-open');
    requestAnimationFrame(() => overlay.classList.add('in'));
    const cards = [];
    let resolveCards;
    const cardsReady = new Promise((r) => { resolveCards = r; });

    /* ── Utilidades visuales ── */
    const pulseBg = (color, strength, duration) => bgCall('pulse', duration ? { color, strength, duration } : { color, strength });
    const bgFocusAt = (x, y) => bgCall('setFocus', x / G.W, y / G.H);
    const centerOf = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const shakeWorld = (amp, ms = 520) => {
      if (skipped) return;
      amp *= reduce ? 0.2 : 1;
      const kf = [];
      const N = 12;
      for (let i = 0; i <= N; i++) { const d = 1 - i / N; kf.push({ transform: i === N ? 'translate(0,0) rotate(0)' : `translate(${(rnd(-1, 1) * amp * d).toFixed(1)}px, ${(rnd(-1, 1) * amp * d * 0.7).toFixed(1)}px) rotate(${(rnd(-1, 1) * amp * d * 0.05).toFixed(2)}deg)` }); }
      A(shake, kf, { duration: ms, easing: 'linear', fill: 'none' });
    };
    const flashOn = (color, peak = 0.7, ms = 700) => {
      flash.style.background = `radial-gradient(circle at 50% 50%, #fff, ${color} 45%, transparent 100%)`;
      A(flash, [{ opacity: 0 }, { opacity: peak, offset: 0.14 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'none' });
    };
    const slowmo = (ms, to = 0.3) => {
      if (skipped) return;
      setRate(to); fx.timeScale(to);
      later(() => { setRate(0.6); fx.timeScale(0.6); }, ms * 0.55);
      later(() => { setRate(1); fx.timeScale(1); }, ms);
    };

    /* ── Cartas ── */
    function buildCard(it, i) {
      const lvl = RAR_ORDER[it.rarity];
      const p = G.pos[i];
      const front = h('div.oc-face.oc-front', { 'aria-hidden': 'true' });   // no hay spoilers para lectores de pantalla hasta voltearla
      if (it.kind === 'arcana') front.append(artNode(artSplit(`arc:${it.id}:${it.foil ? 1 : 0}`, () => arcanaSVG(it.id, { foil: !!it.foil })), 'oc-art', decodes));
      else front.append(h('div.oc-item', h('span.oc-item-ico', { html: icon(it.icon, 54) }), h('b', it.name), h('span.oc-item-qty', '×' + fmt(it.qty ?? 1))));
      let foilI = null;
      if (it.foil) { foilI = h('div.pk-foil-i'); front.append(h('div.pk-foil', foilI)); }
      const glare = h('div.pk-glare');
      front.append(glare);
      const tags = h('div.oc-tags');
      if (it.kind === 'arcana' && it.isNew) tags.append(h('span.oc-tag.new', 'Nueva'));
      else if (it.kind === 'arcana' && it.dupe) tags.append(h('span.oc-tag.dupe', it.dust ? `+${fmt(it.dust)} polvo` : 'Repetida'));
      if (it.foil) tags.append(h('span.oc-tag.foil', 'Foil'));
      front.append(tags);
      const back = h('div.oc-face.oc-back', artNode(artSplit('back', () => cardBackSVG()), 'oc-art', decodes), it.foil && h('div.pk-glint'));
      const inner = h('div.oc-inner', back, front);
      const tl = h('div.oc-tilt', inner);
      const aura = h('div.pk-aura', h('i.glow'), lvl >= 2 && h('i.ring'), lvl === 3 && h('i.rays', { style: { backgroundImage: TEX.aura() } }));
      const el = h('div.oc.r-' + it.rarity, { role: 'button', tabindex: '0', 'data-notip': '', 'aria-label': `Carta ${i + 1} sin revelar`, style: { '--cw': G.cw + 'px', opacity: 0, transform: tr(0, 0, 0, 0.4), zIndex: String(2 + i) } }, aura, tl);
      const c = { it, el, front, tl, inner, aura, glare, foilI, i, lvl, x: p.x, y: p.y, a: p.a, flipped: false, landed: false, tiltOn: false };
      el.addEventListener('click', () => flip(c));
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); flip(c); } });
      // gesto táctil: deslizar hacia arriba sobre la carta también la voltea
      let sy = null;
      el.addEventListener('pointerdown', (e) => { sy = e.clientY; });
      el.addEventListener('pointerup', (e) => { if (sy != null && sy - e.clientY > 30 && !c.flipped) flip(c); sy = null; });
      el.addEventListener('pointercancel', () => { sy = null; });
      return c;
    }
    function buildCards() {
      items.forEach((it, i) => { const c = buildCard(it, i); cards.push(c); cardsBox.append(c.el); });
    }

    /* ── Interacción del sobre: cargar ── */
    let charge = 0, vis = 0, holding = false, downAt = 0, downX = 0, punch = 0, litN = 0, sparkAcc = 0, lastTouch = 0, ritualT = -1, hintStage = -1, nudged = false;
    const HOLD_S = 1.25, DECAY_S = 2.6, PUNCH = 0.26;
    const packRect = () => packPos.getBoundingClientRect();
    const setHint = (t) => { if (hint.textContent !== t) hint.textContent = t; };
    function lightRune(i) {
      runesEl.children[i]?.classList.add('on');
      pulseBg('#ffd98a', 0.1 + i * 0.015);
      const r = runesEl.children[i]?.getBoundingClientRect();
      if (r) fx.burst(r.left + r.width / 2, r.top + r.height / 2, { n: 5, colors: GOLD, speed: [30, 110], life: [0.3, 0.7], size: [3, 7], g: 0, kind: 'star' });
    }
    function dimRune(i) { runesEl.children[i]?.classList.remove('on'); }
    function onPunch(x, y) {
      punch = 1;
      fx.burst(x, y, { n: 8, colors: GOLD, speed: [60, 200], life: [0.3, 0.7], size: [3, 7], g: 120, kind: 'glow' });
    }
    function pdown(e) {
      if (phase !== 'charge' && phase !== 'ritual') return;
      if (e.button != null && e.button > 0) return;
      e.preventDefault();
      try { packPos.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
      holding = true; downAt = performance.now(); downX = e.clientX; lastTouch = downAt;
      if (phase === 'ritual') onPunch(e.clientX, e.clientY);
    }
    function pmove(e) {
      if (!holding || phase !== 'charge') return;
      const pw = packRect().width, dx = Math.abs(e.clientX - downX);
      if (dx > 14) charge = Math.max(charge, clamp(dx / (pw * 0.85), 0, 1) * 0.9);
    }
    function pup(e) {
      if (!holding) return;
      holding = false;
      const now = performance.now();
      if (now - downAt < 240 && phase === 'charge') {
        charge = Math.min(1, charge + PUNCH);
        onPunch(e.clientX ?? G.W / 2, e.clientY ?? G.H / 2);
      }
      lastTouch = now;
    }
    packPos.addEventListener('pointerdown', pdown);
    packPos.addEventListener('pointermove', pmove);
    packPos.addEventListener('pointerup', pup);
    packPos.addEventListener('pointercancel', () => { holding = false; });
    packPos.addEventListener('contextmenu', (e) => e.preventDefault());
    packPos.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); e.stopPropagation(); pdown({ preventDefault() {}, pointerId: -1, button: 0, clientX: G.W / 2, clientY: G.H / 2 }); }
    });
    packPos.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') { const r = packRect(); pup({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }); } });
    const onBlur = () => { holding = false; };
    window.addEventListener('blur', onBlur);

    let chargeOff = null;
    function startCharge() {
      setPhase('charge');
      packPos.style.pointerEvents = 'auto';
      overlay.classList.add('charging');
      setHint(coarse ? 'Mantén pulsado el sobre o desliza por la tira' : 'Mantén pulsado el sobre, o haz clic varias veces');
      lastTouch = performance.now();
      chargeOff = fx.ticker(chargeTick);
    }
    function lockRitual() {
      setPhase('ritual'); ritualT = 0; charge = Math.max(charge, LOCK_AT);
      sting('sobre');                 // 2,75 s de crescendo; su golpe coincide con el rasgado
      setHint('El sobre despierta…');
      hintStage = 9;
    }
    function chargeTick(dt, now) {
      if (phase !== 'charge' && phase !== 'ritual') return;
      if (phase === 'charge') {
        if (holding && now - downAt > 200) charge += dt / HOLD_S;
        else if (!holding && charge > 0) charge = Math.max(0, charge - dt / DECAY_S);
        charge = Math.min(1, charge);
        if (charge >= LOCK_AT) lockRitual();
        if (!nudged && now - lastTouch > 5500) { nudged = true; A(floatEl, [{ transform: 'rotate(0)' }, { transform: 'rotate(-3deg)' }, { transform: 'rotate(3deg)' }, { transform: 'rotate(-2deg)' }, { transform: 'rotate(0)' }], { duration: 700, fill: 'none' }); later(() => { nudged = false; lastTouch = performance.now(); }, 3000); }
      }
      if (phase === 'ritual') {
        ritualT += dt * 1000;
        const k = clamp(ritualT / RITUAL_MS, 0, 1);
        charge = LOCK_AT + (1 - LOCK_AT) * (k * k * (3 - 2 * k) * 0.35 + k * 0.65);
        if (ritualT >= RITUAL_MS - SPARK_MS) { rip(); return; }
      }
      vis += (charge - vis) * Math.min(1, dt * 9);
      punch = Math.max(0, punch - dt * 4.5);
      const over = holding ? 1.18 : 1;
      const amp = (reduce ? 0.2 : 1) * (vis * vis * 10.5 * over);
      const t = now / 1000;
      const tx = (Math.sin(t * 61) + Math.sin(t * 37) * 0.6) * amp, ty = (Math.sin(t * 53 + 1) + Math.sin(t * 29) * 0.5) * amp * 0.6;
      const rot = Math.sin(t * 47) * vis * vis * (reduce ? 0.35 : 2.4);
      const sc = 1 + vis * 0.055 + punch * 0.07;
      packInner.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
      glow.style.opacity = (0.1 + vis * 0.9).toFixed(3);
      glow.style.transform = `scale(${(0.7 + vis * 0.8).toFixed(3)})`;
      bar.firstChild.style.transform = `scaleX(${vis.toFixed(3)})`;
      rays.style.opacity = (vis * 0.85).toFixed(3);
      if (vis > 0.05) rays.classList.add('on');
      const lit = Math.min(RUNE_N, Math.floor(vis * RUNE_N + 0.0001));
      while (litN < lit) lightRune(litN++);
      while (litN > lit) dimRune(--litN);
      // chispas que entran hacia el sobre
      sparkAcc += dt * vis * 80;
      if (sparkAcc >= 1 && !skipped) {
        const r = packRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        while (sparkAcc >= 1) {
          sparkAcc--;
          const ang = Math.random() * Math.PI * 2, R = r.width * rnd(0.85, 1.6), life = rnd(0.35, 0.6);
          fx.spark(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R * 1.1, -Math.cos(ang) * R / life, -Math.sin(ang) * R * 1.1 / life, { life, size: rnd(3, 7), color: GOLD[(Math.random() * 4) | 0], g: 0, drag: 1, shrink: 0.2, kind: Math.random() < 0.3 ? 'star' : 'glow' });
        }
      }
      const stage = phase === 'ritual' ? 9 : vis > 0.28 ? 2 : vis > 0.08 ? 1 : 0;
      if (stage !== hintStage) { hintStage = stage; if (phase !== 'ritual') setHint(stage === 2 ? '¡Más fuerte!' : stage === 1 ? 'Sigue…' : (coarse ? 'Mantén pulsado el sobre o desliza por la tira' : 'Mantén pulsado el sobre, o haz clic varias veces')); }
    }

    /* ── Rasgado y salida de las cartas ── */
    async function rip() {
      if (phase === 'rip' || phase === 'out' || phase === 'ready') return;
      setPhase('rip');
      holding = false;
      try { chargeOff?.(); } catch { /* ya */ }
      overlay.classList.remove('charging');
      packPos.style.pointerEvents = 'none';
      setHint('');
      A(bar, [{ opacity: 1 }, { opacity: 0 }], { duration: 250 });
      glow.style.opacity = '1'; glow.style.transform = 'scale(1.5)';
      const pr = packRect();
      const cx = pr.left + pr.width / 2, tearY = pr.top + pr.height * (TEAR / SVG_H);
      // 1) la chispa recorre la tira rasgándola
      try { mus()?.sfx?.('rasgar'); } catch { /* sin sonido */ }
      const ease = 'cubic-bezier(.45,0,.85,.55)';
      A(slit, [{ transform: 'scaleX(0)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 1 }], { duration: SPARK_MS, easing: ease });
      A(topEl, [{ transform: 'rotate(0deg)' }, { transform: 'rotate(2deg)', offset: 0.55 }, { transform: 'rotate(7deg)' }], { duration: SPARK_MS, easing: ease });
      const sp = A(spark, [{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${pr.width}px, 0)`, opacity: 1 }], { duration: SPARK_MS, easing: ease });
      const off = fx.ticker(() => {
        if (skipped) return;
        const p = sp.anim.effect?.getComputedTiming().progress ?? 0, x = pr.left + pr.width * p;
        fx.burst(x, tearY, { n: 3, colors: PAPER, kind: 'paper', speed: [60, 240], angle: -Math.PI / 2, spread: 2.4, life: [0.6, 1.2], size: [4, 9], g: 520, shrink: 0.1, spin: 9 });
        fx.burst(x, tearY, { n: 2, colors: GOLD, speed: [80, 260], angle: -Math.PI / 2, spread: 2.2, life: [0.3, 0.7], size: [4, 9], g: 200, kind: 'star' });
      });
      await sp; off();
      if (closed) return;
      // 2) golpe: la tira sale volando, luz desde el interior
      setPhase('out');
      pulseBg('#ffe3a0', 1);
      shakeWorld(11, 560);
      flashOn('#ffe9a8', 0.75, 800);
      fx.ring(cx, tearY, { color: '#ffd98a', r0: 20, r1: Math.max(G.W, G.H) * 0.5, ms: 900, w: 5 });
      fx.ring(cx, tearY, { color: '#ffffff', r0: 10, r1: Math.max(G.W, G.H) * 0.34, ms: 650, w: 3, delay: 80 });
      fx.burst(cx, tearY, { n: 70, colors: GOLD, speed: [120, 520], angle: -Math.PI / 2, spread: 2.6, life: [0.7, 1.6], size: [4, 11], g: 380, kind: ['glow', 'star'] });
      fx.burst(cx, tearY, { n: 36, colors: PAPER, kind: 'paper', speed: [120, 460], angle: -Math.PI / 2, spread: 3, life: [1, 2], size: [5, 12], g: 420, shrink: 0.05, spin: 10 });
      const bx = pr.left + pr.width / 2 - G.W / 2, by = tearY - G.H / 2;
      beam.style.left = `calc(50% + ${bx}px)`; beam.style.top = `calc(50% + ${by}px)`;
      A(beam, [{ opacity: 0, transform: 'translate(-50%, -100%) scaleY(.15)' }, { opacity: 1, transform: 'translate(-50%, -100%) scaleY(1)', offset: 0.35 }, { opacity: 0.85, transform: 'translate(-50%, -100%) scaleY(1.1)' }], { duration: 900, easing: 'ease-out' });
      A(seam, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
      A(slit, [{ opacity: 1 }, { opacity: 0 }], { duration: 480, delay: 120, fill: 'forwards' });
      A(topEl, [{ transform: 'rotate(7deg)', opacity: 1 }, { transform: `translate(${pr.width * 0.5}px, ${-G.H * 0.5}px) rotate(62deg)`, opacity: 0 }], { duration: 1000, easing: 'cubic-bezier(.3,0,.7,.45)' });
      A(runesEl, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
      rays.classList.add('on'); A(rays, [{ opacity: 0.8 }, { opacity: 1 }], { duration: 400 });
      await wait(200);
      // 3) las cartas salen en arco y se colocan boca abajo
      await cardsReady;
      A(botEl, [{ transform: 'translateY(0) rotate(0)', opacity: 1 }, { transform: 'translateY(46vh) rotate(8deg)', opacity: 0 }], { duration: 950, delay: 500, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards' });
      A(seam, [{ opacity: 1 }, { opacity: 0 }], { duration: 700, delay: 450, fill: 'forwards' });
      A(glow, [{ opacity: 1 }, { opacity: 0 }], { duration: 1100, delay: 400, fill: 'forwards' });
      A(beam, [{ opacity: 0.85 }, { opacity: 0 }], { duration: 900, delay: 900, fill: 'forwards' });
      A(shadow, [{ opacity: 1 }, { opacity: 0 }], { duration: 700 });
      const sx = bx, sy = by;
      const flights = cards.map((c, i) => wait(i * 150).then(() => {
        if (closed) return null;
        c.el.classList.add('anim');
        const kf = [], N = 10, apex = G.ch * (0.5 + rnd(0, 0.18)) + Math.abs(c.y - sy) * 0.15, dir = (c.i % 2 ? -1 : 1);
        for (let k = 0; k <= N; k++) {
          const t = k / N, e = 1 - Math.pow(1 - t, 2.3);
          kf.push({ transform: tr(sx + (c.x - sx) * e, sy + (c.y - sy) * e - 4 * apex * t * (1 - t) * (1 - 0.25 * t), c.a * e + Math.sin(t * Math.PI) * dir * 16, 0.32 + 0.68 * Math.min(1, t * 1.5)), opacity: Math.min(1, t * 6), offset: t });
        }
        const p = A(c.el, kf, { duration: 950, easing: 'linear' });
        return onDone(p, () => {
          c.el.style.transform = homeOf(c); c.el.style.opacity = '1';
          c.el.classList.remove('anim'); c.el.classList.add('landed'); c.landed = true;
          const [lx, ly] = centerOf(c.el);
          fx.burst(lx, ly + G.ch * 0.42, { n: 7, colors: ['#cdbf99', '#fff3cf'], speed: [20, 120], angle: Math.PI * 0.5, spread: 3.2, life: [0.4, 0.9], size: [10, 22], g: -10, drag: 0.96, kind: 'glow', a: 0.35, shrink: -1.4 });
        });
      }));
      await Promise.all(flights);
      if (closed) return;
      ready = true; setPhase('ready'); view = 'row';
      overlay.classList.add('ready');
      startIdleFx();
      btnSkip.textContent = 'Saltar';
      btnAll.hidden = !n;
      setHint(n === 0 ? '' : n === 1 ? 'Toca la carta para revelarla.' : coarse ? 'Toca cada carta, o desliza hacia arriba sobre ella.' : 'Toca cada carta para revelarla. Fíjate en su aura…');
      if (skipped) { skipAll(); return; }
      if (n === 0) checkDone();
    }

    /* ── Aura: chispas de las cartas boca abajo (delatan la rareza antes de voltearla) ── */
    function startIdleFx() {
      let acc = 0;
      const off = fx.ticker((dt) => {
        if (closed || skipped || phase === 'summary' || !cards.some((c) => !c.flipped && c.lvl > 0)) { off(); return; }
        for (const c of cards) {
          if (c.flipped || c.lvl < 1) continue;
          acc += dt * [0, 2.2, 6, 16][c.lvl];
          if (acc >= 1) {
            acc = 0;
            const [x, y] = centerOf(c.el), r = c.lvl;
            fx.spark(x + rnd(-G.cw * 0.5, G.cw * 0.5), y + rnd(-G.ch * 0.2, G.ch * 0.5), rnd(-14, 14), rnd(-70, -30) * (0.8 + r * 0.3), { life: rnd(0.9, 1.7), size: rnd(3, 5 + r * 2), color: RC[c.it.rarity], g: -8, drag: 0.99, kind: r > 1 && Math.random() < 0.4 ? 'star' : 'glow', a: 0.9 });
          }
        }
      });
    }

    /* ── Volteo ── */
    const FLIP_EASE = 'cubic-bezier(.3,1.25,.5,1)';
    function flipInner(c, ms, kf, easing = FLIP_EASE) {
      c.el.classList.add('anim');
      const p = A(c.inner, kf || [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], { duration: ms, easing });
      return onDone(p, () => { c.inner.style.transform = 'rotateY(180deg)'; c.el.classList.remove('anim'); });
    }
    function tremble(el, amp, ms, N = 14, grow = true) {
      const kf = [];
      for (let i = 0; i <= N; i++) { const k = grow ? i / N : 1; const a = (reduce ? 0.25 : 1) * amp * (0.3 + k); kf.push({ transform: i === N ? 'translate(0,0) rotate(0)' : `translate(${(i % 2 ? 1 : -1) * a * rnd(0.6, 1.1)}px, ${rnd(-1, 1) * a * 0.3}px) rotate(${(i % 2 ? 1 : -1) * a * 0.18}deg)` }); }
      return A(el, kf, { duration: ms, easing: 'linear', fill: 'none' });
    }

    async function flip(c, { fast = false } = {}) {
      if (!ready || c.flipped || closed || phase === 'summary') return;
      if (focusLock && !fast) { tremble(c.tl, 4, 260, 6, false); return; }
      c.flipped = true; running++; flippedCount++;
      const it = c.it;
      c.el.classList.add('flipped');
      c.el.setAttribute('aria-label', `${it.name}${it.label && it.kind === 'arcana' ? ', ' + it.label : ''}`);
      c.el.style.zIndex = String(10 + flippedCount);
      try {
        if (skipped || fast) revealInstant(c);
        else if (c.lvl === 3) await revealMythic(c);
        else if (c.lvl === 2) await revealEpic(c);
        else if (c.lvl === 1) await revealRare(c);
        else await revealCommon(c);
      } catch (e) { console.warn('[apertura]', e); }
      running--;
      checkDone();
    }

    function revealInstant(c) {
      c.inner.style.transform = 'rotateY(180deg)';
      c.el.style.transform = liftOf(c);
      onRevealed(c, true);
    }
    async function revealCommon(c) {
      sting('comun');
      mv(c.el, liftOf(c, 1.08), 380);
      const pf = flipInner(c, 650);
      await wait(280);
      const [x, y] = centerOf(c.el);
      fx.burst(x, y, { n: 9, colors: [RC.comun, '#fff3cf'], speed: [30, 120], life: [0.4, 0.9], size: [3, 6], g: 40, kind: 'glow', a: 0.8 });
      onRevealed(c);
      await pf;
    }
    async function revealRare(c) {
      sting('rara');
      c.el.classList.add('charging');
      mv(c.el, liftOf(c, 1.14), 420);
      tremble(c.tl, 3, 260, 8);
      await wait(220);
      c.el.classList.remove('charging');
      const pf = flipInner(c, 720);
      await wait(330);
      const [x, y] = centerOf(c.el);
      fx.ring(x, y, { color: RC.raro, r0: 20, r1: G.cw * 1.25, ms: 800, w: 5 });
      fx.ring(x, y, { color: '#bfe0ff', r0: 10, r1: G.cw * 0.9, ms: 600, w: 2.5, delay: 110 });
      fx.burst(x, y, { n: 26, colors: [RC.raro, '#bfe0ff', '#ffffff'], speed: [60, 260], life: [0.6, 1.3], size: [3, 8], g: 80, kind: ['glow', 'star'] });
      pulseBg('raro', 0.35);
      onRevealed(c);
      await pf;
    }
    async function revealEpic(c) {
      c.el.classList.add('charging');
      bgFocusAt(...centerOf(c.el));
      const [x0, y0] = centerOf(c.el);
      mv(c.el, liftOf(c, 1.22), 520);
      const trm = tremble(c.tl, 7, 520, 18);
      // chispas púrpura convergiendo
      let acc = 0, t0 = performance.now();
      const off = fx.ticker((dt) => {
        if (skipped || performance.now() - t0 > 520) { off(); return; }
        acc += dt * 90;
        while (acc >= 1) { acc--; const ang = Math.random() * Math.PI * 2, R = G.cw * rnd(0.9, 1.6), life = 0.4; fx.spark(x0 + Math.cos(ang) * R, y0 + Math.sin(ang) * R, -Math.cos(ang) * R / life, -Math.sin(ang) * R / life, { life, size: rnd(3, 7), color: RC.epico, g: 0, drag: 1, kind: 'glow' }); }
      });
      await trm;
      c.el.classList.remove('charging');
      const pf = flipInner(c, 820);
      await wait(340);
      // ¡explosión púrpura!
      sting('epica');
      const [x, y] = centerOf(c.el);
      flashOn('#a45be0', 0.42, 900);
      shakeWorld(7, 420);
      pulseBg('epico', 0.8);
      for (let k = 0; k < 3; k++) fx.ring(x, y, { color: k === 1 ? '#e2c4ff' : RC.epico, r0: 14, r1: G.cw * (1.5 + k * 0.5), ms: 800 + k * 160, w: 6 - k, delay: k * 110 });
      fx.burst(x, y, { n: 86, colors: [RC.epico, '#e2c4ff', '#ffffff', '#7a3dc2'], speed: [90, 440], life: [0.7, 1.7], size: [3, 10], g: 120, kind: ['glow', 'star'] });
      runeRing(c, x, y, RC.epico);
      onRevealed(c);
      await pf;
      await wait(260);
    }
    /** Anillo de runas girando alrededor de una carta (DOM temporal: 12 nodos, solo transform/opacity). */
    function runeRing(c, x, y, color) {
      const R = G.cw * 0.95;
      const ring = h('div.pk-runering', { style: { left: x + 'px', top: y + 'px', color } },
        Array.from({ length: 12 }, (_, i) => h('span', { style: { transform: `rotate(${i * 30}deg) translateY(${-R}px)` }, html: runeSVG(i) })));
      under.append(ring);
      const spin = ring.animate([{ transform: 'rotate(0deg) scale(.6)', opacity: 0 }, { opacity: 1, offset: 0.18 }, { transform: 'rotate(150deg) scale(1.05)', opacity: 1, offset: 0.7 }, { transform: 'rotate(220deg) scale(1.25)', opacity: 0 }], { duration: 2200, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' });
      spin.finished.then(() => ring.remove(), () => ring.remove());
    }
    async function revealMythic(c) {
      focusLock = true; lastMythic = true;
      const t0 = performance.now();
      sting('mitica');                                    // sube 1,5 s y golpea: el volteo se programa para que el golpe coincida con el canto de la carta
      c.el.classList.add('charging', 'focus');
      c.el.style.zIndex = '60';
      const sc = clamp(Math.min(G.H * 0.6 / G.ch, G.W * 0.8 / G.cw), 1.15, 1.75);
      A(dim, [{ opacity: 0 }, { opacity: 1 }], { duration: 600 });
      A(world, [{ transform: 'scale(1)' }, { transform: 'scale(.975)' }], { duration: MYTH_HIT, easing: 'ease-in', fill: 'none' });
      pulseBg('#ffd35c', 0.35);
      mv(c.el, tr(0, -G.H * 0.02, 0, sc), 760, 'cubic-bezier(.2,.8,.2,1)');
      bgFocusAt(G.W / 2, G.H / 2);
      tremble(c.tl, 10, 760, 22);
      // motas doradas convergen
      let acc = 0;
      const off = fx.ticker((dt) => {
        if (skipped || performance.now() - t0 > MYTH_HIT) { off(); return; }
        const k = (performance.now() - t0) / MYTH_HIT;
        acc += dt * (50 + k * 160);
        while (acc >= 1) { acc--; const ang = Math.random() * Math.PI * 2, R = Math.max(G.W, G.H) * rnd(0.3, 0.6), life = 0.5; fx.spark(G.W / 2 + Math.cos(ang) * R, G.H / 2 + Math.sin(ang) * R, -Math.cos(ang) * R / life, -Math.sin(ang) * R / life, { life, size: rnd(3, 8), color: GOLD[(Math.random() * 4) | 0], g: 0, drag: 1, kind: Math.random() < 0.35 ? 'star' : 'glow' }); }
      });
      const FD = 1100, EDGE = 0.6;
      await wait(MYTH_HIT - FD * EDGE - (performance.now() - t0));
      const pf = flipInner(c, FD, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(86deg)', offset: EDGE, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: 'rotateY(194deg)', offset: 0.86, easing: 'cubic-bezier(.2,.8,.3,1)' }, { transform: 'rotateY(180deg)' }], 'linear');
      await wait(FD * EDGE);
      // ¡BOOM!
      c.el.classList.remove('charging');
      slowmo(900);
      flashOn('#fff1c2', 0.95, 1100);
      shakeWorld(20, 950);
      A(world, [{ transform: 'scale(.975)' }, { transform: 'scale(1.045)', offset: 0.3 }, { transform: 'scale(1)' }], { duration: 800, easing: 'ease-out', fill: 'none' });
      pulseBg('mitico', 1.3, 3);
      const x = G.W / 2, y = G.H / 2 - G.H * 0.02;
      burstRays();
      for (let k = 0; k < 4; k++) fx.ring(x, y, { color: k % 2 ? '#fff4c9' : '#ffd35c', r0: 20, r1: Math.max(G.W, G.H) * (0.45 + k * 0.12), ms: 1100 + k * 150, w: 7 - k, delay: k * 120 });
      fx.burst(x, y, { n: 110, colors: GOLD, speed: [140, 720], life: [0.9, 2.2], size: [4, 13], g: 220, kind: ['glow', 'star'] });
      goldRain();
      later(() => onRevealed(c), 120);
      await pf;
      await wait(1500);
      // vuelve a su sitio
      A(dim, [{ opacity: 1 }, { opacity: 0 }], { duration: 700 });
      A(raysBurst, [{ opacity: 0.9 }, { opacity: 0.18 }], { duration: 900 });
      await mv(c.el, liftOf(c, 1.1), 700, 'cubic-bezier(.3,.8,.2,1)');
      c.el.classList.remove('focus');
      c.el.style.zIndex = String(10 + flippedCount);
      focusLock = false;
    }
    let raysBurst = null;
    function burstRays() {
      if (raysBurst) raysBurst.remove();
      raysBurst = h('div.pk-rayburst', h('i', { style: { backgroundImage: TEX.burstA() } }), h('i.b', { style: { backgroundImage: TEX.burstB() } }));
      under.append(raysBurst);
      A(raysBurst, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0.9 }], { duration: 1400, easing: 'ease-out' });
      A(raysBurst.firstChild, [{ transform: 'scale(.3) rotate(0deg)' }, { transform: 'scale(1) rotate(40deg)' }], { duration: 1400, easing: 'cubic-bezier(.1,.8,.3,1)' });
    }
    function goldRain() {
      const t0 = performance.now();
      let acc = 0;
      const off = fx.ticker((dt) => {
        if (skipped || performance.now() - t0 > 2600) { off(); return; }
        acc += dt * 70;
        while (acc >= 1) { acc--; fx.spark(rnd(0, G.W), -20, rnd(-40, 40), rnd(120, 300), { life: rnd(1.4, 2.6), size: rnd(5, 12), color: GOLD[(Math.random() * 4) | 0], g: 260, drag: 0.995, kind: Math.random() < 0.5 ? 'star' : 'glow', shrink: 0.3, vr: rnd(-4, 4) }); }
      });
    }

    /* ── Tras voltear: etiquetas, inclinación, foil, polvo, glifos ── */
    function showCaption(c) {
      const it = c.it;
      caption.replaceChildren(
        h('div.cap-name', it.name),
        h('div.cap-sub', h('span.chip.r-' + it.rarity, it.label),
          it.kind === 'arcana' && it.isNew && h('span.badge', 'Nueva'),
          it.kind === 'arcana' && !it.isNew && it.dupe && h('span.chip.ok', it.dust ? `Repetida: +${fmt(it.dust)} polvo` : 'Repetida: +1 copia extra'),
          it.foil && h('span.chip', 'Foil')));
      caption.classList.remove('pop'); void caption.offsetWidth; caption.classList.add('pop');
    }
    function onRevealed(c, instant = false) {
      c.el.classList.add('revealed');
      c.el.removeAttribute('data-notip');            // ya revelada: el tooltip de arcanos puede explicarla (antes delataría la carta)
      c.front.removeAttribute('aria-hidden');
      showCaption(c);
      attachTilt(c);
      const it = c.it, [x, y] = centerOf(c.el);
      if (it.foil) {
        if (!instant) {
          fx.burst(x, y, { n: 24, colors: RAINBOW, speed: [60, 300], life: [0.7, 1.5], size: [4, 9], g: 60, kind: ['glow', 'star'] });
          if (c.foilI) A(c.foilI, [{ transform: 'translate(-30%, -30%)' }, { transform: 'translate(30%, 30%)' }], { duration: 1300, easing: 'ease-in-out', fill: 'none' });
        }
        startFoilIdle(c);
      }
      if (it.kind === 'arcana' && it.isNew && !instant) {
        const ty = y - G.ch * 0.38, tx = x - G.cw * 0.38;
        fx.burst(tx, ty, { n: 12, colors: GOLD, speed: [40, 150], life: [0.5, 1], size: [3, 8], g: 40, kind: 'star' });
      }
      const d = dustOf(it);
      if (d > 0) flyDust(c, d, instant);
      if (it.kind === 'item' && !instant) {
        if (it.id === 'glifo_menor' || it.id === 'glifo_mayor') {
          const major = it.id === 'glifo_mayor';
          fx.orbit(x, y, { n: major ? 9 : 6, r: G.cw * 0.52, colors: major ? [RC.epico, '#e2c4ff', '#fff'] : [RC.raro, '#bfe0ff', '#fff'], life: 2.2, speed: major ? 3.4 : 2.6 });
          const ico = c.el.querySelector('.oc-item-ico');
          if (ico) ico.animate([{ transform: 'scale(.6) rotate(-25deg)', opacity: 0 }, { transform: 'scale(1.25) rotate(8deg)', opacity: 1, offset: 0.55 }, { transform: 'scale(1) rotate(0)', opacity: 1 }], { duration: 800, easing: 'cubic-bezier(.3,1.4,.5,1)', fill: 'both' });
        }
      }
    }
    function startFoilIdle(c) {
      if (!c.foilI || c.foilIdle) return;
      c.foilIdle = c.foilI.animate([{ transform: 'translate(-12%, -8%)' }, { transform: 'translate(12%, 8%)' }], { duration: 3600, easing: 'ease-in-out', iterations: Infinity, direction: 'alternate' });
    }
    function attachTilt(c) {
      if (c.tiltOn) return;
      c.tiltOn = true;
      const el = c.el;
      let raf = 0, nx = 0, ny = 0;
      const apply = () => {
        raf = 0;
        c.tl.style.transform = `rotateX(${(-ny * 16).toFixed(1)}deg) rotateY(${(nx * 16).toFixed(1)}deg)`;   // directo (sin variables CSS: no se reevalúa el estilo del subárbol)
        c.glare.style.transform = `translate(${(nx * 26).toFixed(1)}%, ${(ny * 26).toFixed(1)}%)`;
        c.glare.style.opacity = (Math.min(1, Math.hypot(nx, ny)) * 0.95).toFixed(2);
        if (c.foilI) c.foilI.style.transform = `translate(${(-nx * 22).toFixed(1)}%, ${(-ny * 22).toFixed(1)}%)`;
      };
      el.addEventListener('pointermove', (e) => {
        if (!c.flipped) return;
        const r = el.getBoundingClientRect();
        nx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1.1, 1.1);
        ny = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1.1, 1.1);
        if (c.foilIdle) { c.foilIdle.cancel(); c.foilIdle = null; }
        c.tl.classList.add('is-tilting');
        if (!raf) raf = requestAnimationFrame(apply);
      });
      const leave = () => { nx = ny = 0; c.tl.classList.remove('is-tilting'); cancelAnimationFrame(raf); apply(); c.glare.style.opacity = '0'; if (c.foilI) startFoilIdle(c); };
      el.addEventListener('pointerleave', leave);
    }

    /* ── Polvo: marcador y vuelo ── */
    function showDust() { dustPill.classList.add('on'); }
    function bumpDust(d) {
      dustShown += d;
      dustNum.textContent = '+' + fmt(dustShown);
      if (!skipped) dustPill.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
    }
    function flyDust(c, amount, instant) {
      dustTotal += amount;
      showDust();
      if (instant || skipped) { bumpDust(amount); return; }
      const [x, y] = centerOf(c.el), [tx, ty] = centerOf(dustPill);
      const N = clamp(Math.round(7 + amount / 12), 8, 26);
      let got = 0;
      fx.fly(x, y, tx, ty, { n: N, colors: DUSTC, ms: 950, spread: 140, onArrive: () => { got++; bumpDust(Math.round(amount * got / N) - Math.round(amount * (got - 1) / N)); } });
    }

    /* ── Revelar todo (de menos a más rara: el suspense crece) ── */
    async function revealAll() {
      if (revealing || !ready) return;
      revealing = true; btnAll.disabled = true; setHint('');
      const order = cards.filter((c) => !c.flipped).sort((a, b) => a.lvl - b.lvl || a.i - b.i);
      for (const c of order) {
        if (closed) return;
        while (focusLock && !skipped) await wait(120);
        if (c.flipped) continue;
        const p = flip(c);
        if (c.lvl >= 2) await p;
        await wait([360, 640, 420, 500][c.lvl]);
      }
    }
    function skipAll() {
      for (const c of cards) if (!c.flipped) flip(c, { fast: true });
    }
    function skip() {
      if (skipped || closed) return;
      skipped = true;
      for (const w of [...pendingWaits]) { clearTimeout(w.t); pendingWaits.delete(w); w.res(); }
      for (const a of [...active]) { try { a.finish(); } catch { /* ya terminada */ } }
      setRate(1); fx.timeScale(1);
      if (phase === 'charge' || phase === 'ritual') { rip(); }
      else if (ready) skipAll();
    }

    /* ── Final: baraja exótica (si salió) y resumen ── */
    async function checkDone() {
      if (finishing || closed || !ready || flippedCount < n || running > 0) return;
      finishing = true;
      await wait(lastMythic ? 500 : 1250);
      if (closed) return;
      if (deckItems.length) await playDecks();
      if (closed) return;
      await toSummary();
    }
    async function playDecks() {
      setHint('Algo más se agita en el sobre…');
      caption.replaceChildren();
      await wait(800);
      boxScene = true;
      sting('exotica');
      for (const it of deckItems.splice(0)) {
        const isNew = !(it.isNew === false || it.dupe);
        await playBoxOpening({ deckId: it.id, exotic: true, fromPack: true, isNew, dust: it.dust });
        decksDone.push({ name: it.name, isNew, dust: isNew ? 0 : (it.dust ?? 500) });
      }
      boxScene = false;
      setHint('');
    }
    function placeLabels(L) {
      slabels.replaceChildren();
      cards.forEach((c, i) => {
        const p = L.pos[i], it = c.it;
        const fs = clamp(L.w * 0.078, 10, 15);
        const lab = h('div.pk-slabel', { style: { width: L.w + 'px', fontSize: fs + 'px', transform: `translate(${p.x - L.w / 2}px, ${p.y + L.hh / 2 + 5}px)` } },
          h('b', it.name), h('i', { class: 'r-' + it.rarity }, it.kind === 'arcana' ? it.label : it.label));
        slabels.append(lab);
        if (!skipped) lab.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 350 + i * 70, fill: 'backwards' });
      });
    }
    async function toSummary() {
      setPhase('summary'); view = 'summary';
      focusLock = false;
      caption.replaceChildren(); setHint('');
      btnAll.hidden = true; btnSkip.hidden = true;
      overlay.classList.add('summary');
      const L = sumLayout();
      // contenido del resumen
      const counts = {};
      for (const c of cards) counts[c.it.rarity] = (counts[c.it.rarity] || 0) + 1;
      const newN = cards.filter((c) => c.it.kind === 'arcana' && c.it.isNew).length, foilN = cards.filter((c) => c.it.foil).length;
      sumChips.replaceChildren(
        ...['mitico', 'epico', 'raro', 'comun'].filter((r) => counts[r]).map((r) => h('span.chip.r-' + r, `${rarityLabel(r)} ×${counts[r]}`)),
        newN > 0 && h('span.chip.crimson', `${newN} ${newN === 1 ? 'nueva' : 'nuevas'}`),
        foilN > 0 && h('span.chip', `Foil ×${foilN}`),
        dustTotal + decksDone.reduce((s, d) => s + d.dust, 0) > 0 && h('span.chip.ok', `+${fmt(dustTotal + decksDone.reduce((s, d) => s + d.dust, 0))} polvo`),
        ...decksDone.map((d) => h('span.chip.r-mitico', `Baraja exótica: ${d.name}${d.isNew ? '' : ' (repetida)'}`)));
      for (const d of decksDone) if (d.dust > 0) { showDust(); bumpDust(d.dust); }
      const poor = (store.user?.balance ?? 0) < (pack.price ?? 0);
      btnAgain.classList.toggle('is-poor', poor);
      btnAgain.title = poor ? 'No tienes Óbolos suficientes' : '';
      await Promise.all(cards.map((c, i) => wait(i * 55).then(() => {
        c.el.classList.add('anim');
        return mv(c.el, tr(L.pos[i].x, L.pos[i].y, 0, L.s), 700, 'cubic-bezier(.2,.9,.3,1)').then(() => c.el.classList.remove('anim'));
      })));
      if (closed) return;
      placeLabels(L);
      A(summary, [{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 650, easing: 'cubic-bezier(.2,.9,.3,1)' });
      A(btnClose, [{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
      summary.classList.add('on'); btnClose.classList.add('on');
      pulseBg('#ffd98a', 0.25);
      btnAgain.focus?.({ preventScroll: true });
    }

    /* ── Cierre ── */
    function close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('blur', onBlur);
      for (const t of timers) clearTimeout(t);
      for (const w of pendingWaits) { clearTimeout(w.t); w.res(); }
      pendingWaits.clear();
      for (const a of [...active]) { try { a.cancel(); } catch { /* ya */ } }
      try { fx.destroy(); } catch { /* ya */ }
      if (bgPrev) {
        document.body.classList.remove('pk-bg');
        try { if (bgRelease) bgRelease(); else bgCall('restore'); } catch { /* ignore */ }
        bgCall('setFocus', null);
        if (bgSaved) bgCall('configure', bgSaved);                // restaura la calidad del fondo
      }
      drown(false);                                         // la música vuelve tras el ritual
      overlay.classList.remove('in'); overlay.classList.add('out');
      document.body.classList.remove('modal-open');
      setTimeout(() => { overlay.remove(); resolve({ ...result }); }, 380);
    }
    function onKey(e) {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (boxScene) return;
      if (phase === 'summary') close();
      else if (!skipped) skip();
    }
    document.addEventListener('keydown', onKey);
    overlay._close = () => close();

    let rsT = 0;
    function onResize() {
      clearTimeout(rsT);
      rsT = setTimeout(() => {
        if (closed) return;
        G = geo(); fx.resize();
        cards.forEach((c, i) => { c.x = G.pos[i].x; c.y = G.pos[i].y; c.a = G.pos[i].a; c.el.style.setProperty('--cw', G.cw + 'px'); });
        if (!ready || running > 0 || focusLock) return;
        if (view === 'summary') { const L = sumLayout(); cards.forEach((c, i) => { c.el.style.transform = tr(L.pos[i].x, L.pos[i].y, 0, L.s); }); placeLabels(L); }
        else cards.forEach((c) => { if (c.landed) c.el.style.transform = c.flipped ? liftOf(c) : homeOf(c); });
      }, 140);
    }
    window.addEventListener('resize', onResize);

    /* ── Guion ── */
    (async () => {
      await nextFrame();
      await Promise.race([packDecoded, wait(900)]);            // el sobre ya está rasterizado cuando empieza a volar (sin parpadeo)
      if (closed) return;
      // las cartas (SVG pesados) se construyen mientras el sobre entra (animación en el compositor)
      later(() => { buildCards(); resolveCards(); }, 60);
      A(veil, [{ opacity: 0 }, { opacity: 1 }], { duration: 1500, easing: 'ease-out' });
      mandala.classList.add('on'); overlay.classList.add('dark');
      rays.classList.add('on');
      A(rays, [{ opacity: 0 }, { opacity: 0.18 }], { duration: 1500 });
      await wait(250);
      // el sobre llega flotando al centro
      await A(packPos, [
        { transform: 'translate(-6vw, 38vh) scale(.5) rotate(-12deg)', opacity: 0 },
        { transform: 'translate(2vw, -3vh) scale(1.05) rotate(2.5deg)', opacity: 1, offset: 0.72 },
        { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1 },
      ], { duration: 1500, easing: 'cubic-bezier(.22,.8,.25,1)' });
      for (const a of packPos.getAnimations()) a.cancel();
      packPos.style.opacity = '1';
      if (closed) return;
      floatEl.animate([{ transform: 'translateY(0) rotate(0deg)' }, { transform: 'translateY(-9px) rotate(.6deg)' }, { transform: 'translateY(0) rotate(0deg)' }], { duration: 3400, iterations: Infinity, easing: 'ease-in-out' });
      A(glow, [{ opacity: 0 }, { opacity: 0.1 }], { duration: 600 });
      if (skipped) { await cardsReady; rip(); return; }
      startCharge();
    })();
  });
}

export function forceCloseOpening() {
  forceCloseBoxOpening();
  document.querySelectorAll('.opening').forEach((o) => o._close?.());
}
