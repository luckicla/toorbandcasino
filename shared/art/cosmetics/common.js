// Toorband Casino — utilidades comunes del arte de cosméticos de perfil (marcos, retratos, fondos, títulos).
// Sin dependencias; navegador y Node. Todo devuelve strings SVG.
//
// Animación: CSS dentro del SVG, solo `transform` y `opacity`. Cada elemento animado lleva `class="tcx"` y
// un `style` con nombre de animación, duración base (--d) y fase (animation-delay negativo). Con
// `prefers-reduced-motion: reduce` la duración se multiplica por 2.6 (más lento, nunca apagado).
// Con `{animate:false}` no se emite ni CSS ni clases (SVG totalmente estático).
import { makeKit, uid, f1, rad, rng, poly, smooth, FONT } from '../core.js';
export { makeKit, uid, f1, rad, rng, poly, smooth, FONT };

export const P = {
  ink: '#0a0807', ink2: '#17110d', ink3: '#241a12',
  gold: '#c99a3b', goldHi: '#f2cf74', goldLo: '#7a5410', goldPale: '#fff1b8',
  crimson: '#a31f29', crimsonHi: '#e0434c', crimsonLo: '#4d0a10',
  bone: '#f1e7cd', boneLo: '#b9a982', paper: '#e4d2a6', paperLo: '#b99c62',
  night: '#070913', blue: '#3da8ff', blueHi: '#bff2ff', violet: '#8d5cf0', violetLo: '#2a1450',
};

export const CX = 128, CY = 128;
export const polar = (cx, cy, r, deg) => [cx + r * Math.cos(rad(deg)), cy + r * Math.sin(rad(deg))];
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Corona circular (anillo) como path; usar con fill-rule="evenodd". */
export function annulus(r0, r1, cx = CX, cy = CY) {
  return `M${f1(cx - r1)},${cy}a${r1},${r1} 0 1,0 ${2 * r1},0a${r1},${r1} 0 1,0 ${-2 * r1},0ZM${f1(cx - r0)},${cy}a${r0},${r0} 0 1,0 ${2 * r0},0a${r0},${r0} 0 1,0 ${-2 * r0},0Z`;
}
/** Sector anular entre ángulos a0..a1 (grados) y radios r0..r1. */
export function sector(r0, r1, a0, a1, cx = CX, cy = CY) {
  const [x0, y0] = polar(cx, cy, r1, a0), [x1, y1] = polar(cx, cy, r1, a1), [x2, y2] = polar(cx, cy, r0, a1), [x3, y3] = polar(cx, cy, r0, a0);
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  return `M${f1(x0)},${f1(y0)}A${r1},${r1} 0 ${large} 1 ${f1(x1)},${f1(y1)}L${f1(x2)},${f1(y2)}A${r0},${r0} 0 ${large} 0 ${f1(x3)},${f1(y3)}Z`;
}

const KEYFRAMES = [
  '@keyframes tcSpin{to{transform:rotate(360deg)}}',
  '@keyframes tcSpinR{from{transform:rotate(360deg)}to{transform:rotate(0)}}',
  '@keyframes tcFlick{0%,100%{transform:scale(1,1) skewX(0);opacity:1}14%{transform:scale(.88,1.12) skewX(-5deg);opacity:.86}31%{transform:scale(1.06,.9) skewX(4deg);opacity:1}47%{transform:scale(.92,1.16) skewX(-3deg);opacity:.92}66%{transform:scale(1.04,.94) skewX(5deg);opacity:1}82%{transform:scale(.9,1.08) skewX(-4deg);opacity:.88}}',
  '@keyframes tcPulse{0%,100%{opacity:.35}50%{opacity:1}}',
  '@keyframes tcBreath{0%,100%{transform:scale(.96);opacity:.7}50%{transform:scale(1.06);opacity:1}}',
  '@keyframes tcTwinkle{0%,100%{opacity:.12;transform:scale(.6)}45%{opacity:1;transform:scale(1.15)}60%{opacity:.8;transform:scale(1)}}',
  '@keyframes tcBob{0%,100%{transform:translateY(-2.5px)}50%{transform:translateY(2.5px)}}',
  '@keyframes tcDance{0%,100%{transform:translateY(1.5px) rotate(-11deg)}50%{transform:translateY(-3px) rotate(11deg)}}',
  '@keyframes tcSway{0%,100%{transform:rotate(-7deg)}50%{transform:rotate(7deg)}}',
  '@keyframes tcFlap{0%,100%{transform:scaleX(1) rotate(0)}38%{transform:scaleX(.62) rotate(-4deg)}52%{transform:scaleX(.58) rotate(-5deg)}}',
  '@keyframes tcBlink{0%,90%,100%{transform:scaleY(1)}94%{transform:scaleY(.06)}}',
  '@keyframes tcGaze{0%,100%{transform:translate(0,0)}18%{transform:translate(7px,-2px)}38%{transform:translate(-6px,1px)}58%{transform:translate(-2px,5px)}78%{transform:translate(6px,3px)}}',
  '@keyframes tcDrift{0%,100%{transform:translateX(-26px)}50%{transform:translateX(26px)}}',
  '@keyframes tcFall{0%{transform:translate(0,-14px) rotate(0);opacity:0}12%{opacity:1}88%{opacity:.9}100%{transform:translate(22px,150px) rotate(220deg);opacity:0}}',
  '@keyframes tcRise{0%{transform:translate(0,0);opacity:0}15%{opacity:1}100%{transform:translate(8px,-70px);opacity:0}}',
  '@keyframes tcSweep{from{transform:translateX(-340px)}to{transform:translateX(340px)}}',
  '@keyframes tcReveal{0%{transform:scaleX(0);opacity:0}6%{opacity:1}40%,86%{transform:scaleX(1);opacity:1}100%{transform:scaleX(1);opacity:0}}',
  '@keyframes tcSkew{0%,100%{transform:skewX(-9deg) scaleY(.92);opacity:.5}50%{transform:skewX(9deg) scaleY(1.06);opacity:.95}}',
  '@keyframes tcWave{from{transform:translateX(0)}to{transform:translateX(-48px)}}',
  '@keyframes tcShine{0%,100%{opacity:.08}50%{opacity:.55}}',
  '@keyframes tcDraw{0%{opacity:0}18%,80%{opacity:1}100%{opacity:0}}',
].join('');
const CSS = `.tcx{animation-duration:calc(var(--d,6s)*var(--k,1));animation-iteration-count:infinite;animation-timing-function:linear}@media(prefers-reduced-motion:reduce){.tcx{--k:2.6}}${KEYFRAMES}`;

/**
 * Contexto de dibujo: kit de grabado + ayudante de animación `A`.
 * A(nombre, segundos, {delay, origin, ease, dir}) -> atributos `class` y `style` (cadena vacía si animate:false).
 * origin: 'x y' en unidades de usuario del padre, 'c' (centro de su caja) o porcentajes tipo '50% 100%'.
 * delay: desfase de fase en segundos (se emite como animation-delay negativo).
 */
export function makeCtx({ variant = 'parchment', animate = true } = {}) {
  const k = makeKit(variant);
  const ctx = { k, T: k.T, animate, used: false, R: rng };
  ctx.A = (name, dur, o = {}) => {
    if (!animate) return '';
    ctx.used = true;
    const { delay = 0, origin, ease, dir } = o;
    let st = `animation-name:${name};--d:${dur}s;`;
    if (delay) st += `animation-delay:-${f1(delay)}s;`;
    if (ease) st += `animation-timing-function:${ease};`;
    if (dir) st += `animation-direction:${dir};`;
    if (origin === 'c') st += 'transform-box:fill-box;transform-origin:center;';
    else if (origin && /^-?[\d.]+ -?[\d.]+$/.test(origin)) st += `transform-origin:${origin.split(' ').map((v) => v + 'px').join(' ')};`;
    else if (origin) st += `transform-box:fill-box;transform-origin:${origin};`;
    return `class="tcx" style="${st}"`;
  };
  /** Grupo animado: <g A(...)>inner</g> (o solo inner si no se anima). */
  ctx.anim = (name, dur, inner, o = {}) => (animate ? `<g ${ctx.A(name, dur, o)}>${inner}</g>` : inner);
  return ctx;
}

/** Envuelve el cuerpo en el <svg> raíz con defs y (si hay animación) el CSS. */
export function svgWrap(ctx, { vb, w, h, label, body, par = '', attrs = '' }) {
  const { k } = ctx;
  const size = (w ? ` width="${w}"` : '') + (h ? ` height="${h}"` : '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"${size}${par ? ` preserveAspectRatio="${par}"` : ''} role="img" aria-label="${esc(label)}"${attrs ? ' ' + attrs : ''}>${k.defsString()}${ctx.used ? `<style>${CSS}</style>` : ''}${body}</svg>`;
}

// ---------- materiales ----------
/** Degradado de oro viejo (bbox). */
export const goldGrad = (k, a = 0, b = 0, c = 1, d = 1) => k.lg([[0, '#fff3bd'], [0.22, '#e6b94f'], [0.5, '#8a6420'], [0.78, '#d9aa45'], [1, '#fff0b0']], a, b, c, d);
export const darkGoldGrad = (k) => k.lg([[0, '#c99a3b'], [0.5, '#5a3c0c'], [1, '#b98a2e']], 0, 0, 1, 1);
export const boneGrad = (k) => k.lg([[0, '#fff8e4'], [0.6, '#e9dcba'], [1, '#a99a74']], 0, 0, 1, 1);
export const brassGrad = (k) => k.lg([[0, '#ffe3a1'], [0.35, '#d0924a'], [0.7, '#8a5222'], [1, '#e1a45d']], 0, 0, 1, 1);

/** clipPath exterior: todo el cuadrado 256 salvo el círculo central de radio r (garantiza el hueco transparente). */
export function holeClip(ctx, r = 88) {
  const id = uid('hc');
  ctx.k.defs.push(`<clipPath id="${id}"><path clip-rule="evenodd" d="M0,0H256V256H0ZM${128 - r},128a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z"/></clipPath>`);
  return id;
}

/** Perfil de luz de una llama (apunta hacia arriba -y), base en (0,0), alto h, ancho w. */
export function flamePath(w, h) {
  const a = w / 2;
  return `M0,0C${f1(a * 1.15)},${f1(-h * 0.18)} ${f1(a * 1.1)},${f1(-h * 0.6)} ${f1(a * 0.15)},${f1(-h * 0.85)}C${f1(a * 0.05)},${f1(-h * 0.92)} ${f1(a * 0.1)},${f1(-h)} 0,${-h}C${f1(-a * 0.1)},${f1(-h * 0.7)} ${f1(-a * 1.1)},${f1(-h * 0.5)} ${f1(-a * 1.05)},${f1(-h * 0.2)}C${f1(-a * 0.9)},${f1(-h * 0.05)} ${f1(-a * 0.4)},0 0,0Z`;
}

/** Estrella de brillo (cruz fina) usable como destello. */
export const glint = (k, x, y, r, c = P.goldPale) => k.star4(x, y, r, { fill: c, stroke: 'none', fat: 0.1 });

/** Textura de grano (patrón de puntitos y fibras) sin filtros: barata de animar por encima. */
export function grainPattern(ctx, { tile = 64, seed = 3, dark = '#000', light = '#fff', n = 42, opD = 0.35, opL = 0.22 } = {}) {
  const R = rng(seed), id = uid('gr');
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = R() * tile, y = R() * tile, r = 0.3 + R() * 0.9, dk = R() < 0.62;
    s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${dk ? dark : light}" opacity="${f1(dk ? opD * (0.4 + R()) : opL * (0.4 + R()))}"/>`;
  }
  for (let i = 0; i < 7; i++) {
    const x = R() * tile, y = R() * tile, a = R() * Math.PI * 2, l = 4 + R() * 9;
    s += `<path d="M${f1(x)},${f1(y)}q${f1(Math.cos(a) * l * 0.5 + 1)},${f1(Math.sin(a) * l * 0.5)} ${f1(Math.cos(a) * l)},${f1(Math.sin(a) * l)}" stroke="${R() < 0.6 ? dark : light}" stroke-width=".35" fill="none" opacity="${f1(0.14 + R() * 0.2)}"/>`;
  }
  ctx.k.defs.push(`<pattern id="${id}" patternUnits="userSpaceOnUse" width="${tile}" height="${tile}">${s}</pattern>`);
  return `url(#${id})`;
}
