// Toorband Casino · mesa · grabado del tapete y figura de «El Cartomante» (SVG por código).
import { SVGNS } from './kit.js';

const f = (n) => +n.toFixed(2);

/** Gran ojo dentro de un sol, con lunas y runas: grabado dorado tenue para el centro del tapete. */
export function engravingSVG() {
  const C = 200;
  let s = '';
  // anillos exteriores con marcas
  s += `<circle cx="${C}" cy="${C}" r="192"/><circle cx="${C}" cy="${C}" r="186" stroke-width=".6"/>`;
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2, r1 = 186, r2 = i % 5 === 0 ? 176 : 181;
    s += `<path d="M${f(C + r1 * Math.cos(a))} ${f(C + r1 * Math.sin(a))}L${f(C + r2 * Math.cos(a))} ${f(C + r2 * Math.sin(a))}" stroke-width=".6"/>`;
  }
  // anillo de estrellas y lunas
  s += `<circle cx="${C}" cy="${C}" r="150" stroke-width=".8"/><circle cx="${C}" cy="${C}" r="143" stroke-width=".5"/>`;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const x = C + 165 * Math.cos(a), y = C + 165 * Math.sin(a);
    if (i % 3 === 0) { // luna creciente
      s += `<path transform="translate(${f(x)} ${f(y)}) rotate(${f((a * 180) / Math.PI + 90)})" d="M0 -9a9 9 0 1 0 0 18a7 7 0 1 1 0 -18z" fill="currentColor" fill-opacity=".5"/>`;
    } else { // estrella de cuatro puntas
      s += `<path transform="translate(${f(x)} ${f(y)}) rotate(${f((a * 180) / Math.PI)})" d="M0 -7Q1.5 -1.5 7 0Q1.5 1.5 0 7Q-1.5 1.5 -7 0Q-1.5 -1.5 0 -7z" fill="currentColor" fill-opacity=".6"/>`;
    }
  }
  // rayos del sol: alternos rectos y ondulados
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const long = i % 2 === 0;
    const r1 = 78, r2 = long ? 138 : 116;
    const w = long ? 0.07 : 0.05;
    const p = (r, da) => `${f(C + r * Math.cos(a + da))} ${f(C + r * Math.sin(a + da))}`;
    if (long) s += `<path d="M${p(r1, -w)}L${p(r2, 0)}L${p(r1, w)}" fill="currentColor" fill-opacity=".14"/>`;
    else {
      const mid = (r1 + r2) / 2;
      s += `<path d="M${p(r1, 0)}Q${p(mid, 0.05)} ${p(mid + 8, 0)}T${p(r2, 0)}" stroke-width=".9"/>`;
    }
    void ca; void sa;
  }
  // hatching (tramado) del disco solar
  s += `<circle cx="${C}" cy="${C}" r="76"/><circle cx="${C}" cy="${C}" r="70" stroke-width=".5"/>`;
  for (let i = -8; i <= 8; i++) s += `<path d="M${C - 70} ${C + i * 8.4}H${C + 70}" stroke-width=".3" opacity=".5" clip-path="url(#tbc-disc)"/>`;
  // el ojo
  s += `<path d="M122 200Q200 138 278 200Q200 262 122 200Z" fill="#000" fill-opacity=".35" stroke-width="1.6"/>`;
  s += `<path d="M132 200Q200 150 268 200" stroke-width=".6" opacity=".7"/><path d="M132 200Q200 250 268 200" stroke-width=".6" opacity=".7"/>`;
  s += `<circle cx="${C}" cy="${C}" r="27" stroke-width="1.4"/><circle cx="${C}" cy="${C}" r="20" stroke-width=".6"/><circle cx="${C}" cy="${C}" r="10" fill="currentColor" fill-opacity=".75"/>`;
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; s += `<path d="M${f(C + 11 * Math.cos(a))} ${f(C + 11 * Math.sin(a))}L${f(C + 26 * Math.cos(a))} ${f(C + 26 * Math.sin(a))}" stroke-width=".5"/>`; }
  s += `<circle cx="${C - 4}" cy="${C - 4}" r="3" fill="#fff" fill-opacity=".7" stroke="none"/>`;
  // pestañas y lágrima
  for (let i = -5; i <= 5; i++) { const x = C + i * 14, y = 168 + Math.abs(i) * 3.4; s += `<path d="M${x} ${y}l${i * 1.2} -9" stroke-width=".8"/>`; }
  s += `<path d="M200 262Q192 276 200 286Q208 276 200 262Z" fill="currentColor" fill-opacity=".4"/>`;
  return `<svg class="engrave" viewBox="0 0 400 400" xmlns="${SVGNS}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs><clipPath id="tbc-disc"><circle cx="${C}" cy="${C}" r="70"/></clipPath></defs><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${s}</g></svg>`;
}

/** «El Cartomante»: figura encapuchada de ojos dorados que sostiene un abanico de cartas. */
export function dealerSVG() {
  let fan = '';
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 11;
    fan += `<g transform="translate(100 176) rotate(${a}) translate(0 -26)"><rect x="-9" y="-26" width="18" height="26" rx="2" fill="#2a0912" stroke="#c9a24b" stroke-width=".9"/><path d="M0 -20l4 6l-4 6l-4-6z" fill="none" stroke="#c9a24b" stroke-width=".7"/></g>`;
  }
  return `<svg class="dealer-svg" viewBox="0 0 200 230" xmlns="${SVGNS}" aria-hidden="true">
<defs>
 <radialGradient id="dl-aura" cx="50%" cy="42%" r="55%"><stop offset="0" stop-color="#c9a24b" stop-opacity=".30"/><stop offset="1" stop-color="#c9a24b" stop-opacity="0"/></radialGradient>
 <linearGradient id="dl-robe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c0b12"/><stop offset="1" stop-color="#050203"/></linearGradient>
 <radialGradient id="dl-void" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#0b0507"/></radialGradient>
</defs>
<ellipse class="dl-aura" cx="100" cy="100" rx="96" ry="104" fill="url(#dl-aura)"/>
<path d="M18 230C20 160 48 124 100 116C152 124 180 160 182 230Z" fill="url(#dl-robe)" stroke="#c9a24b" stroke-width="1.6"/>
<path d="M44 230C48 170 66 140 100 134C134 140 152 170 156 230" fill="none" stroke="#c9a24b" stroke-width=".8" opacity=".6"/>
<path d="M100 134V230" stroke="#c9a24b" stroke-width=".8" opacity=".5"/>
<g stroke="#c9a24b" stroke-width=".7" opacity=".5"><path d="M30 200l18 -4M30 210l22 -4M170 200l-18 -4M170 210l-22 -4M34 190l14-3M166 190l-14-3"/></g>
<path d="M54 124C48 62 72 18 100 18C128 18 152 62 146 124C132 110 68 110 54 124Z" fill="#0a0407" stroke="#c9a24b" stroke-width="1.8"/>
<path d="M62 120C60 70 78 30 100 30" fill="none" stroke="#c9a24b" stroke-width=".7" opacity=".6"/>
<path d="M138 120C140 70 122 30 100 30" fill="none" stroke="#c9a24b" stroke-width=".7" opacity=".6"/>
<ellipse cx="100" cy="82" rx="30" ry="40" fill="url(#dl-void)" stroke="#6d5420" stroke-width="1"/>
<g class="dl-eyes" fill="#f0d283">
 <path d="M82 80q8-7 16 0q-8 6-16 0z"/><path d="M102 80q8-7 16 0q-8 6-16 0z"/>
 <circle cx="90" cy="80" r="2" fill="#2a0912"/><circle cx="110" cy="80" r="2" fill="#2a0912"/>
 <path d="M100 56l5 8l-5 8l-5-8z" fill="none" stroke="#f0d283" stroke-width="1.1"/><circle cx="100" cy="64" r="1.6"/>
</g>
<path d="M88 106q12 6 24 0" fill="none" stroke="#6d5420" stroke-width="1"/>
<g class="dl-fan">${fan}</g>
<ellipse cx="72" cy="182" rx="9" ry="6" fill="#d9c7a0" stroke="#6d5420" stroke-width=".8" transform="rotate(-20 72 182)"/>
<ellipse cx="128" cy="182" rx="9" ry="6" fill="#d9c7a0" stroke="#6d5420" stroke-width=".8" transform="rotate(20 128 182)"/>
<g transform="translate(100 148)"><path d="M-14 0Q0 -9 14 0Q0 9 -14 0Z" fill="none" stroke="#c9a24b" stroke-width="1.2"/><circle r="3.2" fill="#8c1d2f" stroke="#c9a24b" stroke-width=".8"/></g>
</svg>`;
}
