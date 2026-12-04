// Partículas de la apertura de sobres en UN SOLO <canvas>: chispas, papel, estrellas, anillos y polvo que vuela al marcador.
// Sin nodos DOM por partícula. El bucle de rAF solo corre mientras haya algo que pintar. Los sprites se pre-renderizan una vez.

const TAU = Math.PI * 2;
const MAX = 900;                       // tope de partículas vivas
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

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

export function createFx(parent) {
  const cv = document.createElement('canvas');
  cv.className = 'pk-canvas';
  cv.setAttribute('aria-hidden', 'true');
  parent.append(cv);
  const ctx = cv.getContext('2d');
  let dpr = 1, raf = 0, last = 0, ts = 1, dirty = false, dead = false;
  const ps = [];            // partículas
  const rings = [];         // anillos
  const tickers = new Set();

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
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
    for (const t of tickers) t(dt, now);
    // ── física
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.age += sdt;
      if (p.age >= p.life) { if (p.cb) p.cb(p); ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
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
      for (const r of rings) {
        if (r.delay > 0) continue;
        const k = r.age / r.life, e = 1 - Math.pow(1 - k, 3);
        const rad = r.r0 + (r.r1 - r.r0) * e, a = (1 - k) * (r.alpha ?? 1);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineWidth = r.w * (1 - k * 0.7) * 2.4; ctx.strokeStyle = rgba(r.color, a * 0.22);
        ctx.beginPath(); ctx.ellipse(r.x, r.y, rad, rad * (r.sq ?? 1), 0, 0, TAU); ctx.stroke();
        ctx.lineWidth = r.w * (1 - k * 0.7) * 0.8; ctx.strokeStyle = rgba('#ffffff', a * 0.4);
        ctx.beginPath(); ctx.ellipse(r.x, r.y, rad, rad * (r.sq ?? 1), 0, 0, TAU); ctx.stroke();
        ctx.lineWidth = r.w * (1 - k * 0.7) * 0.7; ctx.strokeStyle = rgba(r.color, a);
        ctx.beginPath(); ctx.ellipse(r.x, r.y, rad, rad * (r.sq ?? 1), 0, 0, TAU); ctx.stroke();
      }
      let lastOp = '';
      for (const p of ps) {
        const k = p.age / p.life;
        let a = p.a * (k < 0.12 ? k / 0.12 : 1) * (p.fade === 'late' ? (k > 0.7 ? (1 - k) / 0.3 : 1) : 1 - k * k);
        if (a <= 0.01) continue;
        const sz = p.size * (p.grow ? 1 + (p.grow - 1) * k : 1 - k * p.shrink);
        if (sz <= 0.3) continue;
        const op = p.kind === 'paper' ? 'source-over' : 'lighter';
        if (op !== lastOp) { ctx.globalCompositeOperation = op; lastOp = op; }
        ctx.globalAlpha = Math.min(1, a);
        if (p.kind === 'paper') {
          const c = Math.cos(p.rot), s = Math.sin(p.rot);
          ctx.setTransform(dpr * c, dpr * s, -dpr * s, dpr * c, p.x * dpr, p.y * dpr);
          const flutter = Math.abs(Math.cos(p.age * p.flut + p.ph));
          ctx.fillStyle = p.color;
          ctx.fillRect(-sz / 2, -sz * 0.3 * flutter, sz, Math.max(0.6, sz * 0.6 * flutter));
        } else if (p.kind === 'star') {
          const c = Math.cos(p.rot), s = Math.sin(p.rot);
          ctx.setTransform(dpr * c, dpr * s, -dpr * s, dpr * c, p.x * dpr, p.y * dpr);
          ctx.drawImage(sprite('star', p.color), -sz / 2, -sz / 2, sz, sz);
        } else {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.drawImage(sprite(p.kind, p.color), p.x - sz / 2, p.y - sz / 2, sz, sz);
        }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    if (ps.length || rings.length || tickers.size) raf = requestAnimationFrame(frame);
  }

  function add(p) {
    if (ps.length >= MAX) ps.shift();
    ps.push(p); kick();
    return p;
  }
  const base = () => ({ kind: 'glow', color: '#ffffff', x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0.99, age: 0, life: 1, size: 8, shrink: 0.6, a: 1, rot: 0, vr: 0, flut: 18, ph: 0 });

  const api = {
    cv,
    resize,
    /** Retardo para cámara lenta: 1 = normal. */
    timeScale(v) { ts = v; },
    /** Ticker por fotograma (dt real en s, ahora). Devuelve la función que lo quita. */
    ticker(fn) { tickers.add(fn); kick(); return () => tickers.delete(fn); },

    /** Explosión de partículas. */
    burst(x, y, o = {}) {
      const { n = 20, colors = ['#fff'], speed = [60, 240], life = [0.6, 1.4], size = [3, 8], g = 160, drag = 0.985, kind = 'glow', angle = 0, spread = TAU, shrink = 0.7, a = 1, grow = 0, spin = 4, fade } = o;
      for (let i = 0; i < n; i++) {
        const ang = angle + (Math.random() - 0.5) * spread, sp = rnd(speed[0], speed[1]);
        add({ ...base(), kind: Array.isArray(kind) ? pick(kind) : kind, color: pick(colors), x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g, drag, life: rnd(life[0], life[1]), size: rnd(size[0], size[1]), shrink, a, grow, vr: rnd(-spin, spin), rot: rnd(0, TAU), ph: rnd(0, TAU), flut: rnd(10, 26), fade });
      }
    },
    /** Una partícula suelta (para emisores). */
    spark(x, y, vx, vy, o = {}) {
      add({ ...base(), x, y, vx, vy, g: o.g ?? -20, drag: o.drag ?? 0.99, life: o.life ?? 1, size: o.size ?? 6, color: o.color ?? '#fff', kind: o.kind ?? 'glow', shrink: o.shrink ?? 0.6, a: o.a ?? 1, vr: o.vr ?? 2, rot: rnd(0, TAU), ph: rnd(0, TAU), flut: rnd(10, 26), fade: o.fade });
    },
    /** Partículas que giran en órbita alrededor de un punto durante `life` s. */
    orbit(x, y, { n = 6, r = 60, colors = ['#fff'], life = 1.6, size = [5, 9], speed = 3, kind = 'star' } = {}) {
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * TAU;
        add({ ...base(), kind, color: pick(colors), x, y, ox: x, oy: y, ang, r: r * rnd(0.8, 1.15), orbit: speed * (i % 2 ? 1 : -1) * rnd(0.8, 1.2), life: life * rnd(0.85, 1.1), size: rnd(size[0], size[1]), shrink: 0.5, fade: 'late' });
      }
    },
    /** Anillo que se expande. */
    ring(x, y, { color = '#fff', r0 = 10, r1 = 200, ms = 800, w = 4, delay = 0, alpha = 1, sq = 1 } = {}) {
      rings.push({ x, y, color, r0, r1, life: ms / 1000, age: 0, w, delay: delay / 1000, alpha, sq });
      kick();
    },
    /** Polvo que vuela en curva desde (x0,y0) hasta (x1,y1); `onArrive(i)` se llama al llegar cada mota. */
    fly(x0, y0, x1, y1, { n = 12, colors = ['#e8d8a8'], ms = 1100, spread = 120, size = [4, 8], onArrive, kind = 'glow' } = {}) {
      for (let i = 0; i < n; i++) {
        const mx = (x0 + x1) / 2 + rnd(-spread, spread), my = Math.min(y0, y1) - rnd(20, spread);
        add({ ...base(), kind, color: pick(colors), fly: true, x: x0, y: y0, x0: x0 + rnd(-14, 14), y0: y0 + rnd(-14, 14), cx: mx, cy: my, x1, y1, life: (ms / 1000) * rnd(0.8, 1.25) + i * 0.025, size: rnd(size[0], size[1]), shrink: 0.35, a: 1, fade: 'late', cb: onArrive ? () => onArrive(i) : null });
      }
    },
    clear() { ps.length = 0; rings.length = 0; if (dirty) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); dirty = false; } },
    destroy() { dead = true; cancelAnimationFrame(raf); tickers.clear(); ps.length = 0; rings.length = 0; cv.remove(); },
    get count() { return ps.length; },
  };
  return api;
}
