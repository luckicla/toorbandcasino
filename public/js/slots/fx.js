// Cascada de monedas, chispas y confeti de «El Oráculo» sobre UN canvas (coordenadas del escenario). Las monedas son sprites
// pre-dibujados (12 fotogramas de giro) que se copian con drawImage: sin filtros ni sombras por partícula. El bucle rAF se detiene
// cuando no queda ninguna partícula viva.
import { quality } from '../quality.js';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

function coinFrames(size) {
  const frames = [];
  const N = 12;
  for (let f = 0; f < N; f++) {
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    const g = c.getContext('2d');
    const k = Math.abs(Math.cos((f / N) * Math.PI));              // anchura aparente al girar
    const w = Math.max(size * 0.12, size * 0.92 * k), cx = size / 2, cy = size / 2, r = size * 0.46;
    g.save(); g.translate(cx, cy); g.scale(w / (r * 2), 1);
    const gr = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
    gr.addColorStop(0, '#fff6c8'); gr.addColorStop(0.45, '#f1c33f'); gr.addColorStop(1, '#a8741a');
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = gr; g.fill();
    g.lineWidth = Math.max(1, size * 0.07); g.strokeStyle = '#6a430a'; g.stroke();
    g.beginPath(); g.arc(0, 0, r * 0.68, 0, TAU); g.lineWidth = Math.max(1, size * 0.045); g.strokeStyle = 'rgba(106,67,10,.75)'; g.stroke();
    if (k > 0.45) {                                                  // estrella grabada
      g.beginPath();
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, rr = i % 2 ? r * 0.2 : r * 0.46; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      g.closePath(); g.fillStyle = 'rgba(122,82,20,.85)'; g.fill();
    }
    g.restore();
    frames.push(c);
  }
  return frames;
}
function starSprite(size, color) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.translate(size / 2, size / 2);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, size / 2);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, size / 2, 0, TAU); g.fill();
  g.fillStyle = '#fff'; g.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = i % 2 ? size * 0.07 : size * 0.46; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); g.globalAlpha = 0.9; g.fill();
  return c;
}

export function createFx(canvas, { W, H }) {
  const ctx = canvas.getContext('2d');
  let ratio = 1, coin = null, spark = null;
  const parts = [];
  let raf = 0, last = 0, floorY = H - 40;
  const MAX = 900;

  function resize(r) {
    ratio = Math.min(2, Math.max(0.6, r));
    canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    coin = coinFrames(Math.round(40 * ratio));
    spark = { gold: starSprite(Math.round(36 * ratio), '#ffd36a'), pink: starSprite(Math.round(36 * ratio), '#ff9ec0'), teal: starSprite(Math.round(36 * ratio), '#5fe0d0'), white: starSprite(Math.round(36 * ratio), '#ffffff') };
  }
  const add = (p) => { if (parts.length >= MAX) parts.shift(); parts.push(p); if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };

  function frame(ts) {
    raf = 0;
    const t = ts / 1000, dt = Math.min(0.04, last ? t - last : 0.016); last = t;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.age += dt;
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.kind === 'coin') {
        if (p.y > p.floor && p.vy > 0) { p.y = p.floor; p.vy *= -0.42; p.vx *= 0.7; p.bounces++; if (p.bounces > 2 || Math.abs(p.vy) < 60) { p.vy = 0; p.g = 0; p.vx *= 0.5; p.dead = p.dead ?? p.age + 0.5; } }
        if (p.x < 10 || p.x > W - 10) p.vx *= -0.6;
      }
      const life = p.dead != null ? 1 - (p.age - p.dead) / 0.6 : p.life ? 1 - p.age / p.life : 1;
      if (life <= 0 || p.y > H + 80) { parts.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, life * 1.4);
      if (p.kind === 'coin') {
        const f = Math.floor(((p.rot / TAU) % 1 + 1) % 1 * coin.length);
        const s = p.size * ratio;
        ctx.drawImage(coin[f], (p.x * ratio) - s / 2, (p.y * ratio) - s / 2, s, s);
      } else {
        const sp = spark[p.color] || spark.gold, s = p.size * ratio * (p.shrink ? Math.max(0.2, life) : 1);
        ctx.globalAlpha = Math.min(1, life * 1.6) * (p.twinkle ? 0.55 + 0.45 * Math.sin(p.age * 18 + p.rot) : 1);
        ctx.drawImage(sp, (p.x * ratio) - s / 2, (p.y * ratio) - s / 2, s, s);
      }
    }
    ctx.globalAlpha = 1;
    if (parts.length) raf = requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  const coinP = (x, y, vx, vy, delay = 0, size = rnd(26, 40)) => add({ kind: 'coin', x, y, vx, vy, g: 1500, rot: rnd(0, TAU), vr: rnd(7, 16) * (Math.random() < 0.5 ? -1 : 1), size, age: 0, delay, bounces: 0, floor: floorY - rnd(0, 26) });
  const sparkP = (x, y, vx, vy, o = {}) => add({ kind: 'spark', x, y, vx, vy, g: o.g ?? 260, rot: rnd(0, 6), vr: 0, size: o.size ?? rnd(10, 26), age: 0, delay: o.delay ?? 0, life: o.life ?? rnd(0.7, 1.4), color: o.color || 'gold', twinkle: true, shrink: true });

  return {
    resize,
    setFloor(y) { floorY = y; },
    /** Fuente de monedas: n monedas lanzadas hacia arriba desde (x,y) con abanico, repartidas en `span` segundos. */
    fountain(x, y, n, { span = 1.2, power = 1, spread = 520 } = {}) {
      n = quality.coins(n);
      for (let i = 0; i < n; i++) coinP(x + rnd(-30, 30), y, rnd(-spread, spread) * power * 0.7, -rnd(700, 1250) * power, (i / n) * span);
    },
    /** Lluvia de monedas desde arriba. */
    rain(n, { span = 1.6, x0 = 60, x1 = W - 60 } = {}) { n = quality.coins(n); for (let i = 0; i < n; i++) coinP(rnd(x0, x1), rnd(-80, -10), rnd(-80, 80), rnd(40, 240), (i / n) * span); },
    /** Chispas (polvo de oro) en un punto. */
    burst(x, y, n = 18, { color = 'gold', speed = 300, g = 280 } = {}) { n = quality.particles(n); for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(0.25, 1) * speed; sparkP(x, y, Math.cos(a) * v, Math.sin(a) * v - 60, { color, g }); } },
    /** Confeti de estrellas desde los lados. */
    stars(n, colors = ['gold', 'pink', 'teal', 'white']) { n = quality.particles(n); for (let i = 0; i < n; i++) { const left = i % 2 === 0; sparkP(left ? -10 : W + 10, rnd(H * 0.35, H * 0.8), (left ? 1 : -1) * rnd(300, 900), -rnd(250, 800), { color: colors[i % colors.length], g: 520, life: rnd(1.2, 2.2), size: rnd(14, 32), delay: rnd(0, 0.9) }); } },
    /** Rastro en un punto (para la bola de la palanca, símbolos). */
    glint(x, y, color = 'white') { if (quality.fx.particles <= 0) return; sparkP(x, y, rnd(-30, 30), rnd(-60, -10), { color, size: rnd(18, 30), life: 0.5, g: 0 }); },
    clear() { parts.length = 0; },
    get busy() { return parts.length > 0; },
    destroy() { cancelAnimationFrame(raf); raf = 0; parts.length = 0; },
  };
}
