// Efectos de sonido: fachada mínima para el resto de la app. Nunca lanza; si el audio no ha arrancado, no hace nada.
//   import { sfx } from '../audio/sfx.js';  sfx.play('deal', { delay: 0.2 })
// Nombres: deal · flip · shuffle · chips · bet · call · win · lose · blackjack · arcano · presagio · rasgar · click · hover · menu ·
//          comun · rara · epica · mitica · exotica (revelado por rareza)
//          grieta · tension · estallido · reflejo (cristal del Sobre del Espejo; ver GLASS_SFX abajo)
// Baraja de la sala: deal · flip · shuffle aceptan { deck: {id, exotic} } y suenan con el set propio de esa baraja (ver DECK_SFX abajo).
import { music } from './music.js';
import { SFX as BASE } from './stingers.js';

export const DECK_EVENTS = ['deal', 'flip', 'shuffle'];

export const sfx = {
  play(name, opts) {
    try {
      if (GLASS_SFX[name]) return music.sfxFn('glass:' + name, GLASS_SFX[name], opts || {}, GLASS_COOLDOWN[name]);
      const d = opts && opts.deck;
      if (d && DECK_EVENTS.includes(name)) {
        const fn = deckSfx(d, name);
        if (fn) return music.sfxFn('deck:' + name, fn, opts, DECK_COOLDOWN[name]);
      }
      return music.sfx(name, opts || {});
    } catch { return false; }
  },
  setVolume: (v) => music.setSfxVolume(v),
  getVolume: () => music.getSfxVolume(),
};
export const playSfx = (name, opts) => sfx.play(name, opts);
export default sfx;

/* ── sonidos de interfaz generales: clic en botones y un roce sutil al pasar el ratón ── */
const CLICKABLE = 'button, [role="button"], a[href], .btn, .tile, .mode-card, .tab, summary, [data-sfx]';
let bound = false;
export function bindUiSounds() {
  if (bound || typeof document === 'undefined') return;
  bound = true;
  let lastHover = null;
  document.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    const el = e.target?.closest?.(CLICKABLE);
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[data-sfx="off"]')) return;
    if (el.closest('.tbl-stage .fan, .opening, .op-overlay')) return;   // la mesa y la apertura tienen sus propios sonidos
    sfx.play(el.dataset?.sfx && el.dataset.sfx !== 'on' ? el.dataset.sfx : 'click');
  }, true);
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = e.target?.closest?.('button, .btn, .tile, .mode-card, .hud-nav a, .tab');
    if (!el || el === lastHover || el.disabled) return;
    lastHover = el;
    sfx.play('hover');
  }, true);
  document.addEventListener('pointerout', (e) => { if (lastHover && !lastHover.contains(e.relatedTarget)) lastHover = null; }, true);
}


/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   Sonidos por baraja: repartir · voltear · barajar, uno por cada una de las 21 (y un toque extra si es la exótica).
   Todo es síntesis (osciladores + ruido filtrado) por el bus 'fx' del motor de audio; nada de samples nuevos.
   Cada baraja es un «material»: slide (la carta sale del mazo) · land (aterriza) · flip (volteo) · tick (una carta del
   abanico al barajar) · end (golpe final). Repartir = slide + land; barajar = ~16 tics en abanico + end.
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
const DECK_COOLDOWN = { deal: 0.035, flip: 0.06, shuffle: 0.4 };
const rnd = (a, b) => a + Math.random() * (b - a);
const clampN = (x, a, b) => Math.max(a, Math.min(b, x));

function noiseBuf(E) {
  if (!E._dkNoise) {
    const n = Math.floor(E.sr * 1.2), b = E.ctx.createBuffer(1, n, E.sr), d = b.getChannelData(0);
    let s = 48271;
    for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1; }
    E._dkNoise = b;
  }
  return E._dkNoise;
}
/** Salida: tira 'deck' del bus de efectos, con panorama opcional. */
function outOf(E, pan) {
  const dest = E.strip('fx', 'deck', {});
  if (!pan || !E.ctx.createStereoPanner) return dest;
  const p = E.ctx.createStereoPanner(); p.pan.value = clampN(pan, -1, 1); p.connect(dest);
  return p;
}
/** Ruido filtrado con envolvente (f2: el filtro barre de f a f2 en `len`). */
function nz(E, d, t, { f = 3000, f2 = null, q = 1, type = 'bandpass', amp = 0.1, att = 0.0006, dec = 0.01, len = null }) {
  const dur = len ?? att + dec * 7;
  const s = E.ctx.createBufferSource(); s.buffer = noiseBuf(E);
  const bq = E.F(type, f, q);
  if (f2) { bq.frequency.setValueAtTime(f, t); bq.frequency.exponentialRampToValueAtTime(Math.max(20, Math.min(f2, E.sr * 0.45)), t + dur); }
  const g = E.G(0);
  s.connect(bq).connect(g).connect(d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + att); g.gain.setTargetAtTime(0, t + att, dec);
  s.start(t, Math.random() * 0.6); s.stop(t + dur + 0.02);
}
/** Tono con envolvente (f2: glissando exponencial en `glide` s; lp: paso bajo opcional). */
function tn(E, d, t, { f = 440, f2 = null, glide = 0.05, type = 'sine', amp = 0.1, att = 0.001, dec = 0.05, lp = null, det = 0 }) {
  const fr = Math.min(f, E.sr * 0.45);
  const o = E.ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(fr, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, Math.min(f2, E.sr * 0.45)), t + glide);
  if (det) o.detune.value = det;
  const g = E.G(0);
  let n = o;
  if (lp) { const bq = E.F('lowpass', lp, 0.7); n.connect(bq); n = bq; }
  n.connect(g).connect(d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + att); g.gain.setTargetAtTime(0, t + att, dec);
  o.start(t); o.stop(t + att + dec * 8);
}
/** Parciales inarmónicos (campana, cerámica, cristal): f × razones, amplitud decreciente. */
function partials(E, d, t, f, ratios, { amp = 0.08, dec = 0.05, tilt = 0.7, type = 'sine' } = {}) {
  ratios.forEach((r, k) => tn(E, d, t, { f: f * r, type, amp: amp * Math.pow(tilt, k), dec: dec * Math.pow(0.8, k) }));
}

/* ── materiales ── */
const PAPER = {
  slide: (E, d, t, o) => nz(E, d, t, { f: 900, f2: 3500, q: 0.7, amp: 0.12 * o.g, att: 0.03, dec: 0.03, len: 0.13 }),
  land: (E, d, t, o) => { nz(E, d, t, { type: 'lowpass', f: 1100, amp: 0.25 * o.g, dec: 0.009 }); tn(E, d, t, { f: 190, amp: 0.2 * o.g, dec: 0.014 }); },
  flip: (E, d, t, o) => { nz(E, d, t, { f: 1100, f2: 3500, q: 0.8, amp: 0.1 * o.g, att: 0.05, dec: 0.04, len: 0.2 }); nz(E, d, t + 0.15, { type: 'highpass', f: 1800, amp: 0.16 * o.g, dec: 0.004 }); },
  tick: (E, d, t, i, o) => nz(E, d, t, { f: rnd(3000, 5500), q: 1.2, amp: 0.07 * o.g, dec: 0.003 }),
  end: (E, d, t, o) => PAPER.land(E, d, t, o),
};
const MATERIALS = {
  grabado: { ...PAPER },
  // cerámica esmaltada: tintineo agudo de azulejo contra azulejo
  talavera: {
    slide: (E, d, t, o) => nz(E, d, t, { f: 2500, f2: 5200, q: 1, amp: 0.08 * o.g, att: 0.03, dec: 0.03, len: 0.13 }),
    land: (E, d, t, o) => { partials(E, d, t, 2400, [1, 2.32, 3.7, 5.2], { amp: 0.11 * o.g, dec: 0.03 }); nz(E, d, t, { f: 3000, amp: 0.12 * o.g, dec: 0.002 }); },
    flip: (E, d, t, o) => { nz(E, d, t, { f: 2200, f2: 4600, amp: 0.07 * o.g, att: 0.05, dec: 0.04, len: 0.18 }); partials(E, d, t + 0.15, 3100, [1, 2.4, 4.1], { amp: 0.08 * o.g, dec: 0.04 }); },
    tick: (E, d, t, i, o) => tn(E, d, t, { f: rnd(3200, 4300), amp: 0.05 * o.g, dec: 0.006 }),
    end: (E, d, t, o) => { partials(E, d, t, 2100, [1, 2.32, 3.7], { amp: 0.12 * o.g, dec: 0.05 }); partials(E, d, t + 0.07, 2700, [1, 2.4], { amp: 0.09 * o.g, dec: 0.04 }); },
  },
  // xilografía de Marsella: cartulina gruesa y un «toc» de taco de madera
  marselles: {
    slide: (E, d, t, o) => nz(E, d, t, { f: 700, f2: 2200, q: 0.8, amp: 0.15 * o.g, att: 0.04, dec: 0.04, len: 0.16 }),
    land: (E, d, t, o) => { tn(E, d, t, { f: 140, amp: 0.3 * o.g, dec: 0.02 }); nz(E, d, t, { type: 'lowpass', f: 700, amp: 0.3 * o.g, dec: 0.01 }); tn(E, d, t, { f: 320, amp: 0.12 * o.g, dec: 0.02 }); },
    flip: (E, d, t, o) => { nz(E, d, t, { f: 600, f2: 1800, amp: 0.12 * o.g, att: 0.05, dec: 0.04, len: 0.2 }); tn(E, d, t + 0.16, { f: 300, amp: 0.15 * o.g, dec: 0.015 }); },
    tick: (E, d, t, i, o) => nz(E, d, t, { f: rnd(1500, 2500), q: 1.5, amp: 0.09 * o.g, dec: 0.004 }),
    end: (E, d, t, o) => { tn(E, d, t, { f: 120, amp: 0.34 * o.g, dec: 0.03 }); nz(E, d, t, { type: 'lowpass', f: 600, amp: 0.3 * o.g, dec: 0.012 }); },
  },
  // monolito: clics puros de metrónomo, sin ruido
  minimal: {
    slide: (E, d, t, o) => tn(E, d, t, { f: 600, f2: 1100, glide: 0.08, amp: 0.06 * o.g, att: 0.01, dec: 0.04 }),
    land: (E, d, t, o) => { tn(E, d, t, { f: 1500, amp: 0.16 * o.g, dec: 0.012 }); nz(E, d, t, { type: 'highpass', f: 6000, amp: 0.03 * o.g, dec: 0.002 }); },
    flip: (E, d, t, o) => { tn(E, d, t, { f: 1200, amp: 0.1 * o.g, dec: 0.01 }); tn(E, d, t + 0.09, { f: 1800, amp: 0.1 * o.g, dec: 0.01 }); },
    tick: (E, d, t, i, o) => tn(E, d, t, { f: 1800 + i * 55, amp: 0.045 * o.g, dec: 0.004 }),
    end: (E, d, t, o) => tn(E, d, t, { f: 900, amp: 0.14 * o.g, dec: 0.025 }),
  },
  // 8 bits: ondas cuadradas y triangulares de cartucho
  pixel: {
    slide: (E, d, t, o) => tn(E, d, t, { f: 440, f2: 880, glide: 0.06, type: 'square', amp: 0.045 * o.g, att: 0.004, dec: 0.05 }),
    land: (E, d, t, o) => { tn(E, d, t, { f: 220, type: 'square', amp: 0.08 * o.g, dec: 0.035 }); nz(E, d, t, { type: 'highpass', f: 5000, amp: 0.04 * o.g, dec: 0.004 }); },
    flip: (E, d, t, o) => [523, 659, 784].forEach((f, k) => tn(E, d, t + k * 0.05, { f, type: 'square', amp: 0.05 * o.g, dec: 0.03 })),
    tick: (E, d, t, i, o) => tn(E, d, t, { f: 300 + i * 60, type: 'square', amp: 0.032 * o.g, dec: 0.01 }),
    end: (E, d, t, o) => { tn(E, d, t, { f: 262, type: 'square', amp: 0.07 * o.g, dec: 0.04 }); tn(E, d, t + 0.07, { f: 392, type: 'triangle', amp: 0.09 * o.g, dec: 0.07 }); },
  },
  // herbario: hojas prensadas, un roce suave y un golpecito de papel de algodón
  herbolario: {
    slide: (E, d, t, o) => nz(E, d, t, { f: 3500, f2: 6000, q: 0.6, amp: 0.06 * o.g, att: 0.05, dec: 0.05, len: 0.2 }),
    land: (E, d, t, o) => { tn(E, d, t, { f: 150, amp: 0.12 * o.g, dec: 0.02 }); nz(E, d, t, { type: 'lowpass', f: 900, amp: 0.13 * o.g, dec: 0.012 }); tn(E, d, t + 0.01, { f: 1250, amp: 0.025 * o.g, dec: 0.12 }); },
    flip: (E, d, t, o) => { nz(E, d, t, { f: 3000, f2: 5500, q: 0.6, amp: 0.06 * o.g, att: 0.06, dec: 0.05, len: 0.2 }); nz(E, d, t + 0.14, { f: 4500, f2: 7000, q: 0.6, amp: 0.05 * o.g, att: 0.03, dec: 0.03, len: 0.1 }); },
    tick: (E, d, t, i, o) => nz(E, d, t, { type: 'highpass', f: 4500, amp: 0.04 * o.g, dec: 0.006 }),
    end: (E, d, t, o) => { tn(E, d, t, { f: 140, amp: 0.14 * o.g, dec: 0.025 }); nz(E, d, t, { type: 'lowpass', f: 800, amp: 0.14 * o.g, dec: 0.015 }); },
  },
  // runas: golpe de piedra tallada y un tintineo rúnico
  nordica: {
    slide: (E, d, t, o) => nz(E, d, t, { f: 300, f2: 900, q: 1.2, amp: 0.17 * o.g, att: 0.04, dec: 0.04, len: 0.15 }),
    land: (E, d, t, o) => { tn(E, d, t, { f: 95, amp: 0.36 * o.g, dec: 0.03 }); tn(E, d, t, { f: 190, amp: 0.15 * o.g, dec: 0.02 }); nz(E, d, t, { f: 900, amp: 0.2 * o.g, dec: 0.01 }); tn(E, d, t + 0.02, { f: 1480, amp: 0.03 * o.g, dec: 0.15 }); },
    flip: (E, d, t, o) => { nz(E, d, t, { f: 400, f2: 1200, q: 1.5, amp: 0.15 * o.g, att: 0.05, dec: 0.04, len: 0.18 }); tn(E, d, t + 0.16, { f: 110, amp: 0.25 * o.g, dec: 0.025 }); },
    tick: (E, d, t, i, o) => nz(E, d, t, { f: 600, q: 2, amp: 0.1 * o.g, dec: 0.006 }),
    end: (E, d, t, o) => { tn(E, d, t, { f: 80, amp: 0.4 * o.g, dec: 0.05 }); tn(E, d, t + 0.02, { f: 1110, amp: 0.035 * o.g, dec: 0.2 }); },
  },
  // atlas: pergamino que cruje y la aguja de una brújula
  cartografia: {
    slide: (E, d, t, o) => { nz(E, d, t, { f: 1500, f2: 4500, q: 0.9, amp: 0.09 * o.g, att: 0.03, dec: 0.03, len: 0.14 }); for (let k = 0; k < 4; k++) nz(E, d, t + 0.02 + k * 0.03, { type: 'highpass', f: 3500, amp: 0.05 * o.g, dec: 0.002 }); },
    land: (E, d, t, o) => { nz(E, d, t, { type: 'lowpass', f: 1500, amp: 0.2 * o.g, dec: 0.01 }); tn(E, d, t, { f: 170, amp: 0.15 * o.g, dec: 0.015 }); tn(E, d, t + 0.005, { f: 2600, amp: 0.05 * o.g, dec: 0.006 }); },
    flip: (E, d, t, o) => { for (let k = 0; k < 5; k++) nz(E, d, t + k * 0.03, { f: rnd(2500, 4500), q: 1, amp: 0.07 * o.g, dec: 0.005 }); tn(E, d, t + 0.17, { f: 2600, amp: 0.06 * o.g, dec: 0.006 }); },
    tick: (E, d, t, i, o) => nz(E, d, t, { f: rnd(2000, 3500), q: 1.3, amp: 0.06 * o.g, dec: 0.005 }),
    end: (E, d, t, o) => { nz(E, d, t, { type: 'lowpass', f: 1400, amp: 0.2 * o.g, dec: 0.01 }); tn(E, d, t + 0.01, { f: 2900, amp: 0.06 * o.g, dec: 0.008 }); },
  },
  // tablero de las ánimas: la plancheta de madera que arrastra y toca
  ouija: {
    slide: (E, d, t, o) => { nz(E, d, t, { f: 400, f2: 1100, q: 3, amp: 0.12 * o.g, att: 0.05, dec: 0.05, len: 0.2 }); tn(E, d, t, { f: 180, f2: 160, glide: 0.2, type: 'sawtooth', amp: 0.018 * o.g, att: 0.05, dec: 0.08, lp: 600 }); },
    land: (E, d, t, o) => { tn(E, d, t, { f: 310, amp: 0.27 * o.g, dec: 0.035 }); tn(E, d, t, { f: 520, amp: 0.1 * o.g, dec: 0.02 }); nz(E, d, t, { f: 1200, amp: 0.1 * o.g, dec: 0.006 }); },
    flip: (E, d, t, o) => { tn(E, d, t, { f: 420, amp: 0.2 * o.g, dec: 0.03 }); tn(E, d, t + 0.07, { f: 360, amp: 0.2 * o.g, dec: 0.03 }); nz(E, d, t + 0.1, { f: 500, f2: 1200, q: 3, amp: 0.06 * o.g, att: 0.03, dec: 0.03, len: 0.1 }); },
    tick: (E, d, t, i, o) => tn(E, d, t, { f: rnd(380, 580), amp: 0.08 * o.g, dec: 0.01 }),
    end: (E, d, t, o) => { tn(E, d, t, { f: 260, amp: 0.3 * o.g, dec: 0.045 }); tn(E, d, t + 0.01, { f: 170, f2: 150, glide: 0.2, type: 'sawtooth', amp: 0.02 * o.g, dec: 0.1, lp: 500 }); },
  },
  // opus magnum: vidrio de matraz, burbujas y un corcho
  alquimia: {
    slide: (E, d, t, o) => { tn(E, d, t, { f: 300, f2: 900, glide: 0.09, amp: 0.045 * o.g, att: 0.01, dec: 0.05 }); nz(E, d, t, { f: 2500, f2: 5000, amp: 0.04 * o.g, att: 0.04, dec: 0.03, len: 0.12 }); },
    land: (E, d, t, o) => { partials(E, d, t, 3100, [1, 2.4, 4.1], { amp: 0.09 * o.g, dec: 0.04 }); tn(E, d, t, { f: 220, f2: 110, glide: 0.03, amp: 0.22 * o.g, dec: 0.02 }); },
    flip: (E, d, t, o) => { tn(E, d, t, { f: 500, f2: 1400, glide: 0.1, amp: 0.06 * o.g, dec: 0.05 }); tn(E, d, t + 0.12, { f: 700, f2: 1700, glide: 0.07, amp: 0.05 * o.g, dec: 0.04 }); },
    tick: (E, d, t, i, o) => tn(E, d, t, { f: 700 + i * 40, f2: 1000 + i * 40, glide: 0.012, amp: 0.045 * o.g, dec: 0.012 }),
    end: (E, d, t, o) => { tn(E, d, t, { f: 240, f2: 100, glide: 0.04, amp: 0.26 * o.g, dec: 0.025 }); partials(E, d, t + 0.03, 2800, [1, 2.4], { amp: 0.08 * o.g, dec: 0.05 }); },
  },
  // sumi-e: pincel sobre washi y la caña de bambú que golpea
  sakura: {
    slide: (E, d, t, o) => nz(E, d, t, { f: 2000, f2: 3500, q: 0.5, amp: 0.05 * o.g, att: 0.06, dec: 0.06, len: 0.2 }),
    land: (E, d, t, o) => { tn(E, d, t, { f: 520, amp: 0.2 * o.g, dec: 0.06 }); tn(E, d, t, { f: 780, amp: 0.07 * o.g, dec: 0.03 }); nz(E, d, t, { f: 2000, amp: 0.05 * o.g, dec: 0.004 }); },
    flip: (E, d, t, o) => { nz(E, d, t, { f: 2200, f2: 3800, q: 0.5, amp: 0.06 * o.g, att: 0.05, dec: 0.05, len: 0.16 }); tn(E, d, t + 0.1, { f: 392, type: 'triangle', amp: 0.07 * o.g, dec: 0.15 }); },
    tick: (E, d, t, i, o) => nz(E, d, t, { f: 3500, q: 0.7, amp: 0.04 * o.g, dec: 0.005 }),
    end: (E, d, t, o) => { tn(E, d, t, { f: 440, amp: 0.22 * o.g, dec: 0.08 }); tn(E, d, t, { f: 660, amp: 0.06 * o.g, dec: 0.04 }); },
  },
  // vitral: cristal de colores contra plomo
  vitral: {
    slide: (E, d, t, o) => nz(E, d, t, { f: 4000, f2: 7000, q: 1, amp: 0.05 * o.g, att: 0.04, dec: 0.03, len: 0.13 }),
    land: (E, d, t, o) => { partials(E, d, t, 2000, [1, 2.7, 4.6, 6.9], { amp: 0.1 * o.g, dec: 0.06 }); nz(E, d, t, { type: 'lowpass', f: 1800, amp: 0.1 * o.g, dec: 0.006 }); },
    flip: (E, d, t, o) => { nz(E, d, t, { f: 3500, f2: 6500, q: 1, amp: 0.05 * o.g, att: 0.05, dec: 0.04, len: 0.15 }); tn(E, d, t + 0.14, { f: 2637, amp: 0.07 * o.g, dec: 0.1 }); tn(E, d, t + 0.19, { f: 3136, amp: 0.06 * o.g, dec: 0.1 }); },
    tick: (E, d, t, i, o) => tn(E, d, t, { f: rnd(2800, 3800), amp: 0.035 * o.g, dec: 0.01 }),
    end: (E, d, t, o) => { partials(E, d, t, 1800, [1, 2.7, 4.6], { amp: 0.11 * o.g, dec: 0.08 }); },
  },
  // día de muertos: hueso contra hueso, marimba y maracas
  muertos: {
    slide: (E, d, t, o) => nz(E, d, t, { type: 'highpass', f: 5000, amp: 0.06 * o.g, att: 0.03, dec: 0.03, len: 0.12 }),
    land: (E, d, t, o) => { tn(E, d, t, { f: 700, amp: 0.2 * o.g, dec: 0.02 }); tn(E, d, t, { f: 1330, amp: 0.08 * o.g, dec: 0.012 }); nz(E, d, t, { f: 2500, amp: 0.1 * o.g, dec: 0.004 }); },
    flip: (E, d, t, o) => { tn(E, d, t, { f: 523, amp: 0.1 * o.g, dec: 0.1 }); tn(E, d, t + 0.07, { f: 659, amp: 0.1 * o.g, dec: 0.1 }); nz(E, d, t + 0.1, { type: 'highpass', f: 5500, amp: 0.05 * o.g, dec: 0.01 }); },
    tick: (E, d, t, i, o) => nz(E, d, t, { type: 'highpass', f: 6000, amp: 0.035 * o.g, dec: 0.008 }),
    end: (E, d, t, o) => { tn(E, d, t, { f: 700, amp: 0.2 * o.g, dec: 0.02 }); nz(E, d, t, { f: 2500, amp: 0.1 * o.g, dec: 0.004 }); tn(E, d, t + 0.03, { f: 262, amp: 0.12 * o.g, dec: 0.12 }); },
  },
  // art nouveau: seda y arpa
  nouveau: {
    slide: (E, d, t, o) => nz(E, d, t, { f: 4000, f2: 8000, q: 0.5, amp: 0.04 * o.g, att: 0.06, dec: 0.05, len: 0.18 }),
    land: (E, d, t, o) => { tn(E, d, t, { f: 880, type: 'triangle', amp: 0.08 * o.g, dec: 0.25 }); tn(E, d, t, { f: 1760, amp: 0.025 * o.g, dec: 0.15 }); nz(E, d, t, { type: 'lowpass', f: 1500, amp: 0.1 * o.g, dec: 0.008 }); },
    flip: (E, d, t, o) => [698, 880, 1175].forEach((f, k) => tn(E, d, t + k * 0.045, { f, type: 'triangle', amp: 0.06 * o.g, dec: 0.12 })),
    tick: (E, d, t, i, o) => tn(E, d, t, { f: 1400 + i * 70, amp: 0.03 * o.g, dec: 0.02 }),
    end: (E, d, t, o) => { tn(E, d, t, { f: 440, type: 'triangle', amp: 0.1 * o.g, dec: 0.3 }); tn(E, d, t, { f: 880, amp: 0.03 * o.g, dec: 0.2 }); },
  },
  // autómata de latón: engranajes, trinquete y vapor
  steampunk: {
    slide: (E, d, t, o) => { nz(E, d, t, { type: 'highpass', f: 4000, amp: 0.06 * o.g, att: 0.02, dec: 0.04, len: 0.15 }); for (let k = 0; k < 3; k++) nz(E, d, t + k * 0.03, { f: 3000, q: 3, amp: 0.09 * o.g, dec: 0.002 }); },
    land: (E, d, t, o) => { partials(E, d, t, 1200, [1, 1.5, 2.5], { amp: 0.06 * o.g, dec: 0.03 }); nz(E, d, t, { f: 2200, amp: 0.15 * o.g, dec: 0.006 }); tn(E, d, t, { f: 120, amp: 0.2 * o.g, dec: 0.02 }); },
    flip: (E, d, t, o) => { for (let k = 0; k < 6; k++) nz(E, d, t + k * 0.028, { f: 2400 + k * 250, q: 3, amp: 0.08 * o.g, dec: 0.002 }); tn(E, d, t + 0.18, { f: 1760, amp: 0.05 * o.g, dec: 0.06 }); },
    tick: (E, d, t, i, o) => nz(E, d, t, { f: 2600, q: 3, amp: 0.08 * o.g, dec: 0.002 }),
    end: (E, d, t, o) => { partials(E, d, t, 1100, [1, 1.5, 2.5], { amp: 0.07 * o.g, dec: 0.04 }); tn(E, d, t, { f: 110, amp: 0.25 * o.g, dec: 0.03 }); nz(E, d, t + 0.03, { type: 'highpass', f: 4500, amp: 0.07 * o.g, att: 0.01, dec: 0.06, len: 0.2 }); },
  },
  // cristal de escarcha: facetas de hielo que tintinean y crujen
  hielo: {
    slide: (E, d, t, o) => { nz(E, d, t, { type: 'highpass', f: 6000, amp: 0.04 * o.g, att: 0.04, dec: 0.03, len: 0.12 }); tn(E, d, t, { f: 3500, f2: 2500, glide: 0.12, amp: 0.02 * o.g, att: 0.02, dec: 0.05 }); },
    land: (E, d, t, o) => { partials(E, d, t, 3300, [1, 1.51, 2.09, 3.1], { amp: 0.1 * o.g, dec: 0.15 }); nz(E, d, t, { type: 'highpass', f: 5000, amp: 0.08 * o.g, dec: 0.003 }); },
    flip: (E, d, t, o) => { nz(E, d, t, { type: 'highpass', f: 5000, amp: 0.15 * o.g, dec: 0.003 }); partials(E, d, t + 0.02, 3900, [1, 1.51, 2.09], { amp: 0.07 * o.g, dec: 0.12 }); },
    tick: (E, d, t, i, o) => tn(E, d, t, { f: rnd(4000, 6000), amp: 0.03 * o.g, dec: 0.012 }),
    end: (E, d, t, o) => partials(E, d, t, 2800, [1, 1.51, 2.09, 3.1], { amp: 0.12 * o.g, dec: 0.2 }),
  },
  // sarcófago: sistro, tambor grave y metal
  egipcia: {
    slide: (E, d, t, o) => { for (let k = 0; k < 4; k++) nz(E, d, t + k * 0.03, { type: 'highpass', f: 5500, amp: 0.05 * o.g, dec: 0.008 }); },
    land: (E, d, t, o) => { tn(E, d, t, { f: 140, f2: 90, glide: 0.05, amp: 0.27 * o.g, dec: 0.06 }); nz(E, d, t, { f: 1800, amp: 0.1 * o.g, dec: 0.006 }); },
    flip: (E, d, t, o) => { for (let k = 0; k < 3; k++) nz(E, d, t + k * 0.03, { type: 'highpass', f: 5500, amp: 0.05 * o.g, dec: 0.008 }); tn(E, d, t + 0.1, { f: 988, amp: 0.07 * o.g, dec: 0.1 }); },
    tick: (E, d, t, i, o) => nz(E, d, t, { f: 5200, q: 4, amp: 0.05 * o.g, dec: 0.006 }),
    end: (E, d, t, o) => { tn(E, d, t, { f: 120, f2: 70, glide: 0.06, amp: 0.3 * o.g, dec: 0.07 }); partials(E, d, t + 0.04, 1600, [1, 2.2], { amp: 0.05 * o.g, dec: 0.06 }); },
  },
  // espinas carmesí: terciopelo, latido y pinchazo
  carmesi: {
    slide: (E, d, t, o) => nz(E, d, t, { type: 'lowpass', f: 1800, f2: 900, q: 0.5, amp: 0.13 * o.g, att: 0.05, dec: 0.05, len: 0.2 }),
    land: (E, d, t, o) => { tn(E, d, t, { f: 85, amp: 0.32 * o.g, dec: 0.04 }); nz(E, d, t, { type: 'highpass', f: 4000, amp: 0.12 * o.g, dec: 0.002 }); },
    flip: (E, d, t, o) => { nz(E, d, t, { type: 'lowpass', f: 1600, amp: 0.1 * o.g, att: 0.06, dec: 0.05, len: 0.18 }); tn(E, d, t + 0.16, { f: 3200, amp: 0.06 * o.g, dec: 0.006 }); },
    tick: (E, d, t, i, o) => nz(E, d, t, { f: 1800, q: 1, amp: 0.07 * o.g, dec: 0.005 }),
    end: (E, d, t, o) => { tn(E, d, t, { f: 85, amp: 0.32 * o.g, dec: 0.04 }); tn(E, d, t + 0.13, { f: 75, amp: 0.22 * o.g, dec: 0.04 }); },
  },
  // synthwave: sintes de 1986
  synthwave: {
    slide: (E, d, t, o) => tn(E, d, t, { f: 330, f2: 990, glide: 0.1, type: 'sawtooth', amp: 0.035 * o.g, att: 0.01, dec: 0.06, lp: 2400 }),
    land: (E, d, t, o) => { tn(E, d, t, { f: 110, type: 'square', amp: 0.1 * o.g, dec: 0.06, lp: 900 }); tn(E, d, t, { f: 220, type: 'sawtooth', amp: 0.05 * o.g, dec: 0.05, lp: 1800 }); nz(E, d, t, { type: 'highpass', f: 7000, amp: 0.05 * o.g, dec: 0.012 }); },
    flip: (E, d, t, o) => [440, 554, 659].forEach((f, k) => tn(E, d, t + k * 0.04, { f, type: 'sawtooth', amp: 0.04 * o.g, dec: 0.05, lp: 3000 })),
    tick: (E, d, t, i, o) => tn(E, d, t, { f: 880 + (i % 4) * 220, type: 'sawtooth', amp: 0.03 * o.g, dec: 0.012, lp: 3000 }),
    end: (E, d, t, o) => [220, 277, 330].forEach((f) => tn(E, d, t, { f, type: 'sawtooth', amp: 0.05 * o.g, dec: 0.12, lp: 2200 })),
  },
  // firmamento: carillón y brillo estelar
  cosmica: {
    slide: (E, d, t, o) => { tn(E, d, t, { f: 800, f2: 2400, glide: 0.15, amp: 0.03 * o.g, att: 0.03, dec: 0.06 }); nz(E, d, t, { type: 'highpass', f: 7000, amp: 0.02 * o.g, att: 0.05, dec: 0.05, len: 0.15 }); },
    land: (E, d, t, o) => { tn(E, d, t, { f: 660, amp: 0.06 * o.g, dec: 0.3 }); tn(E, d, t, { f: 990, amp: 0.04 * o.g, dec: 0.25 }); tn(E, d, t, { f: 100, amp: 0.12 * o.g, dec: 0.05 }); },
    flip: (E, d, t, o) => [1320, 1760, 2093].forEach((f, k) => tn(E, d, t + k * 0.05, { f, amp: 0.04 * o.g, dec: 0.2 })),
    tick: (E, d, t, i, o) => tn(E, d, t, { f: rnd(2000, 3500), amp: 0.025 * o.g, dec: 0.015 }),
    end: (E, d, t, o) => { tn(E, d, t, { f: 523, amp: 0.07 * o.g, dec: 0.35 }); tn(E, d, t, { f: 784, amp: 0.05 * o.g, dec: 0.3 }); tn(E, d, t, { f: 90, amp: 0.15 * o.g, dec: 0.06 }); },
  },
  // oro déco: papel dorado y un tintineo de latón pulido
  deco: {
    slide: (E, d, t, o) => nz(E, d, t, { f: 3000, f2: 6500, q: 0.9, amp: 0.07 * o.g, att: 0.03, dec: 0.03, len: 0.13 }),
    land: (E, d, t, o) => { partials(E, d, t, 1760, [1, 2.01, 3.02], { amp: 0.08 * o.g, dec: 0.08 }); nz(E, d, t, { type: 'lowpass', f: 1800, amp: 0.15 * o.g, dec: 0.008 }); },
    flip: (E, d, t, o) => { nz(E, d, t, { f: 2800, f2: 5500, amp: 0.06 * o.g, att: 0.05, dec: 0.04, len: 0.16 }); tn(E, d, t + 0.14, { f: 2349, amp: 0.07 * o.g, dec: 0.2 }); tn(E, d, t + 0.16, { f: 3136, amp: 0.05 * o.g, dec: 0.12 }); },
    tick: (E, d, t, i, o) => { tn(E, d, t, { f: rnd(2600, 3500), amp: 0.04 * o.g, dec: 0.008 }); nz(E, d, t, { type: 'highpass', f: 5000, amp: 0.03 * o.g, dec: 0.003 }); },
    end: (E, d, t, o) => { tn(E, d, t, { f: 1568, amp: 0.1 * o.g, dec: 0.25 }); tn(E, d, t, { f: 3136, amp: 0.03 * o.g, dec: 0.15 }); },
  },
};
/** Toque extra de la variante exótica: arpegio centelleante propio de cada baraja (notas, onda, brillo). */
const EXOTIC = {
  grabado: { n: [880, 1175], w: 'triangle' },
  talavera: { n: [1568, 2093, 2637], w: 'sine', air: true },       // lustre dorado
  marselles: { n: [1175, 1760, 2349], w: 'triangle' },             // pan de oro batido
  minimal: { n: [1397, 2093, 2794], w: 'sine' },                   // prisma
  pixel: { n: [1047, 1319, 1568, 2093], w: 'square', q: 0.4 },     // moneda de arcade
  herbolario: { n: [1319, 1568, 1976], w: 'sine', air: true },     // luciérnagas lunares
  nordica: { n: [1109, 1480, 1865], w: 'triangle', air: true },    // aurora rúnica
  cartografia: { n: [1175, 1480, 1760], w: 'triangle' },           // doblón del tesoro
  ouija: { n: [740, 1109, 1480], w: 'sine', air: true },           // ectoplasma
  alquimia: { n: [988, 1480, 1976, 2960], w: 'sine' },             // piedra filosofal
  sakura: { n: [1047, 1319, 1568], w: 'triangle' },                // koto nocturno
  vitral: { n: [1568, 2349, 3136], w: 'sine', air: true },         // sol a través del cristal
  muertos: { n: [784, 1175, 1568], w: 'triangle' },                // noche de ánimas
  nouveau: { n: [1319, 1760, 2349], w: 'triangle', air: true },    // pavo real
  steampunk: { n: [1109, 1397, 1865], w: 'square', q: 0.4 },       // vapor en la caldera
  hielo: { n: [2093, 2794, 3520, 4186], w: 'sine' },               // cristal eterno
  egipcia: { n: [988, 1319, 1976], w: 'triangle' },                // oro vivo
  carmesi: { n: [740, 988, 1480], w: 'sine' },                     // brasas
  synthwave: { n: [1319, 1760, 2637], w: 'sawtooth', q: 0.4 },     // cromo
  cosmica: { n: [1568, 2093, 2637, 3136], w: 'sine', air: true },  // nebulosa
  deco: { n: [1568, 2093, 2637, 3136], w: 'sine' },                // oro líquido
};
function exoticTouch(E, d, t, id, o) {
  const x = EXOTIC[id] || EXOTIC.grabado;
  x.n.forEach((f, k) => tn(E, d, t + k * 0.055, { f, type: x.w, amp: 0.045 * o.g * (x.q ?? 1), dec: 0.22, lp: x.w === 'sine' || x.w === 'triangle' ? null : 5000 }));
  if (x.air) nz(E, d, t, { type: 'highpass', f: 7500, amp: 0.025 * o.g, att: 0.08, dec: 0.12, len: 0.4 });
  return 0.7;
}
const norm = (opts) => ({ g: clampN(opts?.gain ?? 1, 0, 2), pan: opts?.pan ?? rnd(-0.12, 0.12), land: opts?.land ?? 0.15 });

/** Ganancia por baraja y evento, medida con render offline (RMS/pico) para que todas suenen al nivel de la baraja de la casa. */
const LEVEL = {
  grabado: { deal: 1, flip: 1, shuffle: 1.5 },
  talavera: { deal: 1.57, flip: 1.24, shuffle: 1.03 },
  marselles: { deal: 0.8, flip: 1.44, shuffle: 0.7 },
  minimal: { deal: 1.74, flip: 1.73, shuffle: 1.6 },
  pixel: { deal: 1.57, flip: 1.53, shuffle: 1.68 },
  herbolario: { deal: 1.74, flip: 2.6, shuffle: 1.68 },
  nordica: { deal: 0.77, flip: 0.63, shuffle: 0.58 },
  cartografia: { deal: 1.38, flip: 3, shuffle: 3 },
  ouija: { deal: 0.75, flip: 0.74, shuffle: 0.68 },
  alquimia: { deal: 0.97, flip: 1.73, shuffle: 0.97 },
  sakura: { deal: 0.79, flip: 1.63, shuffle: 0.82 },
  vitral: { deal: 1.32, flip: 1.24, shuffle: 1.14 },
  muertos: { deal: 1.22, flip: 0.81, shuffle: 1 },
  nouveau: { deal: 1.65, flip: 1.24, shuffle: 1.33 },
  steampunk: { deal: 0.94, flip: 2.36, shuffle: 0.94 },
  hielo: { deal: 0.92, flip: 1.04, shuffle: 0.78 },
  egipcia: { deal: 0.58, flip: 1.44, shuffle: 0.58 },
  carmesi: { deal: 0.56, flip: 2.36, shuffle: 0.54 },
  synthwave: { deal: 1.1, flip: 2.6, shuffle: 1.88 },
  cosmica: { deal: 1.22, flip: 1.44, shuffle: 0.97 },
  deco: { deal: 1.43, flip: 1.08, shuffle: 1.14 },
};

/** Baraja → material (las ids desconocidas usan la de la casa). */
const matOf = (id) => MATERIALS[id] || MATERIALS.grabado;
const idOf = (deck) => (typeof deck === 'string' ? deck : deck?.id) || 'grabado';

/** DECK_SFX[id] = { deal, flip, shuffle }: cada uno (E, t, opts) → duración en s. opts.exotic añade el toque extra. */
export const DECK_SFX = Object.fromEntries(Object.keys(MATERIALS).map((id) => {
  const mk = (ev) => (E, t, opts = {}) => {
    const m = matOf(id), o = norm(opts), d = outOf(E, o.pan);
    o.g *= LEVEL[id]?.[ev] ?? 1;
    let dur;
    if (ev === 'deal') {
      // la baraja de la casa conserva sus muestras de siempre (papel real); el resto, su material
      if (id === 'grabado') dur = BASE.deal(E, t, opts); else { m.slide(E, d, t, o); m.land(E, d, t + o.land, o); dur = o.land + 0.3; }
      if (opts.exotic) exoticTouch(E, d, t + o.land + 0.02, id, { ...o, g: o.g * 0.6 });
    } else if (ev === 'flip') {
      if (id === 'grabado') dur = BASE.flip(E, t, opts); else { m.flip(E, d, t, o); dur = 0.45; }
      if (opts.exotic) exoticTouch(E, d, t + 0.2, id, { ...o, g: o.g * 0.8 });
    } else {
      // barajar: abanico de ~16 tics acelerando (como un «riffle»), puente y golpe final de canto
      const n = 16;
      let at = t;
      for (let i = 0; i < n; i++) { m.tick(E, d, at, i, o); at += 0.034 - 0.016 * (i / n) + rnd(-0.003, 0.003); }
      nz(E, d, t + 0.1, { f: 900, f2: 3000, q: 0.6, amp: 0.05 * o.g, att: 0.1, dec: 0.1, len: 0.35 });
      m.end(E, d, at + 0.06, o);
      for (let i = 0; i < 6; i++) m.tick(E, d, at + 0.2 + i * 0.03, i, { ...o, g: o.g * 0.7 });
      m.end(E, d, at + 0.42, { ...o, g: o.g * 0.8 });
      if (opts.exotic) exoticTouch(E, d, at + 0.1, id, o);
      dur = at - t + 0.9;
    }
    return dur;
  };
  return [id, { deal: mk('deal'), flip: mk('flip'), shuffle: mk('shuffle') }];
}));

/** Función de sonido de una baraja para un evento, o null. `deck` = {id, exotic} | id. */
export function deckSfx(deck, ev) {
  const set = DECK_SFX[idOf(deck)] || DECK_SFX.grabado;
  const fn = set[ev];
  if (!fn) return null;
  const exotic = typeof deck === 'object' && !!deck?.exotic;
  return exotic ? (E, t, o = {}) => fn(E, t, { ...o, exotic: true }) : fn;
}


/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   Cristal del Sobre del Espejo (cosmeticopening.js): el espejo se agrieta (grieta ×N + tension), estalla (estallido) y cada
   reflejo se revela con un tintineo de cristal (reflejo, opts.r = 0 común … 3 mítico) bajo el stinger de su rareza.
   Síntesis pura por el bus 'fx' (parciales inarmónicos de vidrio + ruido filtrado); nivel medido con render offline.
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
const GLASS = [1, 2.32, 4.25, 6.63];
const glassOut = (E, pan) => outOf(E, pan);
export const GLASS_COOLDOWN = { grieta: 0.02, tension: 0.5, estallido: 0.4, reflejo: 0.12 };
export const GLASS_SFX = {
  /** Una grieta que corre por el cristal: chasquido seco + tintineo agudo (opts.i = nº de grieta, sube el tono). */
  grieta(E, t, opts = {}) {
    const g = clampN(opts.gain ?? 1, 0, 2), i = opts.i || 0, d = glassOut(E, opts.pan ?? rnd(-0.35, 0.35));
    nz(E, d, t, { type: 'highpass', f: 3800, amp: 0.3 * g, dec: 0.003 });
    nz(E, d, t, { f: rnd(2600, 4200), f2: 7500, q: 1.4, amp: 0.16 * g, att: 0.001, dec: 0.02, len: 0.09 });
    partials(E, d, t + 0.004, 2300 + i * 190 + rnd(0, 120), GLASS.slice(0, 3), { amp: 0.09 * g, dec: 0.05, tilt: 0.6 });
    return 0.2;
  },
  /** La tensión antes de romperse: crujido grave de vidrio que se tensa (sube y se aprieta durante ~0.9 s). */
  tension(E, t, opts = {}) {
    const g = clampN(opts.gain ?? 1, 0, 2), d = glassOut(E, 0);
    nz(E, d, t, { f: 900, f2: 4200, q: 3.5, amp: 0.13 * g, att: 0.5, dec: 0.2, len: 0.95 });
    tn(E, d, t, { f: 380, f2: 1250, glide: 0.9, type: 'triangle', amp: 0.12 * g, att: 0.4, dec: 0.15, lp: 2600 });
    for (let k = 0; k < 7; k++) nz(E, d, t + 0.12 + k * 0.11 + rnd(0, 0.05), { f: rnd(2200, 5200), q: 5, amp: (0.09 + k * 0.012) * g, dec: 0.003 });
    return 1.1;
  },
  /** El espejo estalla: golpe grave + chasquido ancho + lluvia de esquirlas tintineando. */
  estallido(E, t, opts = {}) {
    const g = clampN(opts.gain ?? 1, 0, 2), d = glassOut(E, 0);
    tn(E, d, t, { f: 150, f2: 48, glide: 0.12, amp: 0.34 * g, dec: 0.07 });
    nz(E, d, t, { type: 'lowpass', f: 1400, amp: 0.2 * g, dec: 0.02 });
    nz(E, d, t, { type: 'highpass', f: 2500, amp: 0.2 * g, att: 0.0008, dec: 0.06 });
    nz(E, d, t + 0.02, { f: 5200, f2: 1800, q: 0.7, amp: 0.1 * g, att: 0.005, dec: 0.12, len: 0.6 });
    partials(E, d, t, 1900, GLASS, { amp: 0.12 * g, dec: 0.25, tilt: 0.7 });
    const n = 26;
    for (let k = 0; k < n; k++) {
      const at = t + 0.03 + Math.pow(k / n, 1.5) * 1.35 + rnd(0, 0.025), fall = 1 - k / n;
      partials(E, glassOut(E, rnd(-0.7, 0.7)), at, rnd(1700, 5200), GLASS.slice(0, 2 + (k % 2)), { amp: (0.035 + 0.07 * fall) * g, dec: 0.02 + rnd(0, 0.05), tilt: 0.55 });
      if (k % 3 === 0) nz(E, d, at, { type: 'highpass', f: rnd(5000, 8000), amp: 0.05 * fall * g, dec: 0.004 });
    }
    return 1.8;
  },
  /** Tintineo de un reflejo al revelarse: opts.r = 0 común · 1 raro · 2 épico · 3 mítico (más notas, más brillo). */
  reflejo(E, t, opts = {}) {
    const g = clampN(opts.gain ?? 1, 0, 2), r = clampN(opts.r ?? 0, 0, 3), d = glassOut(E, 0);
    const base = [2093, 2349, 2794, 3136][r];
    nz(E, d, t, { type: 'highpass', f: 5000, amp: 0.07 * g, dec: 0.004 });
    const notes = [1, 1.26, 1.5, 2, 2.52].slice(0, 2 + r);
    notes.forEach((m, k) => partials(E, d, t + 0.03 + k * (0.07 - r * 0.008), base * m, GLASS.slice(0, 3), { amp: (0.055 + r * 0.008) * g, dec: 0.12 + r * 0.05, tilt: 0.55 }));
    if (r >= 2) nz(E, d, t + 0.05, { type: 'highpass', f: 7000, amp: 0.025 * g, att: 0.12, dec: 0.2, len: 0.7 });
    return 0.6 + r * 0.35;
  },
};
