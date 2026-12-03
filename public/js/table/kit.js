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

/** Elemento carta con dos caras. face=null → boca abajo. */
export function cardEl(card, art) {
  const el = h('div', { class: 'pc' });
  const inner = h('div', { class: 'pc-in' });
  const face = h('div', { class: 'pc-face' });
  const back = h('div', { class: 'pc-back', html: (art.pback || art.back)() });
  inner.append(face, back);
  el.append(inner);
  el._inner = inner;
  el._face = face;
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
 * Zona de cartas sincronizada con una lista. Detecta cartas nuevas (reparto)
 * y reveladas (volteo) y las registra en la cola de reparto de la mesa.
 */
export class CardZone {
  constructor(host, art, table, { slots = 0, order = 0 } = {}) {
    this.host = host; this.art = art; this.table = table; this.order = order;
    this.els = []; this.slots = [];
    if (slots) for (let i = 0; i < slots; i++) { const s = h('div', { class: 'slot' }); this.slots.push(s); host.append(s); }
  }
  sync(cards, { animate = true } = {}) {
    cards = cards || [];
    const host = this.slots.length ? null : this.host;
    // nueva mano: menos cartas que antes → vaciar
    if (cards.length < this.els.length) {
      for (const e of this.els.splice(cards.length)) e.remove();
    }
    cards.forEach((c, i) => {
      const k = cardKey(c);
      const ex = this.els[i];
      if (ex) {
        if (ex._key === k) return;
        if (ex._key === '·' && c) { // revelar
          setCard(ex, c, this.art);
          if (animate) this.table.flip(ex);
        } else setCard(ex, c, this.art);
        return;
      }
      const el = cardEl(c, this.art);
      this.els[i] = el;
      (host || this.slots[i] || this.host).append(el);
      if (animate) { el.classList.add('pending'); this.table.queueDeal(el, i, this.order, !!c); }
    });
  }
  clear() { for (const e of this.els.splice(0)) e.remove(); }
}
