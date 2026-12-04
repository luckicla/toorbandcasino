// Física de la bola de «La Rueda del Destino». PURA y DETERMINISTA: dados `seed` y `number` (que decide el servidor), el
// recorrido completo de la bola es una función del tiempo; así todos los jugadores ven exactamente lo mismo, quien llega tarde
// puede saltar a cualquier instante y no hace falta enviar posiciones por la red. Sin DOM: se prueba en Node.
//
// Unidades: ángulos en radianes, positivo = sentido horario en pantalla; radios normalizados (borde exterior de la rueda = 1);
// tiempos en ms desde `startedAt` (el comienzo del giro). La rueda gira SIEMPRE (su ángulo depende del reloj absoluto del servidor).
import { WHEEL_ORDER, POCKETS } from './roulette.js';

export const TAU = Math.PI * 2;
export const POCKET_ANGLE = TAU / POCKETS;
/** Radios de la rueda (los usa también el pintor: shared/art/roulette/wheel.js). */
export const R = { frame: 1, lip: 0.93, track: 0.835, trackFloor: 0.755, pocketOut: 0.745, pocket: 0.585, pocketIn: 0.5, cone: 0.36, hub: 0.17 };
/** La rueda gira a velocidad constante en sentido antihorario. */
export const WHEEL_OMEGA = -0.52;   // rad/s
export const LAUNCH_MS = 380;       // la bola sale de su casilla y sube a la pista
export const wheelAngle = (absMs) => ((WHEEL_OMEGA * absMs / 1000) % TAU + TAU) % TAU;

function mulberry(seed) {
  let a = (seed | 0) ^ 0x9e3779b9;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

/** Ángulo (en el marco de la rueda) del centro de la casilla del número n. La casilla 0 está en el ángulo 0 (arriba). */
export const pocketAngle = (n) => WHEEL_ORDER.indexOf(n) * POCKET_ANGLE;

/**
 * Plan del giro: todos los números "mágicos" salen del `seed`.
 * Devuelve un objeto serializable; `ballAt(plan, t)` lo evalúa.
 */
export function planSpin({ seed = 1, number = 0, ms = 9000, startedAt = 0 } = {}) {
  const rnd = mulberry(seed);
  const omega0 = 11.2 + rnd() * 2.4;                    // rad/s al lanzar
  const omegaEnd = 3.3 + rnd() * 0.7;                   // rad/s inerciales al perder la pista
  const phi0 = rnd() * TAU;
  const target = pocketAngle(number);
  const p0 = 2.15 + rnd() * 0.5;
  // El instante de la caída se elige, entre los candidatos de una ventana, para que la bola llegue a su casilla tras unos 4 rad
  // relativos a la rueda (≈ medio giro de más) en 2–2,6 s: así la caída siempre dura parecido y el reparto de casillas es natural.
  const base = 4000 + rnd() * 300;
  let best = null;
  for (let d = 0; d <= 1600; d += 5) {
    const dropAt = base + d, tDrop = dropAt / 1000;
    const decel = (omega0 - omegaEnd) / tDrop;
    const phiDrop = phi0 + omega0 * tDrop - 0.5 * decel * tDrop * tDrop;
    const psiDrop = phiDrop - wheelAngle(startedAt + dropAt);
    const vRel = omegaEnd - WHEEL_OMEGA;
    const delta = (((target - psiDrop) % TAU) + TAU) % TAU;
    const pp = clamp(p0, 1.9, 3.4);
    const D = pp * delta / vRel * 1000;
    const score = Math.abs(delta - 4) + Math.max(0, dropAt + D - 7900) / 500 + Math.max(0, 1900 - D) / 700;
    if (!best || score < best.score) best = { score, dropAt, tDrop, decel, psiDrop, vRel, delta, p: pp, D };
  }
  const { dropAt, tDrop, decel, psiDrop, vRel, delta, p, D } = best;
  const omegaDrop = omegaEnd;
  const land = dropAt + D;
  // Rebotes: 4–5 saltos con duración y altura decrecientes, que ocupan el último 62 % de la caída
  const hops = [];
  const nHops = 4 + (rnd() < 0.5 ? 1 : 0);
  const hopSpan = D * (0.5 + rnd() * 0.12);
  let w = 1, sum = 0; const ws = [];
  for (let i = 0; i < nHops; i++) { ws.push(w); sum += w; w *= 0.62; }
  let t = land - hopSpan;
  for (let i = 0; i < nHops; i++) {
    const d = hopSpan * ws[i] / sum;
    hops.push({ t0: t, t1: t + d, h: 0.115 * Math.pow(0.52, i) * (0.85 + rnd() * 0.3), kick: (rnd() - 0.5) * 2 });
    t += d;
  }
  // El traqueteo final: oscilación angular amortiguada entre casillas vecinas
  const rattle = { amp: POCKET_ANGLE * (0.85 + rnd() * 0.5), freq: 5.2 + rnd() * 1.6, phase: rnd() * TAU, dir: rnd() < 0.5 ? 1 : -1 };
  const plan = { seed, number, ms, startedAt, omega0, decel, phi0, dropAt, tDrop, omegaDrop, psiDrop, delta, p, D, land, hops, rattle, target, vRel,
    // Instantes de los choques con las casillas (los usa el sonido): al caer, cada vez que la bola cruza un separador, y cada bote.
    clacks: [] };
  plan.clacks = clackTimes(plan);
  return plan;
}
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** Posición relativa a la rueda tras la caída (en s 0..1). */
function psiAfterDrop(plan, t) {
  const s = clamp01((t - plan.dropAt) / plan.D);
  const base = plan.psiDrop + plan.delta * (1 - Math.pow(1 - s, plan.p));
  // Traqueteo: solo en el último tramo; se anula en s = 1 (la bola acaba exactamente en su casilla)
  const rest = 1 - s;
  const r = plan.rattle;
  const k = Math.pow(rest, 2.1) * Math.sin(r.phase + (1 - rest) * r.freq * TAU * 0.55) * r.dir;
  // la amplitud crece al principio de la caída (choca con los deflectores) y se amortigua
  const env = smooth(s * 4) * Math.pow(rest, 1.4);
  return base + (plan.hops.length ? plan.rattle.amp * env * k * 0.9 : 0);
}

/**
 * Estado de la bola en el instante t (ms desde el comienzo del giro).
 * Devuelve { angle (inercial, para pintar), rel (relativo a la rueda), r, z, speed (rad/s inercial), phase, landed, shadow }
 *   phase: 'launch' | 'track' | 'drop' | 'rest'
 */
export function ballAt(plan, t) {
  const abs = plan.startedAt + t;
  const wa = wheelAngle(abs);
  if (t >= plan.land) {
    const rel = plan.target;
    return { angle: wa + rel, rel, r: R.pocket, z: 0, speed: WHEEL_OMEGA, phase: 'rest', landed: true, wheel: wa, hop: 0 };
  }
  if (t >= plan.dropAt) {
    const s = clamp01((t - plan.dropAt) / plan.D);
    const rel = psiAfterDrop(plan, t);
    // radio: de la pista a la casilla, con rebote radial amortiguado
    const fall = Math.pow(1 - clamp01(s * 1.35), 1.8);
    let r = lerp(R.pocket, R.track - 0.02, fall);
    let z = lerp(0.02, 0.06, fall);
    let hop = 0;
    for (const h of plan.hops) {
      if (t >= h.t0 && t < h.t1) {
        const u = (t - h.t0) / (h.t1 - h.t0);
        hop = 4 * u * (1 - u);
        z += h.h * hop;
        r += h.kick * 0.04 * hop * (1 - s);
        break;
      }
    }
    // la velocidad angular inercial: derivada numérica
    const rel2 = psiAfterDrop(plan, t + 16);
    const speed = (rel2 - rel) / 0.016 + WHEEL_OMEGA;
    return { angle: wa + rel, rel, r, z, speed, phase: 'drop', landed: false, wheel: wa, hop };
  }
  const ts = t / 1000;
  const om = plan.omega0 - plan.decel * ts;
  const phi = plan.phi0 + plan.omega0 * ts - 0.5 * plan.decel * ts * ts;
  // pista: la bola va pegada a la pared; al perder velocidad se separa y desciende un poco
  const slow = clamp01((t - (plan.dropAt - 1500)) / 1500);
  const wob = Math.sin(t / 130 + plan.phi0) * 0.006 * (0.4 + slow);
  let r = R.track - 0.045 * slow * slow + wob;
  let z = 0.04 - 0.012 * slow;
  let phase = 'track';
  if (t < LAUNCH_MS) {                 // sale de su casilla y sube a la pista
    const u = smooth(t / LAUNCH_MS);
    const prevRel = plan.fromRel ?? 0;
    r = lerp(R.pocket, r, u);
    z = lerp(0, z, u) + 0.12 * 4 * u * (1 - u);
    phase = 'launch';
  }
  return { angle: phi, rel: phi - wa, r, z, speed: om, phase, landed: false, wheel: wa, hop: 0 };
}

/** Choques audibles: [{ t, power }] (ms desde el comienzo del giro). */
export function clackTimes(plan) {
  const out = [];
  for (const h of plan.hops) out.push({ t: h.t1, power: clamp01(0.35 + h.h * 5), kind: 'hop' });
  // cruces de separadores durante la caída
  let last = Math.floor(psiAfterDrop(plan, plan.dropAt) / POCKET_ANGLE);
  for (let t = plan.dropAt; t < plan.land; t += 8) {
    const k = Math.floor(psiAfterDrop(plan, t) / POCKET_ANGLE);
    if (k !== last) { out.push({ t, power: 0.2 + 0.5 * clamp01((t - plan.dropAt) / plan.D), kind: 'tick' }); last = k; }
  }
  out.sort((a, b) => a.t - b.t);
  return out;
}

/** Hay más de una casilla de diferencia entre la bola y la meta? (sin «casi»: solo para pruebas) */
export const finalPocket = (plan) => WHEEL_ORDER[((Math.round(plan.target / POCKET_ANGLE) % POCKETS) + POCKETS) % POCKETS];
