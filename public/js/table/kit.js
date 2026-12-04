// Toorband Casino · mesa · utilidades de DOM, arte (con respaldo), cartas, fichas, velas.
// Todo el texto de usuario entra por textContent; `html` solo recibe SVG generado por código.

export const SVGNS = 'http://www.w3.org/2000/svg';

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const k of kids.flat(3)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('es-ES');
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const centerOf = (x) => {
  if (x && typeof x.x === 'number') return x;
  const r = x.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
};

export const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Anima un número dentro de un elemento. */
export function countTo(el, from, to, ms = 900, format = fmt) {
  const t0 = performance.now();
  cancelAnimationFrame(el._cnt);
  const step = (t) => {
    const k = clamp((t - t0) / ms, 0, 1);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = format(from + (to - from) * e);
    if (k < 1) el._cnt = requestAnimationFrame(step);
  };
  el._cnt = requestAnimationFrame(step);
}

/* ------------------------------------------------------------------ arte */

const SUITS = { S: '♠', H: '♥', D: '♦', C: '♣' };
const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];

function fbBack() {
  return `<svg viewBox="0 0 100 140" xmlns="${SVGNS}"><rect x="2" y="2" width="96" height="136" rx="7" fill="#2a0912" stroke="#c9a24b" stroke-width="2"/><rect x="8" y="8" width="84" height="124" rx="4" fill="none" stroke="#c9a24b" stroke-width=".8" opacity=".7"/><g fill="none" stroke="#c9a24b" stroke-width=".9" opacity=".8"><circle cx="50" cy="70" r="22"/><path d="M28 70 Q50 48 72 70 Q50 92 28 70Z"/><circle cx="50" cy="70" r="6" fill="#c9a24b"/></g></svg>`;
}
function fbCard(card) {
  if (!card) return fbBack();
  const red = card.s === 'H' || card.s === 'D';
  const c = red ? '#9b1b2e' : '#14090c';
  return `<svg viewBox="0 0 100 140" xmlns="${SVGNS}"><rect x="1.5" y="1.5" width="97" height="137" rx="7" fill="#eadfc4" stroke="#8a6b2a" stroke-width="2"/><g fill="${c}" font-family="Georgia,serif" text-anchor="middle"><text x="16" y="28" font-size="22" font-weight="700">${card.r}</text><text x="16" y="46" font-size="18">${SUITS[card.s] || ''}</text><text x="50" y="86" font-size="46">${SUITS[card.s] || ''}</text></g></svg>`;
}
function fbArcana(id, def) {
  const n = def?.num ?? 0;
  const name = def?.name || id;
  return `<svg viewBox="0 0 100 160" xmlns="${SVGNS}"><rect x="2" y="2" width="96" height="156" rx="6" fill="#140a0e" stroke="#c9a24b" stroke-width="2"/><rect x="8" y="8" width="84" height="144" rx="3" fill="none" stroke="#c9a24b" stroke-width=".7" opacity=".6"/><circle cx="50" cy="72" r="26" fill="none" stroke="#c9a24b" stroke-width="1"/><path d="M24 72 Q50 44 76 72 Q50 100 24 72Z" fill="none" stroke="#c9a24b" stroke-width="1.2"/><circle cx="50" cy="72" r="7" fill="#8c1d2f" stroke="#c9a24b"/><g fill="#c9a24b" font-family="Georgia,serif" text-anchor="middle"><text x="50" y="26" font-size="11">${ROMAN[n] ?? ''}</text><text x="50" y="140" font-size="9.5">${String(name).replace(/[<&]/g, '')}</text></g></svg>`;
}

let artPromise = null;
/** Carga arte y datos de arcanos; si algo falta usa respaldos propios. */
export function loadArt() {
  if (!artPromise) {
    artPromise = (async () => {
      const imp = async (p) => { try { return await import(p); } catch { return {}; } };
      const [a, b, c, d, data] = await Promise.all([
        imp('../../shared/art/cards.js'), imp('../../shared/art/arcana.js'),
        imp('../../shared/art/logo.js'), imp('../../shared/art/packs.js'), imp('../../shared/arcana.js'),
      ]);
      const mods = [a, b, c, d];
      const pick = (n) => mods.map((m) => m && m[n]).find((f) => typeof f === 'function');
      const ARCANA = data.ARCANA || [];
      const BY_ID = data.BY_ID || Object.fromEntries(ARCANA.map((x) => [x.id, x]));
      const pcs = pick('playingCardSVG'), cbs = pick('cardBackSVG'), asv = pick('arcanaSVG'), aar = pick('arcanaArt');
      const cache = new Map();
      const memo = (k, fn) => { if (!cache.has(k)) cache.set(k, fn()); return cache.get(k); };
      const str = (x) => (x == null ? '' : typeof x === 'string' ? x : x.outerHTML || String(x));
      return {
        ARCANA, BY_ID,
        real: { cards: !!pcs, back: !!cbs, arcana: !!asv },
        card: (card) => memo('c' + (card ? card.r + card.s : '-'), () => { try { return pcs ? str(pcs(card)) : fbCard(card); } catch { return fbCard(card); } }),
        back: () => memo('back', () => { try { return cbs ? str(cbs()) : fbBack(); } catch { return fbBack(); } }),
        arcana: (id, o) => memo('a' + id + (o?.variant || ''), () => { try { return asv ? str(asv(id, { variant: 'noir', ...(o || {}) })) : fbArcana(id, BY_ID[id]); } catch { return fbArcana(id, BY_ID[id]); } }),
        arcanaArt: (id) => { try { return aar ? str(aar(id)) : ''; } catch { return ''; } },
        name: (id) => BY_ID[id]?.name || id,
        /** Texto del efecto ya rellenado con el nivel (shared/arcana.js: arcanaText). */
        text: (id, mode, ori, level = 1) => {
          const m = mode === 'blackjack' || mode === 'bj' ? 'bj' : 'holdem';
          try { if (typeof data.arcanaText === 'function') return data.arcanaText(id, m, ori, level) || ''; } catch { /* plantilla cruda */ }
          const raw = BY_ID[id]?.[ori]?.[m];
          return typeof raw === 'string' ? raw.replace(/\{L:([^}]*)\}/g, (_, v) => v.split('|')[Math.max(0, level - 1)] ?? '').replace(/\{n\?([^|}]*)\|([^}]*)\}/g, (_, a, b) => b).replace(/\{n\}/g, 'N') : '';
        },
        omen: (id, mode) => {
          const m = mode === 'blackjack' || mode === 'bj' ? 'bj' : 'holdem';
          try { if (typeof data.omenText === 'function') return data.omenText(id, m) || ''; } catch { /* sin texto */ }
          return BY_ID[id]?.omen?.text || '';
        },
      };
    })();
  }
  return artPromise;
}

/* ------------------------------------------------------------- avatares */

function hash(s) { let x = 2166136261; for (const c of String(s)) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return x >>> 0; }
const SIGILS = [
  // ojo
  '<path d="M18 50 Q50 22 82 50 Q50 78 18 50Z" fill="none"/><circle cx="50" cy="50" r="11"/><circle cx="50" cy="50" r="4" fill="currentColor"/><path d="M50 14v8M26 24l5 6M74 24l-5 6" />',
  // luna
  '<path d="M62 20a30 30 0 1 0 0 60a24 24 0 1 1 0-60z" fill="currentColor" fill-opacity=".25"/><circle cx="74" cy="30" r="2.5" fill="currentColor"/><circle cx="80" cy="46" r="1.6" fill="currentColor"/>',
  // calavera
  '<path d="M26 48a24 24 0 0 1 48 0v10l-7 4v10H33V62l-7-4z" fill="currentColor" fill-opacity=".18"/><circle cx="40" cy="50" r="6"/><circle cx="60" cy="50" r="6"/><path d="M50 56l-4 8h8zM42 72v7M50 72v7M58 72v7"/>',
  // estrella
  '<path d="M50 16l9 25 27 1-21 17 8 26-23-15-23 15 8-26-21-17 27-1z" fill="currentColor" fill-opacity=".2"/>',
  // vela
  '<rect x="42" y="46" width="16" height="36" fill="currentColor" fill-opacity=".2"/><path d="M50 18c9 10 9 18 0 24c-9-6-9-14 0-24z" fill="currentColor" fill-opacity=".5"/><path d="M50 42v4"/>',
  // sol
  '<circle cx="50" cy="50" r="14"/><path d="M50 12v14M50 74v14M12 50h14M74 50h14M23 23l10 10M67 67l10 10M77 23L67 33M33 67L23 77"/>',
  // llave
  '<circle cx="50" cy="32" r="13"/><path d="M50 45v40M50 62h12M50 74h9"/>',
  // cuervo/ala
  '<path d="M16 62C30 30 56 22 84 30c-10 6-14 12-16 20c-8-6-18-6-26 2c-6 6-14 10-26 10z" fill="currentColor" fill-opacity=".22"/><circle cx="68" cy="36" r="1.8" fill="currentColor"/>',
];
const BGS = [['#3a0b17', '#0b0709'], ['#1c1730', '#07050c'], ['#2b1a0c', '#0c0705'], ['#0f2a2a', '#050c0c'], ['#3b1020', '#12050a'], ['#26222e', '#08070b']];
export function sigilSVG(name) {
  const k = hash(name || '?');
  const [a, b] = BGS[k % BGS.length];
  const s = SIGILS[(k >>> 3) % SIGILS.length];
  const gid = 'sg' + (k % 9973);
  return `<svg viewBox="0 0 100 100" xmlns="${SVGNS}"><defs><radialGradient id="${gid}" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><rect width="100" height="100" fill="url(#${gid})"/><g fill="none" stroke="#d6b567" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" color="#d6b567">${s}</g></svg>`;
}
export function avatarNode(p) {
  const box = h('div', { class: 'av-img' });
  if (p?.avatarUrl) {
    const img = h('img', { alt: '', draggable: 'false', src: p.avatarUrl });
    img.addEventListener('error', () => { box.innerHTML = sigilSVG(p.name); });
    box.append(img);
  } else box.innerHTML = sigilSVG(p?.name);
  return box;
}

/* ---------------------------------------------------------------- velas */

export function candleRow(max = 6) {
  const row = h('span', { class: 'candles', role: 'img' });
  for (let i = 0; i < max; i++) {
    const c = h('i', { class: 'candle off', style: { '--d': (Math.random() * -3).toFixed(2) + 's' } },
      h('b', { class: 'flame' }), h('s', { class: 'wax' }));
    row.append(c);
  }
  return row;
}
export function setCandles(row, n, max = 6) {
  n = clamp(Math.round(Number(n) || 0), 0, max);
  const prev = row._n ?? -1;
  [...row.children].forEach((c, i) => {
    const on = i < n;
    const was = c.classList.contains('lit');
    c.classList.toggle('lit', on);
    c.classList.toggle('off', !on);
    if (prev >= 0 && on && !was) { c.classList.remove('ignite'); void c.offsetWidth; c.classList.add('ignite'); }
    if (prev >= 0 && !on && was) { c.classList.remove('snuff'); void c.offsetWidth; c.classList.add('snuff'); }
  });
  row._n = n;
  row.setAttribute('aria-label', `Éter ${n} de ${max}`);
  row.title = `Éter ${n}/${max}`;
}

/* --------------------------------------------------------------- fichas */

export function chipTier(amount) { return amount >= 1000 ? 3 : amount >= 250 ? 2 : amount >= 50 ? 1 : 0; }
export function chipEl(tier = 0) {
  return h('i', { class: 'chip t' + tier });
}
/** Pila de fichas + cifra. */
export function chipStack(amount) {
  const wrap = h('div', { class: 'cstack' });
  wrap._amt = null;
  setStack(wrap, amount);
  return wrap;
}
export function setStack(wrap, amount) {
  amount = Math.max(0, Math.round(amount || 0));
  if (wrap._amt === amount) return;
  wrap._amt = amount;
  wrap.classList.toggle('empty', amount <= 0);
  wrap.textContent = '';
  const n = amount <= 0 ? 0 : clamp(Math.ceil(Math.log2(amount / 5 + 1)) + 1, 1, 9);
  const col = h('span', { class: 'cs-col' });
  col.style.setProperty('--n', n);
  for (let i = 0; i < n; i++) {
    const c = chipEl(chipTier(amount * (0.35 + (i / Math.max(1, n)) * 0.9)));
    c.style.setProperty('--i', i);
    col.append(c);
  }
  wrap.append(col, h('span', { class: 'cs-n' }, fmt(amount)));
}

/** Fichas voladoras entre dos puntos (elemento o {x,y}). */
export function flyChips(layer, from, to, count = 5, opts = {}) {
  if (!layer || !from || !to) return;
  import('../audio/sfx.js').then((m) => m.sfx?.play?.('chips', { n: Math.min(6, count), delay: ((opts.delay || 0) + 560) / 1000 })).catch(() => {});
  const lr = layer.getBoundingClientRect();
  const a = centerOf(from), b = centerOf(to);
  const tier = opts.tier ?? 1;
  for (let i = 0; i < count; i++) {
    const c = chipEl(tier);
    c.classList.add('fly');
    const sx = a.x - lr.left + (Math.random() - 0.5) * 16, sy = a.y - lr.top + (Math.random() - 0.5) * 10;
    c.style.left = sx + 'px';
    c.style.top = sy + 'px';
    layer.append(c);
    const dx = b.x - a.x + (Math.random() - 0.5) * 18, dy = b.y - a.y + (Math.random() - 0.5) * 12;
    const lift = -26 - Math.random() * 34;
    const an = c.animate([
      { transform: 'translate(-50%,-50%) scale(.7) rotateX(55deg)', opacity: 0 },
      { transform: 'translate(-50%,-50%) scale(1) rotateX(55deg)', opacity: 1, offset: 0.12 },
      { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5 + lift}px)) scale(1.1) rotateX(55deg) rotateZ(180deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.9) rotateX(55deg) rotateZ(360deg)`, opacity: 0.95 },
    ], { duration: 620 + i * 60, delay: (opts.delay || 0) + i * 70, easing: 'cubic-bezier(.35,.1,.25,1)', fill: 'both' });
    an.onfinish = () => c.remove();
    an.oncancel = () => c.remove();
  }
}

/* --------------------------------------------------------------- cartas */

/** Elemento carta con dos caras. face=null → boca abajo. Lleva sombra propia (.pc-sh, para animarla al aterrizar) y un destello (.pc-sheen). */
export function cardEl(card, art) {
  const el = h('div', { class: 'pc' });
  const inner = h('div', { class: 'pc-in' });
  const face = h('div', { class: 'pc-face' });
  const back = h('div', { class: 'pc-back', html: (art.pback || art.back)() });
  inner.append(face, back);
  const sh = h('div', { class: 'pc-sh' });
  const sheen = h('div', { class: 'pc-sheen' }, h('i'));
  el.append(sh, inner, sheen);
  el._inner = inner;
  el._face = face;
  el._sh = sh;
  el._sheen = sheen.firstChild;
  setCard(el, card, art);
  return el;
}
export const cardKey = (c) => (c ? c.r + c.s : '·');
export function setCard(el, card, art) {
  el._key = cardKey(card);
  if (card) { el._face.innerHTML = (art.pcard || art.card)(card); el.classList.remove('down'); el.dataset.suit = card.s; }
  else { el._face.innerHTML = ''; el.classList.add('down'); delete el.dataset.suit; }
}

/**
 * Zona de cartas sincronizada con una lista. Detecta cartas nuevas (reparto) y reveladas (volteo)
 * y las registra en la cola de reparto de la mesa. Solo se pintan las cartas nuevas: las ya colocadas no se recrean.
 * Cartas que desaparecen a mitad de mano (quemadas, destruidas) o sustituidas se desintegran en cenizas.
 * opts: slots (huecos fijos), order (orden de reparto), board (comunitarias: vuelo con parada en abanico), badge (Badge de total).
 */
export class CardZone {
  constructor(host, art, table, { slots = 0, order = 0, board = false, badge = null } = {}) {
    this.host = host; this.art = art; this.table = table; this.order = order; this.board = board; this.badge = badge;
    this.els = []; this.slots = [];
    if (slots) for (let i = 0; i < slots; i++) { const s = h('div', { class: 'slot' }); this.slots.push(s); host.append(s); }
  }
  sync(cards, { animate = true, ash = true } = {}) {
    cards = cards || [];
    const host = this.slots.length ? null : this.host;
    const midHand = animate && ash && !this.table._newHand;
    // menos cartas que antes: nueva mano / retirada → fuera sin más; a mitad de mano → ceniza
    if (cards.length < this.els.length) {
      for (const e of this.els.splice(cards.length)) { if (midHand && e._key !== '·') this.table.ashCard?.(e); e.remove(); }
    }
    const fresh = [];
    cards.forEach((c, i) => {
      const k = cardKey(c);
      const ex = this.els[i];
      if (ex) {
        if (ex._key === k) return;
        if (ex._key === '·' && c) { // revelar
          setCard(ex, c, this.art);
          if (animate) { this.badge?.holdUntil(performance.now() + 460); this.table.flip(ex); }
        } else { // sustituida por otra
          if (midHand && c && ex._key !== '·') { this.table.ashCard?.(ex); setCard(ex, c, this.art); fresh.push([ex, i, c]); ex.classList.add('pending'); }
          else setCard(ex, c, this.art);
        }
        return;
      }
      const el = cardEl(c, this.art);
      this.els[i] = el;
      (host || this.slots[i] || this.host).append(el);
      if (animate) { el.classList.add('pending'); fresh.push([el, i, c]); }
    });
    const n = fresh.length;
    fresh.forEach(([el, i, c], j) => this.table.queueDeal(el, i, this.order, !!c, { board: this.board, n, j, zone: this }));
  }
  clear() { for (const e of this.els.splice(0)) e.remove(); }
}

/* ------------------------------------------------------ vuelo de cartas */
// Todo con transform/opacity (Web Animations, sin tocar top/left ni filtros). Se muestrea una trayectoria curva
// en N fotogramas clave con el easing aplicado a mano, y la sombra, el giro, el volteo y la estela comparten reloj.

const E_OUT = (t) => 1 - Math.pow(1 - t, 3);
const E_IN = (t) => t * t;
const lerp = (a, b, t) => a + (b - a) * t;
const cl01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const bez = (a, c, b, t) => { const u = 1 - t; return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y }; };
const tf = (x, y, r, s) => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${r.toFixed(1)}deg) scale(${s.toFixed(3)})`;

/**
 * Estado de la carta en el instante s∈[0,1] (relativo al hueco final; unidades px).
 * A = salida (mazo), H = parada en el aire (solo comunitarias), D = destino (0,0).
 */
function cardState(s, g) {
  const { A, C, H, s0, a0, hrot, hsc, board, faceUp, w, hgt } = g;
  const o = { x: 0, y: 0, r: 0, sc: 1, rx: 0, ry: faceUp ? 180 : 0, h: 0 };
  const bounce = (v) => { o.y += -hgt * 0.07 * Math.sin(Math.PI * v); o.sc = 1 + 0.05 * Math.sin(Math.PI * v); o.h = 0.12 * Math.sin(Math.PI * v); o.ry = 0; };
  if (!board) {
    const Lf = 0.78;
    if (s <= Lf) {
      const u = s / Lf, p = 1 - Math.pow(1 - u, 2.4);
      const q = bez(A, C, { x: 0, y: 0 }, p);
      o.x = q.x; o.y = q.y;
      o.r = a0 * Math.pow(1 - p, 1.3);
      o.sc = lerp(s0, 1, p) + 0.2 * Math.sin(Math.PI * p);
      o.h = 0.2 * (1 - p) + 0.8 * Math.pow(Math.sin(Math.PI * p), 0.8);
      o.rx = 52 * Math.pow(1 - p, 1.4);
      if (faceUp) o.ry = 180 * (1 - E_OUT(cl01((u - 0.5) / 0.5))), o.rx += 10 * Math.sin(Math.PI * cl01((u - 0.5) / 0.5));
      else o.ry = 0;
    } else { o.ry = 0; bounce((s - Lf) / (1 - Lf)); }
    return o;
  }
  // comunitarias: vuelo → parada en abanico → volteo → caída con rebote
  const put = (q, r, sc) => { o.x = q.x; o.y = q.y; o.r = r; o.sc = sc; };
  if (s < 0.3) {
    const u = s / 0.3, p = 1 - Math.pow(1 - u, 2.2);
    put(bez(A, C, H, p), a0 * Math.pow(1 - p, 1.3) + hrot * p, lerp(s0, hsc, p) + 0.14 * Math.sin(Math.PI * p));
    o.h = 0.3 * (1 - p) + 0.7 * Math.sin(Math.PI * p); o.rx = 50 * Math.pow(1 - p, 1.4); o.ry = 180;
  } else if (s < 0.42) {
    const v = (s - 0.3) / 0.12;
    put({ x: H.x, y: H.y - 3 * Math.sin(Math.PI * v) }, hrot, hsc); o.h = 0.7; o.ry = 180;
  } else if (s < 0.66) {
    const v = (s - 0.42) / 0.24;
    put({ x: H.x, y: H.y - 12 * Math.sin(Math.PI * v) }, hrot * (1 - 0.2 * v), hsc + 0.12 * Math.sin(Math.PI * v));
    o.ry = 180 * (1 - E_OUT(v)); o.h = 0.7 + 0.2 * Math.sin(Math.PI * v); o.rx = 8 * Math.sin(Math.PI * v);
  } else if (s < 0.82) {
    const v = (s - 0.66) / 0.16;
    put({ x: H.x, y: H.y - 2 * Math.sin(Math.PI * v) }, hrot * 0.8, hsc); o.h = 0.7; o.ry = 0;
  } else if (s < 0.95) {
    const q = E_IN((s - 0.82) / 0.13);
    put({ x: lerp(H.x, 0, q), y: lerp(H.y, 0, q) }, lerp(hrot * 0.8, 0, q), lerp(hsc, 1, q)); o.h = 0.7 * (1 - q); o.ry = 0;
  } else bounce((s - 0.95) / 0.05);
  return o;
}

/**
 * Lanza una carta desde el mazo hasta su sitio.
 * from: {x,y,w} centro y ancho del mazo; opts: { delay, faceUp, board, n, j, anchor:{x,y}, layer, trails }
 * Devuelve { dur, land } (ms desde ahora hasta que aterriza).
 */
export function dealFlight(el, from, opts = {}) {
  const r = opts.rect || el.getBoundingClientRect();
  const dest = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  const delay = opts.delay || 0, faceUp = !!opts.faceUp, board = !!opts.board;
  if (reduced()) {
    const a = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay, fill: 'both' });
    a.onfinish = () => a.cancel();
    el.classList.remove('pending');
    return { dur: 160, land: delay + 160 };
  }
  const side = ((opts.j || 0) + (opts.idx || 0)) % 2 ? 1 : -1;
  const A = { x: from.x - dest.x, y: from.y - dest.y };
  const dist = Math.hypot(A.x, A.y);
  const mid = { x: A.x / 2, y: A.y / 2 };
  const g = { A, s0: clamp((from.w || r.width) / r.width, 0.5, 1), w: r.width, hgt: r.height, faceUp, board, a0: side * (170 + (opts.j || 0) * 40) };
  let dur = 780;
  if (!board) {
    g.C = { x: mid.x - A.y * 0.16 * side, y: mid.y - (dist * 0.3 + r.height * 0.7) };
  } else {
    const n = opts.n || 1, j = opts.j || 0, k = j - (n - 1) / 2;
    const anchor = opts.anchor || dest;
    const hx = anchor.x + (n > 1 ? k * r.width * 0.62 : 0) - dest.x;
    const hy = anchor.y - r.height * (n > 1 ? 0.95 - Math.abs(k) * 0.12 : 1.05) - dest.y;
    g.H = { x: hx, y: hy };
    g.hrot = n > 1 ? k * 15 : 0;
    g.hsc = 1.26;
    g.C = { x: lerp(A.x, hx, 0.5) - (A.y - hy) * 0.12 * side, y: Math.min(A.y, hy) - (dist * 0.18 + r.height * 0.5) };
    dur = n > 1 ? 1750 : 1350;
  }
  const N = board ? 36 : 22;
  const kf = [], kfIn = [], kfSh = [];
  const trail = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N, o = cardState(s, g);
    kf.push({ offset: s, transform: tf(o.x, o.y, o.r, o.sc), opacity: s < 0.04 ? s / 0.04 : 1 });
    kfIn.push({ offset: s, transform: `rotateX(${o.rx.toFixed(1)}deg) rotateY(${o.ry.toFixed(1)}deg)` });
    // la sombra queda en el «suelo»: se separa de la carta según su altura y se acerca al aterrizar
    const ox = o.h * r.width * 0.55, oy = o.h * r.width * 0.95;
    kfSh.push({ offset: s, transform: `rotate(${(-o.r).toFixed(1)}deg) translate(${ox.toFixed(1)}px,${oy.toFixed(1)}px) rotate(${o.r.toFixed(1)}deg) scale(${(1 + 0.08 * o.h).toFixed(3)})`, opacity: (0.95 - 0.55 * o.h).toFixed(2) });
    trail.push(o);
  }
  const base = { duration: dur, delay, easing: 'linear', fill: 'both' };
  el.classList.add('flying');
  el.classList.remove('pending');
  const a = el.animate(kf, base);
  const done = () => { a.cancel(); el.classList.remove('flying'); };
  a.onfinish = done; a.oncancel = () => el.classList.remove('flying');
  const ai = el._inner.animate(kfIn, base);
  ai.onfinish = () => ai.cancel();
  const as = el._sh.animate(kfSh, base);
  as.onfinish = () => as.cancel();
  // destello al aterrizar (solo boca arriba): una sola animación (opacity + transform) sobre la tira de brillo
  if (faceUp && el._sheen) {
    const t0 = board ? 0.66 : 0.8;
    const sb = el._sheen.animate([
      { transform: 'translateX(-130%) skewX(-18deg)', opacity: 0 },
      { transform: 'translateX(-30%) skewX(-18deg)', opacity: 1, offset: 0.2 },
      { transform: 'translateX(230%) skewX(-18deg)', opacity: 1, offset: 0.8 },
      { transform: 'translateX(330%) skewX(-18deg)', opacity: 0 },
    ], { duration: 520, delay: delay + dur * t0, easing: 'ease-in-out', fill: 'both' });
    sb.onfinish = () => sb.cancel();
  }
  // estela: unas chispas doradas que siguen la misma trayectoria con retraso
  const layer = opts.layer;
  const nTrail = opts.trails ?? 2;
  if (layer && nTrail > 0) {
    const lr = opts.lr || layer.getBoundingClientRect();
    const endS = board ? 0.3 : 0.76;
    for (let t = 0; t < nTrail; t++) {
      const lag = (t + 1) * 0.035;
      const sz = Math.max(6, r.width * (0.34 - t * 0.07));
      const d = h('i', { class: 'deal-trail' });
      d.style.width = d.style.height = sz.toFixed(1) + 'px';
      d.style.left = (dest.x - lr.left - sz / 2).toFixed(1) + 'px';
      d.style.top = (dest.y - lr.top - sz / 2).toFixed(1) + 'px';
      layer.append(d);
      const kt = [];
      for (let i = 0; i <= N; i++) {
        const s = i / N, o = trail[Math.max(0, i - Math.round(lag * N))];
        const vis = s <= endS + lag ? Math.min(1, s / 0.06) * (0.62 - t * 0.16) : 0;
        kt.push({ offset: s, transform: `translate(${(o.x - 0).toFixed(1)}px,${o.y.toFixed(1)}px) scale(${(0.9 - t * 0.18).toFixed(2)})`, opacity: vis.toFixed(2) });
      }
      const ta = d.animate(kt, base);
      ta.onfinish = ta.oncancel = () => d.remove();
    }
  }
  return { dur, land: delay + dur * (board ? 0.82 : 0.78) };
}

/* -------------------------------------------------------- ceniza */
/** Desintegra una carta en cenizas: 3×2 fragmentos que se chamuscan y se llevan las corrientes, más chispas. */
export function ashBurst(layer, rect, faceHTML) {
  if (!layer || !rect || !rect.width) return;
  const lr = layer.getBoundingClientRect();
  const W = rect.width, H = rect.height;
  const wrap = h('div', { class: 'ash' });
  wrap.style.left = (rect.left - lr.left) + 'px'; wrap.style.top = (rect.top - lr.top) + 'px';
  wrap.style.width = W + 'px'; wrap.style.height = H + 'px';
  layer.append(wrap);
  if (reduced()) {
    const a = wrap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'both' });
    wrap.innerHTML = `<div class="ash-whole">${faceHTML || ''}</div>`;
    a.onfinish = () => wrap.remove();
    return;
  }
  const COLS = 3, ROWS = 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  let last = 0;
  for (let ry = 0; ry < ROWS; ry++) for (let cx = 0; cx < COLS; cx++) {
    const sh = h('div', { class: 'ash-sh' });
    sh.style.clipPath = `inset(${(ry / ROWS) * 100}% ${((COLS - 1 - cx) / COLS) * 100}% ${((ROWS - 1 - ry) / ROWS) * 100}% ${(cx / COLS) * 100}%)`;
    sh.innerHTML = `<div class="ash-art">${faceHTML || ''}</div><i class="ash-ember"></i>`;
    wrap.append(sh);
    const dly = (cx + ry) * 90 + rnd(0, 60);
    const ang = rnd(-0.5, 0.5);
    const dx = (cx - 1) * W * 0.28 + rnd(-10, 10), dy = -H * rnd(0.35, 0.8);
    const dur = rnd(780, 1000);
    const a = sh.animate([
      { transform: 'translate(0,0) rotate(0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.1}px,${dy * 0.05}px) rotate(${ang * 4}deg) scale(1)`, opacity: 1, offset: 0.28 },
      { transform: `translate(${dx}px,${dy}px) rotate(${ang * 40}deg) scale(.55)`, opacity: 0 },
    ], { duration: dur, delay: dly, easing: 'cubic-bezier(.4,.1,.6,1)', fill: 'both' });
    const e = sh.querySelector('.ash-ember').animate([{ opacity: 0 }, { opacity: 0.85, offset: 0.2 }, { opacity: 0.6, offset: 0.55 }, { opacity: 0 }], { duration: dur, delay: dly, fill: 'both' });
    void e;
    last = Math.max(last, dly + dur);
  }
  for (let i = 0; i < 14; i++) {
    const p = h('i', { class: 'ash-p' });
    const sz = rnd(2, 4.5);
    p.style.width = p.style.height = sz + 'px';
    p.style.left = rnd(0.05, 0.95) * W + 'px'; p.style.top = rnd(0.1, 0.9) * H + 'px';
    wrap.append(p);
    const dly = rnd(60, 520), dur = rnd(900, 1500);
    p.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 0 },
      { opacity: 1, offset: 0.15 },
      { transform: `translate(${rnd(-28, 34)}px,${-rnd(30, 90)}px) scale(.3)`, opacity: 0 },
    ], { duration: dur, delay: dly, easing: 'ease-out', fill: 'both' });
    last = Math.max(last, dly + dur);
  }
  setTimeout(() => wrap.remove(), last + 120);
}
