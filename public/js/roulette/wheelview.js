// La rueda 2.5D: un único <canvas> con capas cacheadas (marco/pista, rotor, brillo) y la bola con la física de
// shared/roulette-physics.js. Solo se redibuja el rotor girado, la bola y los destellos (nada de filtros animados).
import { paintBowl, paintRotor, paintGloss, paintPocketGlow, paintBall, PALETTE, FONT_STACK } from '../../shared/art/roulette/wheel.js';
import { planSpin, ballAt, wheelAngle, pocketAngle, R, TAU } from '../../shared/roulette-physics.js';
import { WHEEL_ORDER } from '../../shared/roulette.js';

const TILT = 0.6;            // inclinación de la cámara (alto/ancho del plano de la rueda)
const SIDE = 0.075;          // grosor visible del cuenco (en radios)
const ROTOR_EXTENT = 0.775;  // el rotor sólo cubre hasta este radio (el resto es marco)

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(2, Math.ceil(w)); c.height = Math.max(2, Math.ceil(h)); return c; };

/**
 * @param {HTMLElement} host contenedor (el canvas ocupa todo su ancho; la altura la da el aspecto)
 * @param {{onLaunch?:Function,onClack?:Function,onLand?:Function,onFrame?:Function}} cb
 */
export function createWheelView(host, cb = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'rl-wheel-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Rueda de la ruleta');
  host.append(canvas);
  const ctx = canvas.getContext('2d', { alpha: true });
  let W = 0, Hh = 0, dpr = 1, Rpx = 0, cx = 0, cy = 0;
  let base = null, rotor = null, gloss = null, dirty = true;
  let plan = null, offset = 0, parked = null, destroyed = false, raf = 0, landedKey = '', launchedKey = '', lastT = -1;
  let glowFrom = 0, sparks = [], visible = true, fontOk = false, lastFrame = 0, slow = 0;
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function layout() {
    const r = host.getBoundingClientRect();
    W = Math.max(160, Math.round(r.width)); 
    Rpx = (W / 2) * 0.985;
    Hh = Math.round(Rpx * (2 * TILT + SIDE * 1.15) + 6);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = W + 'px'; canvas.style.height = Hh + 'px';
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(Hh * dpr);
    cx = W / 2; cy = 3 + Rpx * TILT;
    dirty = true;
  }

  function bake() {
    dirty = false;
    // base: sombra en el suelo + costado del cuenco + cuenco aplastado
    base = mk(W * dpr, Hh * dpr);
    const b = base.getContext('2d');
    b.scale(dpr, dpr);
    // sombra proyectada
    b.save(); b.translate(cx, cy + Rpx * SIDE + Rpx * 0.02); b.scale(1, TILT);
    const sh = b.createRadialGradient(0, 0, Rpx * 0.7, 0, 0, Rpx * 1.08);
    sh.addColorStop(0, 'rgba(0,0,0,.62)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    b.fillStyle = sh; b.beginPath(); b.arc(0, 0, Rpx * 1.08, 0, TAU); b.fill(); b.restore();
    // costado (cilindro): elipse desplazada + rectángulo + degradado horizontal
    const sideG = b.createLinearGradient(cx - Rpx, 0, cx + Rpx, 0);
    sideG.addColorStop(0, '#0a050d'); sideG.addColorStop(0.25, '#3a1d3f'); sideG.addColorStop(0.5, '#4f2a55'); sideG.addColorStop(0.8, '#1f0f24'); sideG.addColorStop(1, '#07030a');
    b.fillStyle = sideG;
    b.beginPath();
    b.ellipse(cx, cy + Rpx * SIDE, Rpx, Rpx * TILT, 0, 0, Math.PI);
    b.lineTo(cx - Rpx, cy); b.ellipse(cx, cy, Rpx, Rpx * TILT, 0, Math.PI, 0, true); b.closePath(); b.fill();
    b.save(); b.beginPath(); b.ellipse(cx, cy + Rpx * SIDE, Rpx, Rpx * TILT, 0, 0, Math.PI); b.lineWidth = 2; b.strokeStyle = PALETTE.goldLo; b.stroke(); b.restore();
    // aro dorado inferior del costado
    b.save(); b.beginPath(); b.ellipse(cx, cy + Rpx * SIDE * 0.55, Rpx * 0.998, Rpx * TILT * 0.998, 0, 0.04, Math.PI - 0.04); b.lineWidth = Math.max(1, Rpx * 0.008); b.strokeStyle = 'rgba(243,220,154,.45)'; b.stroke(); b.restore();
    // cuenco
    b.save(); b.translate(cx, cy); b.scale(Rpx, Rpx * TILT);
    paintBowl(b);
    b.restore();

    // rotor (sin aplastar: se aplasta al dibujarlo girado)
    const S = Math.ceil(2 * ROTOR_EXTENT * Rpx * dpr);
    rotor = mk(S, S);
    const r = rotor.getContext('2d');
    r.translate(S / 2, S / 2); r.scale(S / (2 * ROTOR_EXTENT), S / (2 * ROTOR_EXTENT));
    paintRotor(r, { px: S });

    // brillo
    gloss = mk(W * dpr, Hh * dpr);
    const g = gloss.getContext('2d');
    g.scale(dpr, dpr); g.translate(cx, cy); g.scale(Rpx, Rpx * TILT);
    paintGloss(g);
  }

  function ensureFont() {
    if (fontOk || !document.fonts?.load) { fontOk = true; return; }
    fontOk = true;
    Promise.race([document.fonts.load("700 24px 'Cinzel'"), new Promise((r) => setTimeout(r, 1500))]).then(() => { dirty = true; }).catch(() => {});
  }

  function ballPos(b) {
    const x = cx + Rpx * b.r * Math.sin(b.angle);
    const y = cy - Rpx * b.r * Math.cos(b.angle) * TILT;
    return [x, y - Rpx * b.z * 0.62, x, y];
  }

  function frame(ts) {
    raf = 0;
    if (destroyed) return;
    if (!visible || document.hidden) { schedule(); return; }
    // si el equipo va justo, el rotor se redibuja a 30 fps
    const dt = ts - lastFrame; lastFrame = ts;
    slow = dt > 34 ? Math.min(slow + 1, 30) : Math.max(0, slow - 1);
    if (dirty) bake();
    const now = Date.now() + offset;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, Hh);
    ctx.drawImage(base, 0, 0, W, Hh);

    const wa = wheelAngle(now);
    // rotor
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, TILT); ctx.rotate(wa);
    const rs = 2 * ROTOR_EXTENT * Rpx;
    ctx.drawImage(rotor, -rs / 2, -rs / 2, rs, rs);
    // resplandor de la casilla ganadora
    let ball = null, t = -1;
    if (plan) {
      t = now - plan.startedAt;
      ball = ballAt(plan, Math.max(0, t));
      if (t >= plan.land) {
        const e = (t - plan.land) / 1000;
        const pulse = 0.55 + 0.45 * Math.sin(e * 5.2);
        const idx = WHEEL_ORDER.indexOf(plan.number);
        if (idx >= 0) paintPocketGlow(ctx, idx, Math.min(1, e * 4) * (e < 5 ? pulse : 0.65));
      }
    }
    ctx.restore();
    ctx.drawImage(gloss, 0, 0, W, Hh);

    // bola
    if (plan && t >= 0) {
      const key = plan.seed + ':' + plan.startedAt;
      if (launchedKey !== key) { launchedKey = key; try { cb.onLaunch?.({ late: t > 700, t }); } catch (e) { console.error(e); } lastT = Math.max(-1, t - 1); }
      // choques desde el fotograma anterior
      for (const c of plan.clacks) if (c.t > lastT && c.t <= t && t - c.t < 600) { try { cb.onClack?.(c); } catch (e) { console.error(e); } }
      lastT = t;
      if (t >= plan.land && landedKey !== key) {
        landedKey = key; glowFrom = now;
        try { cb.onLand?.({ number: plan.number, late: t - plan.land > 900 }); } catch (e) { console.error(e); }
        if (!reduce && t - plan.land < 900) {
          const [bx, by] = ballPos(ball);
          sparks = Array.from({ length: 20 }, (_, i) => ({ x: bx, y: by, a: (i / 20) * TAU + Math.random() * 0.3, v: 40 + Math.random() * 90, life: 600 + Math.random() * 500, t0: now }));
        }
      }
    }
    if (ball) drawBall(ball, plan, t);
    else if (parked != null) {
      const idx = WHEEL_ORDER.indexOf(parked);
      if (idx >= 0) drawBall({ angle: wa + pocketAngle(parked), r: R.pocket, z: 0, speed: 0, phase: 'rest' }, null, 0);
    }
    if (sparks.length) drawSparks(now);
    try { cb.onFrame?.(ball, t); } catch { /* */ }
    schedule();
  }

  function drawBall(b, pl, t) {
    const [bx, by, sx, sy] = ballPos(b);
    const br = Rpx * 0.037 * (1 + b.z * 0.9);
    // estela mientras corre (sólo con velocidad)
    const sp = Math.abs(b.speed);
    if (pl && sp > 4.5 && b.phase !== 'rest' && !reduce) {
      const n = slow > 10 ? 5 : 11;
      for (let i = n; i >= 1; i--) {
        const g = ballAt(pl, Math.max(0, t - i * 9));
        const [gx, gy] = ballPos(g);
        ctx.globalAlpha = 0.3 * (1 - i / (n + 1)) * Math.min(1, (sp - 4.5) / 5);
        ctx.fillStyle = '#fff6dc';
        ctx.beginPath(); ctx.arc(gx, gy, br * (1 - i * 0.08), 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // sombra sobre la superficie
    ctx.save();
    ctx.globalAlpha = Math.max(0.12, 0.5 - b.z * 2.2);
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(sx + br * 0.4, sy + br * 0.35, br * (1 + b.z * 1.6), br * TILT * (1 + b.z * 1.6), 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.translate(bx, by); ctx.scale(1, 1);
    paintBall(ctx, br);
    ctx.restore();
  }

  function drawSparks(now) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    sparks = sparks.filter((s) => now - s.t0 < s.life);
    for (const s of sparks) {
      const u = (now - s.t0) / s.life;
      const d = s.v * u * (2 - u) * (Rpx / 300);
      ctx.globalAlpha = (1 - u) * 0.9;
      ctx.fillStyle = u < 0.5 ? '#fff0b0' : '#e0a948';
      ctx.beginPath(); ctx.arc(s.x + Math.sin(s.a) * d, s.y - Math.cos(s.a) * d * 0.7 + u * u * 26, 2.2 * (1 - u) + 0.6, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function schedule() { if (!raf && !destroyed) raf = requestAnimationFrame(frame); }

  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { if (destroyed) return; const w = Math.round(host.getBoundingClientRect().width); if (w && Math.abs(w - W) > 1) layout(); }) : null;
  ro?.observe(host);
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); if (visible) schedule(); }) : null;
  io?.observe(host);
  layout(); ensureFont(); schedule();

  return {
    canvas,
    /** Fija el giro actual (de la vista del servidor) y el desfase de reloj. `spin` = { seed, number, ms, startedAt }. */
    setSpin(spin, serverOffsetMs) {
      if (Number.isFinite(serverOffsetMs)) offset = serverOffsetMs;
      if (!spin) { plan = null; return; }
      if (plan && plan.seed === spin.seed && plan.startedAt === spin.startedAt) return;
      plan = planSpin(spin);
    },
    setOffset(ms) { if (Number.isFinite(ms)) offset = ms; },
    /** Bola aparcada en esta casilla (último resultado) mientras no haya giro. */
    setParked(n) { parked = Number.isInteger(n) ? n : null; },
    clearSpin() { plan = null; },
    get plan() { return plan; },
    get size() { return { W, H: Hh }; },
    destroy() { destroyed = true; if (raf) cancelAnimationFrame(raf); ro?.disconnect(); io?.disconnect(); canvas.remove(); },
  };
}

export { TILT, FONT_STACK };
