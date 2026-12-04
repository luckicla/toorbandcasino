// Partículas de la apertura de sobres en UN SOLO <canvas>: chispas, papel, estrellas, anillos y polvo que vuela al marcador.
// Sin nodos DOM por partícula. El bucle de rAF solo corre mientras haya algo que pintar. Los sprites se pre-renderizan una vez.

import { quality } from './quality.js';

const TAU = Math.PI * 2;
const MAX = 560;                       // tope de partículas vivas (presupuesto fijo: si se llena, se reciclan las más viejas)
const DRAW_MAX = 420;                  // tope de partículas PINTADAS por fotograma (el resto sigue simulándose)
const spriteCache = new Map();

const hex = (c) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(c);
  const n = m ? parseInt(m[1], 16) : 0xffffff;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const rgba = (c, a) => { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${a})`; };

/** Sprite de brillo suave (disco radial) o estrella de 4 puntas, ya pintado en un canvas pequeño. */
function sprite(kind, color) {
  const key = kind + color;
  let c = spriteCache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  if (kind === 'glow') {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, rgba(color, 1)); g.addColorStop(0.55, rgba(color, 0.35)); g.addColorStop(1, rgba(color, 0));
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  } else if (kind === 'star') {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, rgba(color, 0.95)); g.addColorStop(1, rgba(color, 0));
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(32, 1); x.quadraticCurveTo(35, 29, 63, 32); x.quadraticCurveTo(35, 35, 32, 63); x.quadraticCurveTo(29, 35, 1, 32); x.quadraticCurveTo(29, 29, 32, 1);
    x.fill();
    x.globalAlpha = 0.7; x.beginPath(); x.arc(32, 32, 6, 0, TAU); x.fillStyle = '#fff'; x.fill();
  } else { // dot
    x.fillStyle = color; x.beginPath(); x.arc(32, 32, 28, 0, TAU); x.fill();
  }
  spriteCache.set(key, c);
  return c;
}

/**
 * Textura de rayos (cuña repetida con desvanecido radial) pre-renderizada UNA vez en un canvas pequeño y devuelta como `url(...)`.
 * Sustituye a repeating-conic-gradient + mask-image: la máscara obligaba al compositor a repintar una superficie enorme por fotograma.
 */
const texCache = new Map();
export function rayTexture({ color = '#ffe087', alpha = 0.7, from = 0, wedge = 4, period = 18, hold = 0.2, end = 1, size = 512 } = {}) {
  const key = [color, alpha, from, wedge, period, hold, end, size].join('|');
  let u = texCache.get(key);
  if (u) return u;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d'), m = size / 2;
  const g = x.createRadialGradient(m, m, 0, m, m, m);
  g.addColorStop(0, rgba(color, alpha)); g.addColorStop(Math.min(0.99, hold), rgba(color, alpha)); g.addColorStop(Math.min(1, Math.max(hold + 0.01, end)), rgba(color, 0));
  x.fillStyle = g;
  const rad = Math.PI / 180;
  x.beginPath();
  for (let a = from; a < from + 360 - 0.001; a += period) { x.moveTo(m, m); x.arc(m, m, m, (a - 90) * rad, (a + wedge - 90) * rad); x.closePath(); }
  x.fill();
  u = `url(${c.toDataURL('image/png')})`;
  texCache.set(key, u);
  return u;
}

const rnd = (a, b) => a + Math.random() * (b - a);
/** Cuántas partículas de las pedidas se crean según la calidad (Alta: todas · Media: ~40 % · Baja: ninguna). */
const scaleN = (n) => { const k = quality.fx.particles; return k >= 1 ? n : k <= 0 ? 0 : Math.max(1, Math.round(n * k)); };
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

export function createFx(parent) {
  const cv = document.createElement('canvas');
  cv.className = 'pk-canvas';
  cv.setAttribute('aria-hidden', 'true');
  parent.append(cv);
  const ctx = cv.getContext('2d');
  let dpr = 1, raf = 0, last = 0, ts = 1, dirty = false, dead = false, rr = 0;
  const ps = [];            // partículas vivas (objetos reutilizados: no se crean objetos por fotograma ni por ráfaga)
  const pool = [];          // partículas muertas listas para reciclar
  const rings = [];         // anillos (pocos)
  let tickers = [];
  const white = '#ffffff';
  const ringCol = new Map(); // color -> cadena rgb (sin crear cadenas por fotograma)
  const colorOf = (c) => { let v = ringCol.get(c); if (!v) { v = rgba(c, 1); ringCol.set(c, v); } return v; };

  function resize() {
    dpr = 1; // partículas: a 1× basta (en pantallas retina el lienzo a pantalla completa costaba 2,25× más píxeles por fotograma)
    cv.width = Math.max(1, Math.round(innerWidth * dpr));
    cv.height = Math.max(1, Math.round(innerHeight * dpr));
  }
  resize();

  function kick() { if (!raf && !dead) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  function frame(now) {
    raf = 0;
    if (dead) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const sdt = dt * ts;
    for (let i = 0; i < tickers.length; i++) tickers[i](dt, now);
    // ── física
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.age += sdt;
      if (p.age >= p.life) { const cb = p.cb; ps[i] = ps[ps.length - 1]; ps.pop(); p.cb = null; pool.push(p); if (cb) cb(); continue; }
      const k = p.age / p.life;
      if (p.fly) { // vuelo curvo hacia un destino (polvo → marcador)
        const e = k * k * (3 - 2 * k), u = 1 - e;
        p.x = u * u * p.x0 + 2 * u * e * p.cx + e * e * p.x1;
        p.y = u * u * p.y0 + 2 * u * e * p.cy + e * e * p.y1;
      } else {
        const d = Math.pow(p.drag, sdt * 60);
        p.vx *= d; p.vy = p.vy * d + p.g * sdt;
        p.x += p.vx * sdt; p.y += p.vy * sdt;
        if (p.orbit) { p.ang += p.orbit * sdt; p.x = p.ox + Math.cos(p.ang) * p.r; p.y = p.oy + Math.sin(p.ang) * p.r * 0.55; }
      }
      p.rot += p.vr * sdt;
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      if (r.delay > 0) { r.delay -= sdt; continue; }
      r.age += sdt;
      if (r.age >= r.life) { rings[i] = rings[rings.length - 1]; rings.pop(); }
    }
    // ── dibujo
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (dirty) ctx.clearRect(0, 0, cv.width, cv.height);
    dirty = ps.length > 0 || rings.length > 0;
    if (dirty) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < rings.length; i++) {
        const r = rings[i];
        if (r.delay > 0) continue;
        const k = Math.min(1, Math.max(0, r.age / r.life)), e = 1 - Math.pow(1 - k, 3);
        const rad = Math.max(0.5, r.r0 + (r.r1 - r.r0) * e), a = Math.max(0, 1 - k) * r.alpha, ry = Math.max(0.5, rad * r.sq), lw = r.w * (1 - k * 0.7);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.beginPath(); ctx.ellipse(r.x, r.y, rad, ry, 0, 0, TAU);
        // un único trazado, tres pasadas de pincel (halo, núcleo blanco, color) sin crear cadenas
        ctx.strokeStyle = r.rgb; ctx.globalAlpha = a * 0.22; ctx.lineWidth = lw * 2.4; ctx.stroke();
        ctx.strokeStyle = white; ctx.globalAlpha = a * 0.4; ctx.lineWidth = lw * 0.8; ctx.stroke();
        ctx.strokeStyle = r.rgb; ctx.globalAlpha = a; ctx.lineWidth = lw * 0.7; ctx.stroke();
      }
      let lastOp = '', drawn = 0;
      // presupuesto de dibujo: si hay más de DRAW_MAX, se pintan las más recientes (las que más se notan)
      for (let i = ps.length > DRAW_MAX ? ps.length - DRAW_MAX : 0; i < ps.length; i++) {
        const p = ps[i];
        const k = p.age / p.life;
        const a = p.a * (k < 0.12 ? k / 0.12 : 1) * (p.fade === 'late' ? (k > 0.7 ? (1 - k) / 0.3 : 1) : 1 - k * k);
        if (a <= 0.01) continue;
        const sz = p.size * (p.grow ? 1 + (p.grow - 1) * k : 1 - k * p.shrink);
        if (sz <= 0.3) continue;
        const op = p.kind === 'paper' ? 'source-over' : 'lighter';
        if (op !== lastOp) { ctx.globalCompositeOperation = op; lastOp = op; }
        ctx.globalAlpha = a > 1 ? 1 : a;
        drawn++;
        if (p.kind === 'paper') {
          const c = Math.cos(p.rot), s = Math.sin(p.rot);
          ctx.setTransform(dpr * c, dpr * s, -dpr * s, dpr * c, p.x * dpr, p.y * dpr);
          const flutter = Math.abs(Math.cos(p.age * p.flut + p.ph));
          ctx.fillStyle = p.color;
          ctx.fillRect(-sz / 2, -sz * 0.3 * flutter, sz, Math.max(0.6, sz * 0.6 * flutter));
        } else if (p.kind === 'star') {
          const c = Math.cos(p.rot), s = Math.sin(p.rot);
          ctx.setTransform(dpr * c, dpr * s, -dpr * s, dpr * c, p.x * dpr, p.y * dpr);
          ctx.drawImage(p.spr, -sz / 2, -sz / 2, sz, sz);
        } else {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.drawImage(p.spr, p.x - sz / 2, p.y - sz / 2, sz, sz);
        }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    if (ps.length || rings.length || tickers.length) raf = requestAnimationFrame(frame);
  }

  /** Partícula reciclada (o nueva si el pool está vacío). Con el presupuesto lleno se reutiliza una viva, sin crecer. */
  function take() {
    let p;
    if (ps.length >= MAX) { p = ps[rr++ % ps.length]; if (p.cb) { const cb = p.cb; p.cb = null; cb(); } }   // si llevaba polvo al marcador, se da por llegado
    else { p = pool.pop() || { cb: null, spr: null }; ps.push(p); }
    p.kind = 'glow'; p.color = '#ffffff'; p.x = p.y = p.vx = p.vy = 0; p.g = 0; p.drag = 0.99; p.age = 0; p.life = 1; p.size = 8; p.shrink = 0.6; p.a = 1;
    p.rot = p.vr = p.ph = 0; p.flut = 18; p.fade = undefined; p.grow = 0; p.fly = false; p.orbit = 0; p.cb = null;
    return p;
  }
  const done = (p) => { p.spr = p.kind === 'paper' ? null : sprite(p.kind, p.color); kick(); };

  const api = {
    cv,
    resize,
    /** Retardo para cámara lenta: 1 = normal. */
    timeScale(v) { ts = v; },
    /** Ticker por fotograma (dt real en s, ahora). Devuelve la función que lo quita. */
    ticker(fn) { tickers = tickers.concat(fn); kick(); return () => { tickers = tickers.filter((t) => t !== fn); }; },

    /** Explosión de partículas. */
    burst(x, y, o = {}) {
      const { n: n0 = 20, colors = ['#fff'], speed = [60, 240], life = [0.6, 1.4], size = [3, 8], g = 160, drag = 0.985, kind = 'glow', angle = 0, spread = TAU, shrink = 0.7, a = 1, grow = 0, spin = 4, fade } = o;
      const n = scaleN(n0);
      for (let i = 0; i < n; i++) {
        const ang = angle + (Math.random() - 0.5) * spread, sp = rnd(speed[0], speed[1]);
        const p = take();
        p.kind = Array.isArray(kind) ? pick(kind) : kind; p.color = pick(colors); p.x = x; p.y = y; p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp;
        p.g = g; p.drag = drag; p.life = rnd(life[0], life[1]); p.size = rnd(size[0], size[1]); p.shrink = shrink; p.a = a; p.grow = grow;
        p.vr = rnd(-spin, spin); p.rot = rnd(0, TAU); p.ph = rnd(0, TAU); p.flut = rnd(10, 26); p.fade = fade;
        done(p);
      }
    },
    /** Una partícula suelta (para emisores). */
    spark(x, y, vx, vy, o = {}) {
      const k = quality.fx.particles;
      if (k < 1 && Math.random() >= k) return;       // calidad Media/Baja: solo una parte de las chispas de los emisores
      const p = take();
      p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.g = o.g ?? -20; p.drag = o.drag ?? 0.99; p.life = o.life ?? 1; p.size = o.size ?? 6; p.color = o.color ?? '#fff';
      p.kind = o.kind ?? 'glow'; p.shrink = o.shrink ?? 0.6; p.a = o.a ?? 1; p.vr = o.vr ?? 2; p.rot = rnd(0, TAU); p.ph = rnd(0, TAU); p.flut = rnd(10, 26); p.fade = o.fade;
      done(p);
    },
    /** Partículas que giran en órbita alrededor de un punto durante `life` s. */
    orbit(x, y, { n: n0 = 6, r = 60, colors = ['#fff'], life = 1.6, size = [5, 9], speed = 3, kind = 'star' } = {}) {
      const n = scaleN(n0);
      for (let i = 0; i < n; i++) {
        const p = take();
        p.kind = kind; p.color = pick(colors); p.x = x; p.y = y; p.ox = x; p.oy = y; p.ang = (i / n) * TAU; p.r = r * rnd(0.8, 1.15);
        p.orbit = speed * (i % 2 ? 1 : -1) * rnd(0.8, 1.2); p.life = life * rnd(0.85, 1.1); p.size = rnd(size[0], size[1]); p.shrink = 0.5; p.fade = 'late';
        done(p);
      }
    },
    /** Anillo que se expande. */
    ring(x, y, { color = '#fff', r0 = 10, r1 = 200, ms = 800, w = 4, delay = 0, alpha = 1, sq = 1 } = {}) {
      if (rings.length >= 24 || quality.fx.particles <= 0) return;
      rings.push({ x, y, color, rgb: colorOf(color), r0, r1, life: ms / 1000, age: 0, w, delay: delay / 1000, alpha, sq });
      kick();
    },
    /** Polvo que vuela en curva desde (x0,y0) hasta (x1,y1); `onArrive(i)` se llama al llegar cada mota. */
    fly(x0, y0, x1, y1, { n = 12, colors = ['#e8d8a8'], ms = 1100, spread = 120, size = [4, 8], onArrive, kind = 'glow' } = {}) {
      const shown = scaleN(n);
      // las motas que no se dibujan (calidad baja) igualmente «llegan»: el contador de polvo del marcador no cambia
      if (onArrive) for (let i = shown; i < n; i++) setTimeout(() => onArrive(i), ms * 0.95 + i * 20);
      for (let i = 0; i < shown; i++) {
        const mx = (x0 + x1) / 2 + rnd(-spread, spread), my = Math.min(y0, y1) - rnd(20, spread);
        const p = take();
        p.kind = kind; p.color = pick(colors); p.fly = true; p.x = x0; p.y = y0; p.x0 = x0 + rnd(-14, 14); p.y0 = y0 + rnd(-14, 14); p.cx = mx; p.cy = my; p.x1 = x1; p.y1 = y1;
        p.life = (ms / 1000) * rnd(0.8, 1.25) + i * 0.025; p.size = rnd(size[0], size[1]); p.shrink = 0.35; p.a = 1; p.fade = 'late'; p.cb = onArrive ? () => onArrive(i) : null;
        done(p);
      }
    },
    clear() { for (const p of ps) { p.cb = null; pool.push(p); } ps.length = 0; rings.length = 0; if (dirty) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); dirty = false; } },
    destroy() { dead = true; cancelAnimationFrame(raf); tickers = []; ps.length = 0; pool.length = 0; rings.length = 0; cv.remove(); },
    get count() { return ps.length; },
  };
  return api;
}
