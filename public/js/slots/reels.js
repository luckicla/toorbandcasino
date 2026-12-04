// Rodillos cilíndricos de «El Oráculo» sobre UN solo <canvas> (más otro de resaltado encima).
// Física: cada rodillo es un cilindro (proyección y = R·sin θ, altura × cos θ), arranca con un tirón hacia atrás, acelera, gira a
// velocidad constante con desenfoque de movimiento (sprites ya desenfocados, fundidos según la velocidad: SIN filtros),
// frena con una curva suave, se pasa un poco y vuelve con un muelle amortiguado. Los tiempos de parada son FIJOS (los marca el
// llamador): el resultado ya viene decidido por el servidor y aquí solo se anima. El bucle rAF se detiene cuando todo está quieto.
import { STRIPS, SYMBOL, REEL_LEN, REELS, ROWS } from '../../shared/slots.js';

const TWO_PI = Math.PI * 2;
const mod = (a, n) => ((a % n) + n) % n;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const easeInQuad = (u) => u * u;

export const PHI = 0.6;                        // ángulo por casilla (rad): curvatura del cilindro
const V_FULL = 26;                             // casillas por segundo a toda velocidad
const V_TEASE = 7;                             // velocidad de un rodillo en «anticipación»
const T_START = 0.3;                           // tirón + aceleración
const T_BRAKE = 0.5;                           // frenada

/** Carga una imagen (blob/url) y la decodifica. */
const loadImg = (src) => new Promise((res) => { const i = new Image(); i.decoding = 'async'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

export function createReels({ canvas, over, cellW, cellH, gap, symSize, imgs, onStop, onFrame }) {
  const W = REELS * cellW + (REELS - 1) * gap, H = ROWS * cellH;
  const ctx = canvas.getContext('2d', { alpha: true });
  const octx = over.getContext('2d', { alpha: true });
  let ratio = 1;
  const sprites = {};                          // código → { sharp, blur } (canvas)
  let shade = null;
  const R = cellH / Math.sin(PHI);

  const reels = Array.from({ length: REELS }, (_, i) => ({
    i, x: i * (cellW + gap), pos: Math.floor(Math.random() * REEL_LEN), vel: 0, mode: 'idle', t0: 0, tStop: 0, tBrake: 0, target: 0, p0: 0, v0: 0, settleAt: 0, tease: false, teaseK: 0, wasMoving: false, glow: 0,
  }));

  /* ───────── sprites ───────── */
  function buildSprites() {
    const S = Math.round(symSize * ratio);
    for (const [code, id] of Object.entries(SYMBOL)) {
      const img = imgs[id];
      const sharp = document.createElement('canvas'); sharp.width = S; sharp.height = S;
      if (img) sharp.getContext('2d').drawImage(img, 0, 0, S, S);
      // desenfoque vertical por acumulación: 13 copias desplazadas, sin ctx.filter
      const blur = document.createElement('canvas'); blur.width = S; blur.height = Math.round(S * 1.7);
      const b = blur.getContext('2d'); const off = (blur.height - S) / 2, span = S * 0.34;
      b.globalAlpha = 0.16;
      for (let k = -6; k <= 6; k++) b.drawImage(sharp, 0, off + (k / 6) * span);
      b.globalAlpha = 0.28; b.drawImage(sharp, 0, off);
      sprites[code] = { sharp, blur, off };
    }
    // sombreado cilíndrico (una vez por rodillo): oscurece arriba y abajo y deja un brillo central suave
    shade = document.createElement('canvas'); shade.width = Math.round(cellW * ratio); shade.height = Math.round(H * ratio);
    const s = shade.getContext('2d');
    const g = s.createLinearGradient(0, 0, 0, shade.height);
    g.addColorStop(0, 'rgba(6,3,12,.8)'); g.addColorStop(0.1, 'rgba(6,3,12,.42)'); g.addColorStop(0.22, 'rgba(6,3,12,.12)'); g.addColorStop(0.34, 'rgba(6,3,12,.02)');
    g.addColorStop(0.5, 'rgba(255,240,200,.0)'); g.addColorStop(0.66, 'rgba(6,3,12,.02)'); g.addColorStop(0.78, 'rgba(6,3,12,.12)'); g.addColorStop(0.9, 'rgba(6,3,12,.42)'); g.addColorStop(1, 'rgba(6,3,12,.82)');
    s.fillStyle = g; s.fillRect(0, 0, shade.width, shade.height);
    // brillo especular vertical en el cilindro
    const sp = s.createLinearGradient(0, 0, shade.width, 0);
    sp.addColorStop(0, 'rgba(0,0,0,.28)'); sp.addColorStop(0.16, 'rgba(255,255,255,.0)'); sp.addColorStop(0.3, 'rgba(255,248,225,.07)'); sp.addColorStop(0.42, 'rgba(255,255,255,0)'); sp.addColorStop(1, 'rgba(0,0,0,.3)');
    s.fillStyle = sp; s.fillRect(0, 0, shade.width, shade.height);
  }

  function resize(newRatio) {
    ratio = clamp(newRatio, 0.5, 2.5);
    for (const c of [canvas, over]) { c.width = Math.round(W * ratio); c.height = Math.round(H * ratio); c.style.width = W + 'px'; c.style.height = H + 'px'; }
    buildSprites();
    draw(true);
  }

  /* ───────── dibujo ───────── */
  function drawReel(r) {
    const x = r.x * ratio, w = cellW * ratio, hh = H * ratio, cx = x + w / 2, cy = hh / 2;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, 0, w, hh); ctx.clip();
    // fondo del rodillo (pergamino oscuro con viñeta)
    const bg = ctx.createLinearGradient(0, 0, 0, hh); bg.addColorStop(0, '#0b0714'); bg.addColorStop(0.5, '#1d1230'); bg.addColorStop(1, '#0b0714');
    ctx.fillStyle = bg; ctx.fillRect(x, 0, w, hh);
    const speed = Math.abs(r.vel);                      // casillas/s
    const blurK = clamp((speed - 5) / 14, 0, 1);
    const Rr = R * ratio, S = symSize * ratio;
    // la casilla central (fila 1) está en pos+1: d = (índice − (pos+1))
    const base = Math.floor(r.pos);
    for (let k = -3; k <= 4; k++) {
      const idx = base + k;
      const d = idx - (r.pos + 1);
      const th = d * PHI;
      if (Math.abs(th) > 1.38) continue;
      const code = STRIPS[r.i][mod(idx, REEL_LEN)];
      const sp = sprites[code]; if (!sp) continue;
      const cos = Math.cos(th), y = cy + Rr * Math.sin(th);
      const hgt = S * cos;
      const dw = S * (0.985 - 0.06 * th * th);
      const alpha = clamp(1.25 - 0.55 * th * th, 0.4, 1);
      if (blurK < 0.98) { ctx.globalAlpha = alpha * (1 - blurK * 0.92); ctx.drawImage(sp.sharp, cx - dw / 2, y - hgt / 2, dw, hgt); }
      if (blurK > 0.02) {
        ctx.globalAlpha = alpha * Math.min(1, blurK * 1.2);
        const bh = sp.blur.height / sp.blur.width * dw * cos * (1 + blurK * 0.35);
        ctx.drawImage(sp.blur, cx - dw / 2, y - bh / 2, dw, bh);
      }
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(shade, x, 0);
    if (r.glow > 0.01) {                              // halo de anticipación (solo alpha)
      const g = ctx.createRadialGradient(cx, cy, w * 0.1, cx, cy, w * 0.75);
      g.addColorStop(0, `rgba(255,214,120,${0.0})`); g.addColorStop(1, `rgba(255,190,70,${0.34 * r.glow})`);
      ctx.fillStyle = g; ctx.fillRect(x, 0, w, hh);
    }
    ctx.restore();
  }
  function draw(force) { ctx.clearRect(0, 0, canvas.width, canvas.height); for (const r of reels) drawReel(r); void force; }

  /* ───────── física ───────── */
  const startAt = (r, t, delay) => { r.mode = 'start'; r.t0 = t + delay; r.p0 = r.pos; r.vel = 0; r.tease = false; r.teaseAt = 0; r.plan = null; r.target = null; r.tStop = 0; };
  /** Plan de velocidad (segmentos lineales [ta, tb, va, vb]) desde el instante t hasta la parada: la posición es EXACTA y continua. */
  function makePlan(r, t) {
    const segs = [];
    const tease = !!r.teaseAt && r.teaseAt < r.tStop - 0.7;
    const brake = tease ? 0.46 : T_BRAKE;
    const tb = Math.max(t, r.tStop - brake);
    let tt = t, v = r.vel > 1 ? r.vel : V_FULL;
    if (tease) {
      const ta = Math.max(t, r.teaseAt);
      if (ta > tt) { segs.push([tt, ta, v, v]); tt = ta; }
      const te = Math.min(tb, tt + 0.38);
      segs.push([tt, te, v, V_TEASE]); tt = te; v = V_TEASE;
    }
    if (tb > tt) segs.push([tt, tb, v, v]);
    const vb = segs.length ? segs[segs.length - 1][3] : v;
    segs.push([tb, Math.max(tb + 0.05, r.tStop), vb, 0]);
    r.plan = segs; r.over = tease ? 0.1 : 0.17;
  }
  const segVel = (g, t) => g[2] + (g[3] - g[2]) * clamp((t - g[0]) / (g[1] - g[0] || 1), 0, 1);
  const remaining = (plan, t) => { let d = 0; for (const g of plan) { const a = Math.max(t, g[0]), b = g[1]; if (b <= a) continue; const va = segVel(g, a), vb = g[3]; d += (va + vb) * 0.5 * (b - a); } return d; };
  function step(r, now, dt) {
    switch (r.mode) {
      case 'start': {
        const e = now - r.t0;
        if (e < 0) break;
        if (e < 0.12) { r.pos = r.p0 + 0.32 * Math.sin((e / 0.12) * Math.PI * 0.5); r.vel = -2; break; }       // tirón hacia atrás
        const u = clamp((e - 0.12) / (T_START - 0.12), 0, 1);
        r.vel = V_FULL * easeInQuad(u);
        r.pos = mod(r.pos - r.vel * dt, REEL_LEN);
        if (u >= 1) { r.mode = 'spin'; r.vel = V_FULL; }
        break;
      }
      case 'spin': {
        if (r.tStop && r.target !== null && !r.plan) makePlan(r, now);
        if (!r.plan) { r.vel = V_FULL; r.pos = mod(r.pos - r.vel * dt, REEL_LEN); break; }
        const last = r.plan[r.plan.length - 1];
        if (now >= last[1]) { r.mode = 'settle'; r.settleAt = now; r.vel = 0; r.pos = mod(r.target + r.over, REEL_LEN); break; }
        const g = r.plan.find((q) => now < q[1]) || last;
        r.vel = segVel(g, now);
        r.pos = mod(r.target + r.over + remaining(r.plan, now), REEL_LEN);
        break;
      }
      case 'settle': {
        const e = now - r.settleAt;
        const k = Math.exp(-7.5 * e) * Math.cos(20 * e);
        r.pos = mod(r.target + r.over * k, REEL_LEN);
        r.vel = 0;
        if (e > 0.34) { r.pos = r.target; r.mode = 'idle'; r.tease = false; r.teaseAt = 0; r.plan = null; onStop?.(r.i); }
        break;
      }
      default: break;
    }
  }

  /* ───────── resaltados (canvas superior) ───────── */
  let hl = null;                                  // { cells:[[r,k]], wheels:[[r,k]], lines:[{cells:[[r,row]], color}] , t0 }
  const cellRect = (r, k) => ({ x: (r * (cellW + gap)) * ratio, y: k * cellH * ratio, w: cellW * ratio, h: cellH * ratio });
  function drawOverlay(now) {
    octx.clearRect(0, 0, over.width, over.height);
    if (!hl) return;
    const e = now - hl.t0, pulse = 0.5 + 0.5 * Math.sin(e * 5.2);
    const S = symSize * ratio;
    if (hl.dim) {                                  // atenuar lo que no gana
      octx.fillStyle = `rgba(4,2,10,${Math.min(0.62, e * 2.2) * 0.62})`;
      for (let r = 0; r < REELS; r++) for (let k = 0; k < ROWS; k++) if (!hl.mark.has(r * 3 + k)) { const c = cellRect(r, k); octx.fillRect(c.x, c.y, c.w, c.h); }
    }
    const cur = hl.lines.length ? hl.lines[Math.floor(e / hl.period) % hl.lines.length] : null;
    const show = hl.all ? hl.cells : cur ? cur.cells : [];
    // línea activa
    if (cur && !hl.all) {
      octx.save(); octx.lineJoin = 'round'; octx.lineCap = 'round';
      const pts = cur.cells.map(([r, k]) => { const c = cellRect(r, k); return [c.x + c.w / 2, c.y + c.h / 2]; });
      const ext = [[pts[0][0] - cellW * ratio * 0.5, pts[0][1]], ...pts];
      octx.beginPath(); ext.forEach(([x, y], i) => (i ? octx.lineTo(x, y) : octx.moveTo(x, y)));
      octx.strokeStyle = 'rgba(0,0,0,.55)'; octx.lineWidth = 9 * ratio; octx.stroke();
      octx.strokeStyle = cur.color || '#ffd36a'; octx.lineWidth = 4.4 * ratio; octx.globalAlpha = 0.7 + 0.3 * pulse; octx.stroke();
      octx.strokeStyle = '#fff'; octx.lineWidth = 1.4 * ratio; octx.globalAlpha = 0.8; octx.stroke();
      octx.restore();
    }
    for (const [r, k] of show) drawWinCell(r, k, cur?.color || '#ffd36a', pulse, S, e);
    for (const [r, k] of hl.wheels) drawWinCell(r, k, '#5fe0d0', pulse, S, e, true);
  }
  function drawWinCell(r, k, color, pulse, S, e, wheel) {
    const c = cellRect(r, k), cx = c.x + c.w / 2, cy = c.y + c.h / 2;
    octx.save();
    const sc = 1 + 0.045 * pulse + (wheel ? 0.03 : 0);
    const sp = sprites[hl.codeAt(r, k)];
    if (sp) { octx.globalAlpha = 1; octx.drawImage(sp.sharp, cx - (S * sc) / 2, cy - (S * sc) / 2, S * sc, S * sc); }
    octx.strokeStyle = color; octx.lineWidth = 3.2 * ratio; octx.globalAlpha = 0.55 + 0.45 * pulse;
    const pad = (cellW - symSize) / 2 * ratio + 1.5 * ratio, rr = 16 * ratio;
    roundRect(octx, c.x + pad, c.y + (cellH - symSize) / 2 * ratio + 1.5 * ratio, c.w - 2 * pad, S - 3 * ratio, rr); octx.stroke();
    octx.globalAlpha = 0.18 + 0.2 * pulse; octx.fillStyle = color; octx.fill();
    octx.restore();
    void e;
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  /** Resalta las ganancias. wins: [{cells, sym, count}], wheelCells: [[r,k]]. mode: 'cycle' (una línea cada vez) | 'all'. */
  function highlight({ wins = [], wheelCells = [], grid, mode = 'cycle', period = 0.95, dim = true }) {
    const mark = new Set(); const cells = [];
    const palette = ['#ffd36a', '#ff9ec0', '#8ee0ff', '#b6ff9a', '#ffb070'];
    const lines = wins.map((w, i) => { for (const [r, k] of w.cells) { mark.add(r * 3 + k); } return { cells: w.cells, color: palette[i % palette.length] }; });
    for (const l of lines) for (const c of l.cells) if (!cells.some((q) => q[0] === c[0] && q[1] === c[1])) cells.push(c);
    for (const [r, k] of wheelCells) mark.add(r * 3 + k);
    hl = { cells, wheels: wheelCells, lines, mark, all: mode === 'all', period, dim: dim && (cells.length || wheelCells.length), t0: now(), codeAt: (r, k) => grid[r][k] };
    kick();
  }
  function clearHighlight() { hl = null; octx.clearRect(0, 0, over.width, over.height); }

  /* ───────── bucle ───────── */
  let raf = 0, last = 0, drewMoving = true;
  const now = () => performance.now() / 1000;
  function frame() {
    raf = 0;
    const t = now(), dt = Math.min(0.05, last ? t - last : 0.016); last = t;
    let moving = false;
    for (const r of reels) { r.tease = !!r.teaseAt && t >= r.teaseAt && r.mode !== 'idle' && r.mode !== 'settle'; step(r, t, dt); if (r.mode !== 'idle') moving = true; r.glow += ((r.tease ? 1 : 0) - r.glow) * clamp(dt * 7, 0, 1); }
    if (moving || drewMoving) draw();                  // quieto: los rodillos no se repintan (solo el resaltado)
    drewMoving = moving;
    drawOverlay(t);
    onFrame?.(t, dt);
    if (moving || hl || reels.some((r) => r.glow > 0.01)) raf = requestAnimationFrame(frame); else last = 0;
  }
  function kick() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }

  /* ───────── API ───────── */
  return {
    W, H, reels, resize, kick,
    /** Arranca todos los rodillos (escalonados). */
    start(stagger = 0.07) { clearHighlight(); const t = now(); reels.forEach((r, i) => startAt(r, t, i * stagger)); kick(); },
    /** Programa la parada de cada rodillo: stops[i] = posición final (fila superior), times[i] = instante absoluto (s, performance.now()/1000). */
    schedule(stops, times, teaseAts = []) { reels.forEach((r, i) => { r.target = stops[i]; r.tStop = times[i]; r.teaseAt = teaseAts[i] || 0; }); kick(); },
    setStops(stops) { reels.forEach((r, i) => { r.pos = stops[i]; r.mode = 'idle'; r.vel = 0; }); draw(); },
    highlight, clearHighlight,
    now,
    get spinning() { return reels.some((r) => r.mode !== 'idle'); },
    /** Símbolo (código) visible en rodillo r, fila k (0 arriba). */
    symbolAt(r, k) { return STRIPS[r][mod(Math.round(reels[r].pos) + k, REEL_LEN)]; },
    destroy() { cancelAnimationFrame(raf); raf = 0; },
  };
}

export { loadImg, TWO_PI, V_FULL, V_TEASE, T_START, T_BRAKE };
