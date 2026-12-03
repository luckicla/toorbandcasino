// Toorband Casino · mesa · colocación de asientos (porcentajes del escenario).
// Índice 0 = tú (abajo). dx,dy = dirección hacia donde van sus cartas y su apuesta.

const rad = (d) => (d * Math.PI) / 180;
const norm = (x, y) => { const l = Math.hypot(x, y) || 1; return [+(x / l).toFixed(3), +(y / l).toFixed(3)]; };

export function seatLayout(n, { mode, compact }) {
  const out = [];
  const m = Math.max(0, n - 1);
  if (compact) {
    // tú abajo; el resto en arco bajo la banca (bj) o en arco superior (hold'em)
    if (mode === 'blackjack') {
      out.push({ x: 50, y: 85, dx: 0, dy: -1 });
      for (let i = 0; i < m; i++) {
        const t = m === 1 ? 0.5 : i / (m - 1);
        const k = 1 - Math.pow(2 * t - 1, 2); // 0 en los extremos, 1 en el centro
        out.push({ x: m === 1 ? 50 : 13 + t * 74, y: 40 + 8 * k, dx: 0, dy: 1 });
      }
    } else {
      out.push({ x: 50, y: 86, dx: 0, dy: -1 });
      const perRow = m <= 5 ? m : Math.ceil(m / 2);
      for (let i = 0; i < m; i++) {
        const row = i < perRow ? 0 : 1;
        const cnt = row === 0 ? perRow : m - perRow;
        const kx = row === 0 ? i : i - perRow;
        const t = cnt === 1 ? 0.5 : kx / (cnt - 1);
        const sag = Math.pow(2 * t - 1, 2); // 0 en el centro, 1 en los extremos
        out.push({ x: cnt === 1 ? 50 : 13 + t * 74, y: (row === 0 ? 13 : 33) + 9 * sag, dx: 0, dy: 1 });
      }
    }
    return out;
  }
  if (mode === 'blackjack') {
    out.push({ x: 50, y: 85, dx: 0, dy: -1 });
    const rx = 47, ry = 36;
    const maxK = Math.ceil(m / 2);
    const step = Math.min(52, 120 / Math.max(1, maxK));
    for (let i = 0; i < m; i++) {
      const k = Math.floor(i / 2) + 1;
      const s = i % 2 === 0 ? -1 : 1; // primero a tu izquierda
      const off = m === 1 ? 0 : s * k * step;
      const th = rad(270 + (m === 1 ? 50 : off));
      const x = 50 + rx * Math.cos(th), y = 50 - ry * Math.sin(th) + 4;
      const [dx, dy] = norm((50 - x) * 0.9, (44 - y) * 1.1);
      out.push({ x: +x.toFixed(2), y: +y.toFixed(2), dx, dy });
    }
    return out;
  }
  // hold'em: círculo completo en sentido horario desde ti
  const rx = 45, ry = 39;
  out.push({ x: 50, y: 87, dx: 0, dy: -1 });
  for (let k = 1; k < n; k++) {
    const th = rad(270 - (k * 360) / n);
    const x = 50 + rx * Math.cos(th), y = 50 - ry * Math.sin(th) + 4;
    let [dx, dy] = norm((50 - x) * 0.85, (50 - y) * 1.1);
    if (dy > 0.5) { dx = x < 47 ? 0.95 : x > 53 ? -0.95 : 0.95; dy = 0.1; } // asientos altos: cartas al lado
    out.push({ x: +x.toFixed(2), y: +y.toFixed(2), dx, dy });
  }
  return out;
}
