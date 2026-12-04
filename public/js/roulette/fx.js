// Celebraciones de la mesa: un único <canvas> superpuesto con monedas y chispas (solo mientras hay partículas).
// Nada de filtros ni DOM por partícula. Respeta «reducir movimiento».
import { quality } from '../quality.js';

const TAU = Math.PI * 2;

export function createFx(host) {
  const canvas = document.createElement('canvas');
  canvas.className = 'rl-fx';
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, parts = [], raf = 0, last = 0, destroyed = false;
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function size() {
    const r = host.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  }
  size();
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(size) : null;
  ro?.observe(host);

  function loop(ts) {
    raf = 0;
    if (destroyed) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    parts = parts.filter((p) => p.life > 0 && p.y < H + 40);
    for (const p of parts) {
      p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      const a = Math.min(1, p.life / p.fade);
      ctx.globalAlpha = a;
      if (p.kind === 'coin') {
        // moneda que gira: elipse que se achata con el giro
        const sx = Math.abs(Math.cos(p.rot));
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.tilt);
        ctx.scale(Math.max(0.12, sx), 1);
        const g = ctx.createRadialGradient(-p.r * 0.3, -p.r * 0.3, 1, 0, 0, p.r);
        g.addColorStop(0, '#fff3c0'); g.addColorStop(0.5, '#e8c56d'); g.addColorStop(1, '#8a6a2a');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, p.r, 0, TAU); ctx.fill();
        ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(60,40,8,.7)'; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, p.r * 0.58, 0, TAU); ctx.strokeStyle = 'rgba(255,240,180,.5)'; ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (parts.length) raf = requestAnimationFrame(loop);
    else ctx.clearRect(0, 0, W, H);
  }
  const kick = () => { if (!raf && !destroyed) { last = performance.now(); raf = requestAnimationFrame(loop); } };

  /** Lluvia de monedas y chispas. level 1..3; (x, y) en píxeles del contenedor (por defecto, arriba al centro). */
  function celebrate(level = 1, x = W / 2, y = H * 0.32) {
    if (reduce) return;
    const nCoins = quality.coins([0, 14, 34, 70][level] || 14), nSparks = quality.particles([0, 24, 60, 130][level] || 24);   // calidad gráfica: menos partículas en Media/Baja
    const spread = level >= 3 ? 1.0 : 0.7;
    for (let i = 0; i < nCoins; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * TAU * 0.5 * spread, v = 260 + Math.random() * (260 + level * 90);
      parts.push({ kind: 'coin', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 900, r: 7 + Math.random() * 4 + level, rot: Math.random() * TAU, vr: 6 + Math.random() * 10, tilt: (Math.random() - 0.5) * 0.8, life: 1.7 + Math.random() * 0.9, fade: 0.4 });
    }
    for (let i = 0; i < nSparks; i++) {
      const a = Math.random() * TAU, v = 80 + Math.random() * (220 + level * 120);
      parts.push({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, g: 260, r: 1.2 + Math.random() * 2, rot: 0, vr: 0, color: Math.random() < 0.5 ? '#fff0b0' : Math.random() < 0.5 ? '#e8c56d' : '#c42b38', life: 0.8 + Math.random() * 0.9, fade: 0.4 });
    }
    if (parts.length > 360) parts.splice(0, parts.length - 360);
    kick();
  }
  return { celebrate, destroy() { destroyed = true; if (raf) cancelAnimationFrame(raf); ro?.disconnect(); canvas.remove(); }, canvas };
}
