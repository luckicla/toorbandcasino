// Montajes de inclinación para ui.js · tilt(): escriben DIRECTAMENTE transform/opacity de unas pocas capas (sin variables CSS).
// Así mover el ratón no cambia ninguna propiedad heredada: no se recalcula el estilo del subárbol ni se repintan las capas con
// máscara (las que usan var(--pack-mask) se repintaban en cada movimiento), y el brillo/holo son degradados ya pintados que
// solo se desplazan (compositor). rig(nx, ny, dist, rxDeg, ryDeg); rig(null) devuelve las capas a su estado de reposo (CSS).
const f1 = (v) => v.toFixed(1);

/** Sobre 3D de la tienda (.pack3d): giro + brillo (soft-light) + holo (color-dodge). */
export function packRig(root) {
  const t = root.querySelector('.pack3d-tilt');
  const g = root.querySelector('.pack3d-glare'), gi = g?.firstElementChild;
  const ho = root.querySelector('.pack3d-holo'), hi = ho?.firstElementChild;
  return (nx, ny, d, rx, ry) => {
    if (nx == null) { for (const e of [t, g, gi, ho, hi]) e?.style.removeProperty('transform'), e?.style.removeProperty('opacity'); return; }
    if (t) t.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
    if (g) { g.style.opacity = (0.12 + d * 0.85).toFixed(3); gi.style.transform = `translate3d(${f1(nx * 44)}%, ${f1(ny * 71)}%, 0)`; }
    if (ho) { ho.style.opacity = (0.12 + d * 0.6).toFixed(3); hi.style.transform = `translate3d(${(-30.77 - nx * 30.77).toFixed(2)}%, ${(-30.77 - ny * 30.77).toFixed(2)}%, 0)`; }
  };
}

/** Caja de baraja 3D (.bx3d): giro (suma al ángulo base --bx/--by) + brillo en frente/trasera/tapa + banda especular del frente. */
export function boxRig(root) {
  const t = root.querySelector('.bx3d-tilt');
  const glares = [...root.querySelectorAll('.bx-glare')];
  const band = root.querySelector('.bx-band');
  return (nx, ny, d, rx, ry) => {
    if (nx == null) { for (const e of [t, band, ...glares, ...glares.map((g) => g.firstElementChild)]) e?.style.removeProperty('transform'), e?.style.removeProperty('opacity'); return; }
    if (t) t.style.transform = `rotateX(calc(var(--bx, -11deg) + ${rx}deg)) rotateY(calc(var(--by, 24deg) + ${ry}deg))`;
    const o = (d * 0.95).toFixed(3), tr = `translate3d(${f1(nx * 45)}%, ${f1(ny * 64)}%, 0)`;
    for (const g of glares) { g.style.opacity = o; g.firstElementChild.style.transform = tr; }
    if (band) { band.style.opacity = (0.25 + d * 0.75).toFixed(3); band.style.transform = `translate3d(${(nx * 25 - 1).toFixed(2)}%, 0, 0)`; }
  };
}
