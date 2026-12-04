// El tapete místico: casillas, zonas de apuesta (caballos, cuadros…), fichas puestas y resaltados. Horizontal en pantallas anchas y
// vertical (1-2-3 arriba) en móvil. La geometría vive en shared/roulette-layout.js (pura y probada).
import { buildSpots, GRID, toPortrait, fromPortraitPoint, spotAtPoint, centerOf } from '../../shared/roulette-layout.js';
import { coverage, betName, PAYS, KIND_NAME, isInside, chanceOf } from '../../shared/roulette.js';
import { stackEl, chipEl, fmtChip } from './chips.js';

const ROW_H = { land: 1.16, port: 0.8 };   // alto de fila relativo al ancho de columna
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

export function createFelt(host, { denoms = [10, 50, 100, 250] } = {}) {
  const spots = buildSpots();
  const root = el('div', 'rl-felt');
  root.setAttribute('role', 'application');
  root.setAttribute('aria-label', 'Tapete de apuestas');
  const cellLayer = el('div', 'rl-cells'), markLayer = el('div', 'rl-marks'), fxLayer = el('div', 'rl-felt-fx');
  const ring = el('div', 'rl-ring');
  ring.hidden = true;
  root.append(cellLayer, ring, markLayer, fxLayer);
  host.append(root);

  let orient = 'land', hoverSpot = null, destroyed = false;
  let mineMap = new Map(), othersList = [], denomsNow = denoms.slice();
  const cellEls = new Map();      // clave → elemento de casilla
  const numEls = new Map();       // número → elemento de casilla (para resaltar cobertura)
  const markEls = new Map();      // clave → { el, amount }
  const otherEls = new Map();     // clave → elemento
  const spotByKey = new Map(spots.all.map((s) => [s.key, s]));

  for (const s of spots.cells) {
    const c = el('div', 'rl-cell');
    c.dataset.key = s.key;
    if (s.color) c.classList.add(s.color);
    c.classList.add('k-' + s.kind);
    const lab = el('span', 'rl-cell-l', s.label);
    if (s.kind === 'red' || s.kind === 'black') { lab.textContent = ''; const dia = el('i', 'rl-dia ' + s.kind); lab.append(dia, el('em', '', s.label)); }
    c.append(lab);
    cellLayer.append(c);
    cellEls.set(s.key, c);
    if (s.kind === 'straight') numEls.set(s.nums[0], c);
  }

  const rectOf = (s) => (orient === 'land' ? s.rect : toPortrait(s.rect));
  const dims = () => (orient === 'land' ? GRID : { w: GRID.h, h: GRID.w });
  const pct = (r) => { const d = dims(); return { left: (r.x / d.w) * 100 + '%', top: (r.y / d.h) * 100 + '%', width: (r.w / d.w) * 100 + '%', height: (r.h / d.h) * 100 + '%' }; };
  function place(node, s) { const p = pct(rectOf(s)); Object.assign(node.style, p); }
  /** Dónde se pintan las fichas de OTROS jugadores: en las casillas anchas (docenas, simples) a un lado, para no tapar el rótulo. */
  function otherPct(s) {
    const r = rectOf(s), d = dims();
    const wide = !s.hot && (r.w >= 1.5 || r.h >= 1.5);
    if (!wide) return centerPct(s);
    const horiz = r.w >= r.h;
    const x = horiz ? r.x + Math.min(0.55, r.w * 0.16) : r.x + r.w / 2, y = horiz ? r.y + r.h / 2 : r.y + Math.min(0.55, r.h * 0.16);
    return { left: (x / d.w) * 100 + '%', top: (y / d.h) * 100 + '%' };
  }
  function centerPct(s) { const r = rectOf(s), d = dims(); return { left: ((r.x + r.w / 2) / d.w) * 100 + '%', top: ((r.y + r.h / 2) / d.h) * 100 + '%' }; }

  function layout() {
    root.dataset.orient = orient;
    const d = dims();
    root.style.aspectRatio = `${d.w} / ${d.h * (orient === 'land' ? ROW_H.land : ROW_H.port)}`;
    for (const s of spots.cells) place(cellEls.get(s.key), s);
    for (const [k, m] of markEls) { const c = centerPct(spotByKey.get(k)); m.el.style.left = c.left; m.el.style.top = c.top; }
    for (const [k, e] of otherEls) { const c = otherPct(spotByKey.get(k)); e.style.left = c.left; e.style.top = c.top; }
    if (hoverSpot) showRing(hoverSpot);
  }

  function clientToSpot(cx, cy) {
    const r = root.getBoundingClientRect();
    if (!r.width || cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null;
    const fx = (cx - r.left) / r.width, fy = (cy - r.top) / r.height;
    let x, y;
    if (orient === 'land') { x = fx * GRID.w; y = fy * GRID.h; } else ({ x, y } = fromPortraitPoint(fx * GRID.h, fy * GRID.w));
    return spotAtPoint(spots, x, y);
  }

  function showRing(s) {
    const r = rectOf(s);
    if (!s.hot && s.kind === 'straight' && s.nums[0] !== 0) { ring.hidden = true; return; }   // los números ya se iluminan solos
    ring.hidden = false;
    const p = pct(s.hot ? { x: r.x - 0.04, y: r.y - 0.04, w: r.w + 0.08, h: r.h + 0.08 } : r);
    Object.assign(ring.style, p);
    ring.className = 'rl-ring' + (s.hot ? ' hot' : ' cell');
  }

  function hover(s, { chipValue = 0 } = {}) {
    if (hoverSpot?.key === (s && s.key) && !chipValue) return;
    hoverSpot = s || null;
    for (const e of numEls.values()) e.classList.remove('cov');
    for (const e of cellEls.values()) e.classList.remove('on');
    if (!s) { ring.hidden = true; return; }
    const cov = coverage(s.kind, s.nums) || [];
    for (const n of cov) numEls.get(n)?.classList.add('cov');
    cellEls.get(s.key)?.classList.add('on');
    showRing(s);
  }

  /** Apuestas puestas por mí: Map clave → importe. */
  function setMine(map) {
    mineMap = map;
    for (const [k, m] of [...markEls]) if (!map.has(k)) { m.el.classList.add('out'); const dead = m.el; markEls.delete(k); setTimeout(() => dead.remove(), 260); }
    for (const [k, amt] of map) {
      let m = markEls.get(k);
      const s = spotByKey.get(k);
      if (!s) continue;
      if (!m) {
        const e = el('div', 'rl-mark mine');
        const c = centerPct(s);
        e.style.left = c.left; e.style.top = c.top;
        e.dataset.key = k;
        markLayer.append(e);
        m = { el: e, amount: 0 };
        markEls.set(k, m);
        requestAnimationFrame(() => e.classList.add('in'));
      }
      if (m.amount !== amt) {
        const was = m.amount;
        m.amount = amt;
        m.el.replaceChildren(stackEl(amt, denomsNow, { max: 6 }));
        m.el.title = `${betName(s.kind, s.nums)} · ${amt} Óbolos`;
        if (was) { m.el.classList.remove('bump'); void m.el.offsetWidth; m.el.classList.add('bump'); }
      }
    }
  }

  /** Apuestas de los demás: [{ id, color, name, bets: Map clave → importe }] → puntos de colores sobre sus casillas. */
  function setOthers(list) {
    othersList = list;
    const by = new Map();
    for (const o of list) for (const [k, amt] of o.bets) { if (!by.has(k)) by.set(k, []); by.get(k).push({ color: o.color, name: o.name, amt }); }
    for (const [k, e] of [...otherEls]) if (!by.has(k)) { e.remove(); otherEls.delete(k); }
    for (const [k, arr] of by) {
      const s = spotByKey.get(k); if (!s) continue;
      let e = otherEls.get(k);
      if (!e) { e = el('div', 'rl-others'); const c = otherPct(s); e.style.left = c.left; e.style.top = c.top; markLayer.append(e); otherEls.set(k, e); }
      const sig = arr.map((x) => x.color + x.amt).join();
      if (e.dataset.sig === sig) continue;
      e.dataset.sig = sig;
      e.replaceChildren(...arr.slice(0, 4).map((x, i) => { const d = el('i', 'rl-od'); d.style.setProperty('--c', x.color); d.style.setProperty('--i', i); return d; }));
      e.title = arr.map((x) => `${x.name}: ${x.amt}`).join(' · ');
    }
  }

  /** Resalta el número ganador y las apuestas mías que han cobrado (clave → importe cobrado). */
  function setResult(number, wonKeys = null) {
    for (const e of cellEls.values()) e.classList.remove('hit');
    root.classList.toggle('has-result', number != null);
    if (number != null) numEls.get(number)?.classList.add('hit');
    for (const [k, m] of markEls) {
      m.el.classList.toggle('win', !!wonKeys && wonKeys.has(k));
      m.el.classList.toggle('lose', number != null && !!wonKeys && !wonKeys.has(k));
    }
  }

  /** Cobra: las fichas perdedoras salen del tapete y las ganadoras se quedan brillando. */
  function sweepLosers() {
    for (const [k, m] of markEls) if (m.el.classList.contains('lose')) { m.el.classList.add('swept'); }
  }

  function setDenoms(d) { denomsNow = d.slice(); for (const m of markEls.values()) m.amount = -1; setMine(mineMap); }

  function floatText(s, text, cls = '') {
    const e = el('div', 'rl-float ' + cls, text);
    const c = centerPct(s);
    e.style.left = c.left; e.style.top = c.top;
    fxLayer.append(e);
    setTimeout(() => e.remove(), 2200);
  }

  function setOrient(o) { if (o !== orient) { orient = o; layout(); } }
  layout();

  return {
    el: root, spots, get orient() { return orient; }, setOrient, layout,
    spotAtClient: clientToSpot, hover, setMine, setOthers, setResult, sweepLosers, setDenoms, floatText,
    centerClient(s) { const r = root.getBoundingClientRect(), rr = rectOf(s), d = dims(); return { x: r.left + ((rr.x + rr.w / 2) / d.w) * r.width, y: r.top + ((rr.y + rr.h / 2) / d.h) * r.height }; },
    markEl: (k) => markEls.get(k)?.el || null,
    spotByKey: (k) => spotByKey.get(k),
    describe(s) {
      if (!s) return '';
      const p = Math.round(chanceOf(s.kind, s.nums) * 1000) / 10;
      return `${betName(s.kind, s.nums)} · paga ${PAYS[s.kind]} a 1 · ${String(p).replace('.', ',')} %`;
    },
    destroy() { destroyed = true; root.remove(); },
  };
}
export { chipEl, fmtChip };
