// Iconos de grabado: trazo fino, currentColor. Todos devuelven cadenas SVG.
const S = (body, size = 24, extra = '') =>
  `<svg class="ico" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${body}</svg>`;

const P = {
  back: '<path d="M15 5l-7 7 7 7"/><path d="M9 12h11"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  play: '<path d="M7 4l13 8-13 8z" fill="currentColor" fill-opacity=".15"/><path d="M7 4v16"/>',
  pack: '<path d="M5 4h14l1 4H4z"/><path d="M4 8h16v12H4z"/><path d="M12 11l1.6 3.2 3.4.5-2.5 2.4.6 3.4-3.1-1.7-3.1 1.7.6-3.4L7 14.7l3.4-.5z" stroke-width="1.2"/>',
  cards: '<rect x="3" y="6" width="11" height="15" rx="1.5" transform="rotate(-10 8.5 13.5)"/><rect x="9.5" y="3.5" width="11" height="15" rx="1.5" transform="rotate(8 15 11)" fill="currentColor" fill-opacity=".1"/><path d="M15 8.5l1 2 2.2.3-1.6 1.5.4 2.2-2-1.1-2 1.1.4-2.2-1.6-1.5 2.2-.3z" stroke-width="1"/>',
  friends: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 14.2c2.6.2 4.5 2.1 4.5 5.3"/>',
  eye: '<path d="M2 12c3-5.5 6.5-8 10-8s7 2.5 10 8c-3 5.5-6.5 8-10 8s-7-2.5-10-8z"/><circle cx="12" cy="12" r="3.4"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  logout: '<path d="M10 4H5v16h5"/><path d="M15 8l4 4-4 4"/><path d="M8 12h11"/>',
  refresh: '<path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  offline: '<path d="M4 20l16-16"/><path d="M5 9a11 11 0 018-3M8.5 12.5a6 6 0 014.5-1.5M12 18.5h.01"/>',
  solo: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-4 3-6.5 7-6.5s7 2.5 7 6.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="1.5"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>',
  camera: '<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.4"/>',
  sparkle: '<path d="M12 3l1.8 6.2L20 11l-6.2 1.8L12 19l-1.8-6.2L4 11l6.2-1.8z"/>',
  skull: '<path d="M12 3C7.5 3 5 6 5 10c0 2.3 1 3.7 2.5 4.6V18h9v-3.4C18 13.7 19 12.3 19 10c0-4-2.5-7-7-7z"/><circle cx="9.3" cy="10.5" r="1.6"/><circle cx="14.7" cy="10.5" r="1.6"/><path d="M10 18v3M12 18v3M14 18v3"/>',
  dust: '<path d="M12 3c1 3 4 4.5 4 8a4 4 0 01-8 0c0-3.5 3-5 4-8z"/><path d="M5 19h14M7 21.5h10" />',
  glyph: '<path d="M12 3l8 5v8l-8 5-8-5V8z"/><path d="M12 8v8M8.5 10l7 4M15.5 10l-7 4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z"/>',
  star: '<path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.3l1.2-6.3L3 9.6l6.3-.8z"/>',
  sword: '<path d="M5 19l9-9M14 10l5-5 0 0M16 4h4v4l-6 6"/><path d="M5 19l-1 1M7.5 16.5L9 18M4 15l5 5"/>',
  trash: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  arrowup: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  swap: '<path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
  candle: '<path d="M12 2c2 2.5 2.6 4.2 0 6.2-2.6-2-2-3.7 0-6.2z" fill="currentColor" fill-opacity=".3"/><rect x="9" y="9" width="6" height="12" rx="1"/><path d="M12 8.2v1"/>',
};

export function icon(name, size = 24) {
  return S(P[name] || P.eye, size);
}

/** Moneda de Óbolo: oro viejo con un ojo grabado. */
export function coin(size = 22) {
  return `<svg class="ico coin" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">
  <defs><radialGradient id="tbcCoin" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#fff0b8"/><stop offset=".45" stop-color="#d4a947"/><stop offset="1" stop-color="#6e4f17"/></radialGradient></defs>
  <circle cx="16" cy="16" r="14.5" fill="url(#tbcCoin)" stroke="#3b2a0b" stroke-width="1.2"/>
  <circle cx="16" cy="16" r="11.2" fill="none" stroke="#3b2a0b" stroke-opacity=".7" stroke-width=".9" stroke-dasharray="1.2 1.6"/>
  <path d="M7.5 16q8.5-9 17 0q-8.5 9-17 0z" fill="none" stroke="#3b2a0b" stroke-width="1.3"/>
  <circle cx="16" cy="16" r="3.1" fill="#3b2a0b"/><circle cx="17" cy="15" r=".9" fill="#ffe9a6"/>
</svg>`;
}

/** Candela con llama animada (la animación vive en base.css). */
export function candle(h = 90) {
  return `<svg class="candle-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 90" height="${h}" aria-hidden="true">
  <defs>
    <linearGradient id="tbcWax" x1="0" x2="1"><stop offset="0" stop-color="#8a7a58"/><stop offset=".45" stop-color="#e8dcb8"/><stop offset="1" stop-color="#7a6a48"/></linearGradient>
    <radialGradient id="tbcFlame" cx="50%" cy="70%" r="60%"><stop offset="0" stop-color="#fff7d0"/><stop offset=".5" stop-color="#ffb938"/><stop offset="1" stop-color="#c2410c" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="20" cy="86" rx="15" ry="3.2" fill="#1a1410" stroke="#b8913f" stroke-width=".8"/>
  <path d="M12 38h16l1 46H11z" fill="url(#tbcWax)" stroke="#2a2012" stroke-width=".8"/>
  <path d="M12 38q8-4 16 0" fill="none" stroke="#2a2012" stroke-width=".8"/>
  <path d="M20 38v-5" stroke="#1a1410" stroke-width="1.4"/>
  <g class="flame"><path d="M20 8c6 7 7 14 0 24-7-10-6-17 0-24z" fill="url(#tbcFlame)"/><path d="M20 18c2.5 4 2.6 8 0 12-2.6-4-2.5-8 0-12z" fill="#fffbe6" opacity=".9"/></g>
</svg>`;
}
