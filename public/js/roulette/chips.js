// Fichas de «La Rueda del Destino» (puro DOM + CSS, ver css/roulette.css): una ficha, montones y descomposición de importes.

/** 1200 → «1,2k». */
export function fmtChip(v) {
  v = Math.round(Number(v) || 0);
  if (v < 1000) return String(v);
  const k = v / 1000;
  return (Number.isInteger(k) ? String(k) : k.toFixed(1).replace('.', ',')) + 'k';
}

/** Descompone un importe en fichas con las denominaciones de la mesa (voraz). Devuelve [{ v, tier }] de mayor a menor. */
export function decompose(amount, denoms, max = 40) {
  const out = [];
  let rest = Math.max(0, Math.round(amount));
  const ds = denoms.map((v, tier) => ({ v, tier })).sort((a, b) => b.v - a.v);
  for (const d of ds) {
    while (rest >= d.v && out.length < max) { out.push(d); rest -= d.v; }
  }
  return out;
}

const doc = () => (typeof document !== 'undefined' ? document : null);

/** Una ficha suelta (tier 0..3 decide el color). */
export function chipEl(value, tier = 0, { cls = '', label = true } = {}) {
  const d = doc();
  const el = d.createElement('span');
  el.className = `rl-chip t${tier}${cls ? ' ' + cls : ''}`;
  el.dataset.v = String(value);
  if (label) { const s = d.createElement('b'); s.textContent = fmtChip(value); el.append(s); }
  return el;
}

/** Montón de fichas para un importe; la de arriba lleva el total si hay más de una. */
export function stackEl(amount, denoms, { max = 6, cls = '' } = {}) {
  const d = doc();
  const wrap = d.createElement('span');
  wrap.className = `rl-stack${cls ? ' ' + cls : ''}`;
  const parts = decompose(amount, denoms);
  // se muestran como mucho `max` fichas: si hay más, se quitan las más pequeñas del medio (la forma del montón es lo que importa)
  const shown = parts.length > max ? [...parts.slice(0, max - 2), ...parts.slice(-2)] : parts;
  const bottomUp = shown.slice().reverse();
  bottomUp.forEach((p, i) => {
    const top = i === bottomUp.length - 1;
    const c = chipEl(top && parts.length > 1 ? amount : p.v, p.tier, { label: top });
    c.style.setProperty('--i', i);
    wrap.append(c);
  });
  wrap.style.setProperty('--n', bottomUp.length);
  wrap.dataset.total = String(amount);
  return wrap;
}
