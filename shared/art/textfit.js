// Toorband Casino — medida de texto conservadora (sin dependencias; navegador y Node).
// Anchos en em de DejaVu Serif Bold: más anchos que Cinzel / Georgia, así que un texto que
// cabe con esta medida cabe con cualquier fuente de la pila (sin depender de que cargue Google Fonts).
const EM = { A: .776, B: .845, C: .796, D: .867, E: .762, F: .71, G: .854, H: .945, I: .468, J: .473, K: .869, L: .703, M: 1.107, N: .914, O: .871, P: .752, Q: .871, R: .831, S: .722, T: .744, U: .872, V: .776, W: 1.123, X: .776, Y: .714, Z: .73, ' ': .348, '·': .348, '.': .348, 'º': .5, "'": .306, '-': .415 };
const DIG = .696;
const strip = (c) => c.normalize('NFD').replace(/[̀-ͯ]/g, '');
const lc = (c) => (c === c.toLowerCase() && c !== c.toUpperCase() ? c.toUpperCase() : c);
/** Ancho estimado (px) de `str` a `size` con `ls` de espaciado entre letras. */
export function tw(str, size, ls = 0) {
  let w = 0;
  for (const ch of String(str)) {
    const b = strip(ch);
    w += (/[0-9]/.test(b) ? DIG : EM[lc(b)] ?? 0.9) * size;
  }
  return w + ls * Math.max(0, String(str).length - 1);
}
/** Ajusta tamaño al ancho `avail`: reduce hasta `min`·size; si aún no cabe, añade `tl` (textLength).
 *  Reserva ~.12 em por el voladizo de remates/serifas (la caja de tinta supera el avance de los glifos). */
export function fit(str, avail, size, o = {}) {
  const { ls = 0, min = 0.6 } = o, OV = 0.12;
  const w = tw(str, size, ls) + OV * size;
  if (w <= avail) return { size, ls, tl: 0 };
  const s = Math.max(size * min, size * (avail / w));
  const w2 = tw(str, s, ls * (s / size)) + OV * s;
  return { size: Math.round(s * 100) / 100, ls: Math.round(ls * (s / size) * 100) / 100, tl: w2 > avail ? Math.round((avail - OV * s) * 10) / 10 : 0 };
}
