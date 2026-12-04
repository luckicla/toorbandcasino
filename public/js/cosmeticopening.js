// Apertura del Sobre del Espejo: el espejo se agrieta y estalla en cristales, salen tres reflejos boca abajo y se revelan uno a uno
// con efectos según su rareza (el mítico oscurece la sala). Escena propia: no depende de opening.js.
// playCosmeticOpening(pack, items, {onEquip}) → Promise<{again:boolean}>. items: [{kind:'cosmetic', id, isNew, dupe?, dust?}]
import { h, sleep, reducedMotion, fmt } from './ui.js';
import { quality } from './quality.js';
import { cosmeticThumb } from './cosmeticsui.js';
import { loadCosmeticsArt, cosmeticById, KIND_NAMES, RARITY_NAMES, COSMETIC_DUPE_DUST, packSVG, packRawSVG, svgUrl } from './cosmeticsart.js';

const RC = { comun: '#cfd6de', raro: '#4a90d9', epico: '#a45be0', mitico: '#f0bd45' };
const SPARK = { comun: ['#ffffff', '#cfd6de', '#e6ecf5'], raro: ['#bfe0ff', '#4a90d9', '#ffffff'], epico: ['#e2c4ff', '#a45be0', '#ffffff', '#7a3dc2'], mitico: ['#fff3cf', '#f0bd45', '#ffe08a', '#ffffff', '#ff9a4a'] };
const ORDER = { comun: 0, raro: 1, epico: 2, mitico: 3 };
let current = null;

/* ── sonido: mismo sistema que opening.js (música atenuada + stingers por rareza) y los cristales de audio/sfx.js. Todo falla en silencio. ── */
let musicRef = (typeof window !== 'undefined' && (window.music || window.toorbandMusic)) || null;
let sfxRef = null;
if (typeof window !== 'undefined') {
  if (!musicRef) import('./audio/music.js').then((m) => { musicRef = m.music || m.default || null; }).catch(() => { /* sin música */ });
  import('./audio/sfx.js').then((m) => { sfxRef = m.sfx || m.default || null; }).catch(() => { /* sin efectos */ });
}
const mus = () => (typeof window !== 'undefined' && (window.music || window.toorbandMusic)) || musicRef;
const sting = (name, opts) => { try { const m = mus(); if (m && typeof m.stinger === 'function') m.stinger(name, opts); } catch { /* ignore */ } };
const drown = (on) => { try { const m = mus(); if (m && typeof m.drown === 'function') m.drown(on); } catch { /* ignore */ } };
const snd = (name, opts) => { try { sfxRef?.play(name, opts); } catch { /* ignore */ } };

export function forceCloseCosmeticOpening() { current?.(); }

export async function playCosmeticOpening(pack, rawItems, { onEquip = null } = {}) {
  try { await loadCosmeticsArt(); } catch { /* sin arte: se muestran los nombres */ }
  forceCloseCosmeticOpening();
  const items = (rawItems || []).filter((it) => it && (it.kind === 'cosmetic' || cosmeticById(it.id))).map((it) => {
    const c = cosmeticById(it.id) || { id: it.id, kind: String(it.id).split('_')[0], name: it.id, rarity: 'comun', price: 0, animated: false };
    const dupe = it.isNew === false || !!it.dupe;
    return { ...it, c, dupe, dust: Number(it.dust) || (dupe ? COSMETIC_DUPE_DUST[c.rarity] || 0 : 0) };
  }).sort((a, b) => ORDER[a.c.rarity] - ORDER[b.c.rarity]); // lo mejor, al final
  return new Promise((resolve) => scene(pack, items, onEquip, resolve));
}

function scene(pack, items, onEquip, resolve) {
  const reduce = reducedMotion();
  const active = new Set();
  let skipped = false, closed = false, step = 0;
  const A = (el, kf, opt) => {
    const a = el.animate(kf, { fill: 'both', ...opt });
    active.add(a); a.finished.then(() => active.delete(a), () => active.delete(a));
    if (skipped || reduce) a.finish();
    return a.finished.catch(() => {});
  };
  const wait = (ms) => (skipped || reduce ? Promise.resolve() : sleep(ms));
  const dly = (s) => (skipped || reduce ? 0 : s);   // retardo de sonido: con la animación saltada suena todo de golpe
  drown(true);                                       // la música baja mientras dura la apertura
  let kick = () => {};
  const skip = () => { skipped = true; kick(); for (const a of [...active]) { try { a.finish(); } catch { /* ya terminada */ } } };

  /* ── DOM ── */
  const rays = h('div.cso-rays'), rays2 = h('div.cso-rays.b'), veil = h('div.cso-veil'), glow = h('div.cso-glow'), flash = h('div.cso-flash');
  const motes = h('div.cso-motes');
  if (!reduce) for (let k = 0; k < 34; k++) motes.append(h('i', { style: { left: (Math.random() * 100).toFixed(1) + '%', '--s': (2 + Math.random() * 4).toFixed(1) + 'px', '--d': (6 + Math.random() * 8).toFixed(1) + 's', '--dl': (-Math.random() * 12).toFixed(1) + 's', '--x': ((Math.random() - 0.5) * 140).toFixed(0) + 'px' } }));
  const fx = h('div.cso-fx');
  const title = h('h2.cso-title', pack?.name || 'Sobre del Espejo');
  const hint = h('p.cso-hint', 'Toca el espejo para romperlo');
  const packEl = h('button.cso-pack', { type: 'button', 'aria-label': 'Romper el espejo' }, h('div.cso-pack-art', { html: packSVG(true) }), h('div.cso-pack-glow'));
  const cracks = h('svg.cso-cracks', { viewBox: '0 0 100 140', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const packWrap = h('div.cso-pack-wrap', packEl, cracks);
  const row = h('div.cso-row', { 'data-n': items.length });
  const banner = h('div.cso-banner');
  const btnSkip = h('button.btn.ghost.sm', { type: 'button', onClick: () => skip() }, 'Saltar animación');
  const btnAll = h('button.btn.sm', { type: 'button', hidden: true, onClick: () => revealAll() }, 'Revelar todo');
  const btnAgain = h('button.btn.lg', { type: 'button', hidden: true, onClick: () => close({ again: true }) }, `Abrir otro · ${fmt(pack?.price ?? 0)}`);
  const btnDone = h('button.btn.gold.lg', { type: 'button', hidden: true, onClick: () => close({ again: false }) }, 'Continuar');
  const actions = h('div.cso-actions', btnSkip, btnAll, btnAgain, btnDone);
  const overlay = h('div.cso', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Apertura del Sobre del Espejo' },
    h('div.cso-bg'), rays, rays2, glow, motes, title, packWrap, hint, row, veil, fx, flash, banner, actions);
  document.body.append(overlay); document.body.classList.add("pk-open");
  document.body.classList.add('modal-open');
  requestAnimationFrame(() => overlay.classList.add('in'));
  const onKey = (e) => { if (e.key === 'Escape') { skip(); if (!btnDone.hidden) close({ again: false }); } };
  document.addEventListener('keydown', onKey);

  /* ── utilidades ── */
  const centerOf = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  function burst(cx, cy, n, colors, power = 1, o = {}) {
    if (reduce) return;
    n = Math.round(n * quality.fx.particles);   // calidad: Alta todas · Media ~40 % · Baja ninguna (son nodos DOM animados)
    for (let k = 0; k < n; k++) {
      const s = (3 + Math.random() * 6) * Math.min(1.6, power), col = colors[k % colors.length];
      const el = h('i.cso-spark' + (Math.random() < 0.4 ? '.star' : ''), { style: { width: s + 'px', height: s + 'px', background: col, left: cx + 'px', top: cy + 'px', boxShadow: `0 0 ${s * 2}px ${col}` } });
      fx.append(el);
      const ang = o.up ? -Math.PI / 2 + (Math.random() - 0.5) * 2.4 : Math.random() * Math.PI * 2, dist = (60 + Math.random() * 260) * power;
      A(el, [{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(ang) * dist}px), calc(-50% + ${Math.sin(ang) * dist}px)) scale(.9) rotate(${(Math.random() - 0.5) * 360}deg)`, opacity: 1, offset: 0.5 }, { transform: `translate(calc(-50% + ${Math.cos(ang) * dist * 1.1}px), calc(-50% + ${Math.sin(ang) * dist * 1.1 + 90}px)) scale(.2)`, opacity: 0 }], { duration: 700 + Math.random() * 900, easing: 'cubic-bezier(.2,.7,.4,1)' }).then(() => el.remove());
    }
  }
  function ring(cx, cy, color, size = 340, ms = 900) {
    if (reduce) return;
    const el = h('i.cso-ring', { style: { left: cx + 'px', top: cy + 'px', borderColor: color, boxShadow: `0 0 30px ${color}, inset 0 0 30px ${color}` } });
    fx.append(el);
    A(el, [{ transform: 'translate(-50%,-50%) scale(.1)', opacity: 0.9 }, { transform: `translate(-50%,-50%) scale(${size / 100})`, opacity: 0 }], { duration: ms, easing: 'cubic-bezier(.1,.7,.3,1)' }).then(() => el.remove());
  }
  const flashOn = (peak = 0.9, ms = 800, col = '#f1e8ff') => { flash.style.background = col; return A(flash, [{ opacity: 0 }, { opacity: peak, offset: 0.18 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'none' }); };
  const shake = (el, amp = 6, ms = 480) => A(el, [{ transform: 'translate(0,0)' }, { transform: `translate(${-amp}px,${amp * 0.6}px)` }, { transform: `translate(${amp * 0.9}px,${-amp * 0.7}px)` }, { transform: `translate(${-amp * 0.6}px,${-amp * 0.4}px)` }, { transform: `translate(${amp * 0.5}px,${amp * 0.5}px)` }, { transform: 'translate(0,0)' }], { duration: ms, fill: 'none' });

  /* ── cristales: el sobre estalla en triángulos ── */
  function shatter() {
    const r = packEl.getBoundingClientRect();
    const src = packRawSVG();
    const url = src ? svgUrl(src, { allowText: true }) : '';
    const cols = 4, rws = 5, tris = [], jit = () => (Math.random() - 0.5) * 0.06;
    for (let j = 0; j < rws; j++) for (let i = 0; i < cols; i++) {
      const x0 = i / cols, x1 = (i + 1) / cols, y0 = j / rws, y1 = (j + 1) / rws, m = (i + j) % 2;
      const p = m ? [[x0, y0], [x1, y0], [x1, y1]] : [[x0, y0], [x1, y0], [x0, y1]];
      const q = m ? [[x0, y0], [x1, y1], [x0, y1]] : [[x1, y0], [x1, y1], [x0, y1]];
      tris.push(p.map(([x, y]) => [x + jit(), y + jit()]), q.map(([x, y]) => [x + jit(), y + jit()]));
    }
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    tris.forEach((t, k) => {
      const mx = t.reduce((a, p) => a + p[0], 0) / 3 - 0.5, my = t.reduce((a, p) => a + p[1], 0) / 3 - 0.5;
      const poly = 'polygon(' + t.map(([x, y]) => `${(x * 100).toFixed(1)}% ${(y * 100).toFixed(1)}%`).join(',') + ')';
      const sh = h('i.cso-shard', { style: { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', clipPath: poly, webkitClipPath: poly, backgroundImage: url ? `url("${url}")` : 'linear-gradient(135deg,#6a58b0,#241a52)' } });
      fx.append(sh);
      const dx = mx * r.width * (2.4 + Math.random() * 1.6), dy = my * r.height * (1.6 + Math.random() * 1.4) - 60 + Math.random() * 40;
      A(sh, [{ transform: 'translate(0,0) rotate(0deg)', opacity: 1 }, { transform: `translate(${dx * 0.7}px, ${dy * 0.7 - 30}px) rotate(${(Math.random() - 0.5) * 200}deg)`, opacity: 1, offset: 0.4 }, { transform: `translate(${dx}px, ${dy + 420}px) rotate(${(Math.random() - 0.5) * 560}deg)`, opacity: 0 }], { duration: 1100 + Math.random() * 700, easing: 'cubic-bezier(.2,.6,.5,1)', delay: Math.random() * 80 }).then(() => sh.remove());
    });
    burst(cx, cy, 70, ['#ffffff', '#d9c9ff', '#b79bff', '#ece4f8'], 1.5);
  }
  function crack() {
    const lines = [];
    const N = 9;
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2 + Math.random() * 0.4, len = 30 + Math.random() * 48;
      let x = 50, y = 70, d = `M${x},${y}`;
      for (let s = 0; s < 4; s++) { const aa = a + (Math.random() - 0.5) * 0.7; x += Math.cos(aa) * len / 4; y += Math.sin(aa) * len / 4 * 1.4; d += `L${x.toFixed(1)},${y.toFixed(1)}`; }
      lines.push(d);
    }
    snd('tension', { gain: 0.9 });
    cracks.innerHTML = lines.map((d) => `<path d="${d}" fill="none" stroke="#fff" stroke-width=".9" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>`).join('');
    cracks.querySelectorAll('path').forEach((p, k) => { snd('grieta', { i: k, delay: dly(k * 0.04), gain: 0.65 + k * 0.06 }); A(p, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 420, delay: k * 40, easing: 'ease-out' }); });
  }

  /* ── cartas ── */
  const cards = items.map((it, i) => {
    const rar = it.c.rarity;
    const tags = h('div.cso-tags',
      it.dupe ? h('span.chip.ok', it.dust ? `Repetido · +${fmt(it.dust)} polvo` : 'Repetido') : h('span.chip.crimson', 'Nuevo'),
      h('span.chip.r-' + rar, RARITY_LABEL[rar]));
    const equipBtn = !it.dupe && onEquip ? h('button.btn.sm.gold.cso-equip', { type: 'button', hidden: true, onClick: async (e) => {
      e.stopPropagation(); const b = e.currentTarget; b.disabled = true;
      try { await onEquip(it.c); b.textContent = 'Equipado'; } catch { b.disabled = false; }
    } }, 'Equipar') : null;
    const front = h('div.cso-front.r-' + rar,
      h('div.cso-art', cosmeticThumb(it.c, { animate: true })),
      h('div.cso-meta', h('small.cso-kind', KIND_NAMES[it.c.kind] || it.c.kind), h('b', it.c.name), tags, equipBtn));
    const back = h('div.cso-back', h('i.cso-back-orn'), h('i.cso-back-eye'));
    const flip = h('div.cso-flip', back, front);
    const el = h('div.cso-card.r-' + rar, { tabindex: '-1', role: 'button', 'aria-label': 'Revelar reflejo ' + (i + 1), style: { '--i': i } }, flip, h('i.cso-card-shadow'));
    const card = { it, el, flip, back, front, equipBtn, revealed: false };
    const act = () => reveal(card);
    el.addEventListener('click', act);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
    return card;
  });
  cards.forEach((c) => row.append(c.el));

  async function reveal(card, { auto = false } = {}) {
    if (card.revealed || step < 2) return;
    card.revealed = true;
    card.el.classList.add('revealed'); card.el.tabIndex = -1;
    const rar = card.it.c.rarity, [cx, cy] = centerOf(card.el);
    card.el.classList.add('pulling');
    // sonido por rareza: el stinger cae justo cuando estalla el efecto (común→mítico), con el tintineo de cristal debajo
    const R = ORDER[rar];
    if (rar === 'mitico') sting('mitica');                       // sube 1,5 s y golpea con el canto de la carta
    else if (rar === 'epico') sting('epica', { delay: dly(0.4) });
    else if (rar === 'raro') sting('rara', { delay: dly(0.5) });
    else sting('comun', { delay: dly(0.3) });
    snd('reflejo', { r: R, delay: dly(rar === 'mitico' ? 1.46 : rar === 'epico' ? 0.88 : rar === 'raro' ? 0.6 : 0.36), gain: 0.8 + R * 0.12 });
    if (rar === 'mitico') {
      overlay.classList.add('mythic');
      await Promise.all([A(veil, [{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease-out' }), shake(card.el, 5, 700)]);
      await wait(240);
    } else if (rar === 'epico') { await shake(card.el, 4, 520); }
    else if (rar === 'raro') { await wait(240); }
    card.el.classList.remove('pulling');
    const front = card.front;
    // Baja calidad: sin giro 3D, fundido entre el dorso y la cara (el CSS quita la perspectiva; ver css/quality.css)
    const done = quality.fx.flip3d
      ? A(card.flip, [{ transform: 'rotateY(0deg) scale(1)' }, { transform: 'rotateY(90deg) scale(1.12)', offset: 0.5 }, { transform: 'rotateY(180deg) scale(1)' }], { duration: rar === 'mitico' ? 1100 : 760, easing: 'cubic-bezier(.3,.8,.3,1)' })
      : Promise.all([A(card.back, [{ opacity: 1 }, { opacity: 0 }], { duration: 520, easing: 'ease-out' }), A(front, [{ opacity: 0 }, { opacity: 1 }], { duration: 520, easing: 'ease-out' })]);
    await wait(rar === 'mitico' ? 520 : 360);
    const col = RC[rar];
    if (rar === 'comun') { burst(cx, cy, 14, SPARK.comun, 0.8); }
    else if (rar === 'raro') { ring(cx, cy, col, 360, 900); burst(cx, cy, 36, SPARK.raro, 1.1); }
    else if (rar === 'epico') { ring(cx, cy, col, 520, 1100); ring(cx, cy, '#e2c4ff', 300, 800); burst(cx, cy, 70, SPARK.epico, 1.5); flashOn(0.28, 600, '#d9b8ff'); shake(row, 4, 380); }
    else {
      flashOn(0.95, 1300, '#fff3cf'); ring(cx, cy, col, 760, 1500); ring(cx, cy, '#fff', 420, 1000);
      burst(cx, cy, 130, SPARK.mitico, 2.1); burst(cx, 0, 60, SPARK.mitico, 1.4, { up: false });
      shake(overlay, 7, 700); showBanner('¡MÍTICO!', col);
      A(glow, [{ opacity: 0.2 }, { opacity: 1 }, { opacity: 0.55 }], { duration: 1600, easing: 'ease-out' });
    }
    await done;
    card.equipBtn && (card.equipBtn.hidden = false);
    front.classList.add('shown');
    if (rar === 'mitico') { await wait(900); A(veil, [{ opacity: 1 }, { opacity: 0 }], { duration: 900 }); overlay.classList.remove('mythic'); }
    if (cards.every((c) => c.revealed)) finish();
    else if (auto) await wait(260);
  }
  let revealing = false;
  async function revealAll() {
    if (revealing) return; revealing = true; btnAll.hidden = true;
    for (const c of cards) { if (!c.revealed) await reveal(c, { auto: true }); }
  }
  function showBanner(text, col) {
    banner.textContent = text; banner.style.color = col;
    A(banner, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.5)', letterSpacing: '.6em' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1.08)', letterSpacing: '.28em', offset: 0.35 }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.75 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.15)' }], { duration: 2000, fill: 'none', easing: 'ease-out' });
  }

  let finished = false;
  function finish() {
    if (finished) return; finished = true;
    hint.classList.add('off'); btnSkip.hidden = true; btnAll.hidden = true; btnAgain.hidden = false; btnDone.hidden = false;
    overlay.classList.add('done');
    A(actions, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'ease-out' });
    btnDone.focus?.({ preventScroll: true });
  }

  function close(result) {
    if (closed) return; closed = true;
    document.removeEventListener('keydown', onKey);
    drown(false);                                           // la música vuelve al cerrar
    for (const a of [...active]) { try { a.cancel(); } catch { /* ya cancelada */ } }
    overlay.classList.remove('in'); overlay.classList.add('out');
    document.body.classList.remove("pk-open"); setTimeout(() => overlay.remove(), 320);
    if (!document.querySelector('.modal-backdrop, .opening:not(.cso)')) document.body.classList.remove('modal-open');
    if (current === forceClose) current = null;
    resolve(result || { again: false });
  }
  const forceClose = () => close({ again: false });
  current = forceClose;

  /* ── guion ── */
  (async () => {
    await wait(700);
    A(packWrap, [{ opacity: 0, transform: 'translateY(40px) scale(.8)' }, { opacity: 1, transform: 'none' }], { duration: 900, easing: 'cubic-bezier(.2,.9,.3,1)' });
    A(glow, [{ opacity: 0 }, { opacity: 0.55 }], { duration: 1400 });
    if (closed) return;
    // espera: toque, tecla o paciencia (3,6 s)
    await new Promise((go) => { const t = setTimeout(go, skipped ? 0 : 3600); kick = () => { clearTimeout(t); go(); }; packEl.addEventListener('click', () => { clearTimeout(t); go(); }, { once: true }); });
    if (closed) return;
    hint.classList.add('off'); packEl.disabled = true; btnSkip.hidden = false;
    // se agrieta, tiembla y estalla
    crack();
    shake(packEl, 3, 520); await wait(380);
    shake(packEl, 7, 600); A(glow, [{ opacity: 0.55 }, { opacity: 1 }], { duration: 640, easing: 'ease-in', fill: 'forwards' }); await wait(560);
    const [cx, cy] = centerOf(packEl);
    snd('estallido'); shatter(); flashOn(0.95, 900); ring(cx, cy, '#d9c9ff', 520, 1000);
    packWrap.style.visibility = 'hidden';
    shake(overlay, 8, 520);
    await wait(520);
    // los reflejos suben
    step = 1;
    await Promise.all(cards.map((c, i) => A(c.el, [{ opacity: 0, transform: 'translateY(140px) scale(.5) rotate(' + (i - 1) * 14 + 'deg)' }, { opacity: 1, transform: 'translateY(-14px) scale(1.04)', offset: 0.7 }, { opacity: 1, transform: 'none' }], { duration: 900, delay: i * 140, easing: 'cubic-bezier(.2,.9,.3,1)' })));
    step = 2;
    hint.textContent = items.length > 1 ? 'Toca cada reflejo para revelarlo' : 'Toca el reflejo para revelarlo';
    hint.classList.remove('off'); hint.classList.add('low');
    btnAll.hidden = items.length < 2;
    cards.forEach((c) => { c.el.tabIndex = 0; c.el.classList.add('ready'); });
    cards[0]?.el.focus?.({ preventScroll: true });
    if (skipped) await revealAll();
  })();
}

const RARITY_LABEL = RARITY_NAMES;
