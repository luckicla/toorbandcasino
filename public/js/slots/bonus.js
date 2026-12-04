// Tirada del Destino: pantalla del bonus de «El Oráculo». Nueve cartas del tarot boca abajo; el jugador elige de verdad (el servidor
// guarda el tablero oculto y revela cada carta al elegirla); cada carta guarda un múltiplo de la apuesta total. Voltear en 3D
// (CSS), cuenta del total y celebración con su propio canvas de monedas.
import { h, fmt, sleep, clamp } from '../ui.js';
import { arcanaImg } from '../assets.js';
import { cardBackSVG } from '../../shared/art/cards.js';
import { BONUS_ART, celebration } from '../../shared/slots.js';
import { slotSymbolSVG } from '../../shared/art/slots/symbols.js';
import { svgImageUrl } from '../../shared/art/cache.js';
import { createFx } from './fx.js';

const tierOf = (v) => (v >= 50 ? 5 : v >= 22 ? 4 : v >= 12 ? 3 : v >= 6 ? 2 : v >= 4 ? 1 : 0);
const TIER_NAME = ['', '', '', 'Buen presagio', 'Gran presagio', 'El Mago sonríe'];

/** Canvas de partículas propio para una pantalla superpuesta. */
export function overlayFx(stg, W, H) {
  const cv = h('canvas.sl-fx', { style: { zIndex: 6 } });
  stg.append(cv);
  const fx = createFx(cv, { W, H });
  fx.resize(Math.min(2, (window.devicePixelRatio || 1) * 1.2));
  fx.setFloor(H - 20);
  return fx;
}

function cardFace(value, idx) {
  const arts = BONUS_ART[value] || ['fool'];
  const id = arts[idx % arts.length];
  let art;
  try { art = arcanaImg(id); } catch { art = h('div'); }
  return h('div.face.front', art, h('div.val', '×' + value));
}

export async function runBonusScreen({ bonus, bet, revealed = [], sfx, music, api, fitOverlay, balanceBefore = 0 }) {
  const ov = h('div.sl-bonus.intro');
  const stg = h('div.bx-stage');
  const fx = overlayFx(stg, 1000, 760);
  const wheelUrl = svgImageUrl(slotSymbolSVG.raw('wheel'), { allowText: true });
  stg.append(h('div.bx-wheel', h('img', { src: wheelUrl, alt: '' })));
  const title = h('div.bx-title', 'Tirada del Destino');
  const sub = h('div.bx-sub', `Elige ${bonus.picks} carta${bonus.picks > 1 ? 's' : ''}: cada una guarda un múltiplo de tu apuesta (${fmt(bet.total)}).`);
  const grid = h('div.bx-grid');
  const cards = [];
  for (let i = 0; i < 9; i++) {
    const back = h('div.face.back', h('div', { html: cardBackSVG() }));
    const inner = h('div.in', back);
    const c = h('button.bx-card.pickable', { type: 'button', style: { '--i': i }, 'aria-label': `Carta ${i + 1}, boca abajo` }, inner);
    c._inner = inner;
    cards.push(c); grid.append(c);
  }
  const picksBox = h('div.box', h('span.lab', 'Elecciones'), h('b.v', String(bonus.picks)));
  const sumBox = h('div.box', h('span.lab', 'Premio'), h('b.v', '0'));
  const hud = h('div.bx-hud', picksBox, sumBox);
  const totalEl = h('div.bx-total', h('span.t', { style: 'display:block;font:900 56px var(--font-title);letter-spacing:.1em;color:#fff;text-shadow:0 0 30px #ffd36a,0 4px 0 #5a3a08' }, ''), h('span.a', { style: 'display:block;margin-top:6px;font:900 88px var(--font-title);color:#fff3c4;text-shadow:0 0 40px #ffd36a,0 5px 0 #5a3a08' }, '0'), h('span.s', { style: 'display:block;font-style:italic;font-size:20px;color:#f0dca4;margin-top:4px' }, ''));
  stg.append(title, sub, grid, hud, totalEl);
  ov.append(stg);
  document.body.append(ov);
  fitOverlay(ov, stg, 1000, 760);
  requestAnimationFrame(() => ov.classList.add('on'));
  sfx('slotBonusIn');

  let picksLeft = bonus.picks, sum = 0, busy = false, finished = false, result = null, closeIt;
  const closed = new Promise((r) => { closeIt = r; });
  const vals = {};
  const reveal = (i, value, { dim = false, anim = true } = {}) => {
    const c = cards[i];
    if (c.classList.contains('flip')) return;
    vals[i] = value;
    c._inner.append(cardFace(value, i));
    c.classList.add('t' + tierOf(value));
    if (dim) c.classList.add('dim');
    c.classList.remove('pickable'); c.disabled = true;
    c.setAttribute('aria-label', `Carta ${i + 1}: múltiplo ${value}`);
    void c._inner.offsetWidth;
    if (anim) requestAnimationFrame(() => c.classList.add('flip')); else c.classList.add('flip');
  };
  for (const r of revealed) { reveal(r.index, r.value, { anim: false }); sum += r.value; picksLeft--; }

  await sleep(2300);
  ov.classList.remove('intro'); ov.classList.add('play');
  picksBox.querySelector('.v').textContent = String(picksLeft);
  sumBox.querySelector('.v').textContent = fmt(sum * bet.total);

  const pick = async (i) => {
    if (busy || finished || cards[i].classList.contains('flip')) return;
    busy = true;
    try {
      const r = await api.slotBonusPick(bonus.bonusId, i);
      reveal(i, r.value);
      sfx('slotCard', { v: r.value });
      sum = r.picked.reduce((a, p) => a + p.value, 0);
      picksLeft = r.picksLeft;
      picksBox.querySelector('.v').textContent = String(picksLeft);
      const t = tierOf(r.value);
      const cx = 500 + ((i % 3) - 1) * 205, cy = 250 + Math.floor(i / 3) * 190;
      fx.burst(cx, cy, 10 + t * 8, { color: t >= 4 ? 'gold' : 'white', speed: 260 + t * 60 });
      if (t >= 3) fx.fountain(cx, cy + 40, t * 6, { span: 0.4, power: 0.5 + t * 0.1, spread: 220 });
      await countSum(sumBox.querySelector('.v'), (sum - r.value) * bet.total, sum * bet.total, 520);
      if (r.done) { finished = true; result = r; await finish(r); }
    } catch (e) {
      const m = e?.message || 'No se pudo abrir la carta';
      sub.textContent = m;
    } finally { busy = false; }
  };
  cards.forEach((c, i) => c.addEventListener('click', () => pick(i)));

  const countSum = (el, from, to, ms) => new Promise((res) => {
    const t0 = performance.now();
    const f = (t) => { const u = clamp((t - t0) / ms, 0, 1); el.textContent = fmt(Math.round(from + (to - from) * (1 - Math.pow(1 - u, 3)))); if (u < 1) requestAnimationFrame(f); else res(); };
    requestAnimationFrame(f);
  });

  async function finish(r) {
    for (const { index, value } of r.remaining || []) { reveal(index, value, { dim: true }); await sleep(90); }
    await sleep(700);
    const lvl = celebration(r.total, bet.total);
    const dull = r.total <= 0;
    sfx('slotBonusEnd', { level: dull ? 'small' : lvl === 'none' ? 'small' : lvl });
    const tt = totalEl; tt.querySelector('.t').textContent = TIER_NAME[Math.min(5, Math.max(0, tierOf(Math.max(...Object.values(vals)))))] || 'La Rueda se detiene';
    tt.querySelector('.s').textContent = `${(r.total / bet.total).toFixed(r.total / bet.total >= 10 ? 0 : 1)}× tu apuesta`;
    tt.classList.add('on');
    const big = lvl === 'big' || lvl === 'epic';
    fx.fountain(500, 560, big ? 120 : 40, { span: big ? 2.4 : 1.2, power: big ? 1.3 : 0.9 });
    if (big) fx.stars(60);
    await new Promise((res) => { const t0 = performance.now(); const el = tt.querySelector('.a'); const ms = big ? 2400 : 1400; const f = (t) => { const u = clamp((t - t0) / ms, 0, 1); el.textContent = fmt(Math.round(r.total * (1 - Math.pow(1 - u, 3)))); if (u < 1) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    await sleep(900);
    ov.classList.add('done');
    const btn = h('button.bx-btn.bx-end', { type: 'button', style: 'bottom:-10px;z-index:7' }, 'Cobrar');
    stg.append(btn);
    await new Promise((res) => { btn.addEventListener('click', res); setTimeout(res, 20000); });
    closeIt();
  }

  await closed;
  ov.classList.remove('on');
  await sleep(520);
  fx.destroy(); ov.remove();
  return { total: result?.total || 0, balance: result?.balance ?? balanceBefore };
}
