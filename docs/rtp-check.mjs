// Verificación de RTP de «El Oráculo» (tragaperras) y «La Rueda del Destino» (ruleta europea).
// Uso:  node docs/rtp-check.mjs [--exact] [--spins=2000000]
//   --exact   enumera las 32^5 = 33 554 432 posiciones de rodillo (≈5 s): RTP de líneas y de bonus EXACTOS.
//   --spins   simulación Monte Carlo completa (líneas + bonus + bote) con PRNG semilla fija.
// Sin dependencias. El agente F debe copiar STRIPS/PAY/LINES/BONUS_CARDS a shared/slots.js (mismo contenido).

export const L = 32;
// Una cadena por rodillo (anillo de 32 posiciones; se ven 3 consecutivas: i, i+1, i+2).
// S=sun T=star M=moon K=skull C=candle U=cups W=swords O=coins F=fool(comodín, rodillos 2-4) R=wheel(dispersor)
export const STRIPS = [
  'OMUOCWCOKOWTCTWMRKWOUOSKMWUWUCOU',
  'KOCOWUMUFOWRWOUSWTMCOTOKOWKFMUCF',
  'UKTMWKOMUKCFWOUROCUWSFOWOFOTCWMO',
  'CMUFOKOUMCRWKUTOKOFWMOCTWOWSOUWF',
  'WCWOUCUKWOKCMWOSMUWOUKWCTOMOTORU',
];
export const SYMBOL = { S: 'sun', T: 'star', M: 'moon', K: 'skull', C: 'candle', U: 'cups', W: 'swords', O: 'coins', F: 'fool', R: 'wheel' };
// Pagos en múltiplos de la apuesta POR LÍNEA, por nº de símbolos iguales consecutivos desde el rodillo 1.
export const PAY = {
  S: { 2: 2, 3: 50, 4: 200, 5: 1000 },
  T: { 2: 1, 3: 30, 4: 100, 5: 400 },
  M: { 3: 20, 4: 60, 5: 250 },
  K: { 3: 12, 4: 40, 5: 150 },
  C: { 3: 8, 4: 25, 5: 100 },
  U: { 3: 6, 4: 15, 5: 60 },
  W: { 3: 4, 4: 10, 5: 40 },
  O: { 2: 1, 3: 3, 4: 8, 5: 30 },
};
export const LINES = [[1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2],[0,0,1,2,2],[2,2,1,0,0],[1,0,0,0,1],[1,2,2,2,1],[0,1,1,1,2]];
// Tirada del Destino: 9 cartas boca abajo (valores en múltiplos de la APUESTA TOTAL); se eligen 3/4/5 según nº de Ruedas (3/4/5).
export const BONUS_CARDS = [2, 2, 4, 4, 6, 8, 12, 22, 50];
export const BONUS_PICKS = { 3: 3, 4: 4, 5: 5 };
// Bote: por Óbolo apostado, prob. de disparo 1/500 000; 2,5 % de cada apuesta entra al bote; semilla 1000 (la pone la casa).
export const JACKPOT = { perObolo: 1 / 500_000, contribution: 0.025, seed: 1000 };

// ---------- evaluación pura (la misma lógica que irá a shared/slots.js y a SQL) ----------
export function gridFromStops(stops) {
  return stops.map((s, r) => [0, 1, 2].map((k) => STRIPS[r][(s + k) % L]));
}
/** grid[reel][row] -> {lines:[{line,sym,count,mult}], lineMult (suma de múltiplos por línea), wheels} */
export function evaluate(grid, nLines = 10) {
  const wins = []; let sum = 0;
  for (let li = 0; li < nLines; li++) {
    const ln = LINES[li]; const f = grid[0][ln[0]];
    if (f === 'R' || f === 'F') continue;
    let n = 1;
    for (let r = 1; r < 5; r++) { const s = grid[r][ln[r]]; if (s === f || s === 'F') n++; else break; }
    const m = PAY[f]?.[n];
    if (m) { wins.push({ line: li + 1, sym: f, count: n, mult: m }); sum += m; }
  }
  let wheels = 0; for (const col of grid) for (const s of col) if (s === 'R') wheels++;
  return { wins, lineMult: sum, wheels };
}

// ---------- exacto ----------
function exact() {
  const ids = {}; let n = 0;
  const codes = STRIPS.map((s) => [...s].map((x) => (x in ids ? ids[x] : (ids[x] = n++))));
  const pay = new Float64Array(n * 6);
  for (const [k, v] of Object.entries(PAY)) for (const [c, m] of Object.entries(v)) pay[ids[k] * 6 + Number(c)] = m;
  const F = ids.F, R = ids.R; const g = new Int8Array(15);
  const hist = new Map(); const wh = [0, 0, 0, 0, 0, 0]; let tot = 0;
  for (let a = 0; a < L; a++) { for (let r = 0; r < 3; r++) g[r] = codes[0][(a + r) % L];
  for (let b = 0; b < L; b++) { for (let r = 0; r < 3; r++) g[3 + r] = codes[1][(b + r) % L];
  for (let c = 0; c < L; c++) { for (let r = 0; r < 3; r++) g[6 + r] = codes[2][(c + r) % L];
  for (let d = 0; d < L; d++) { for (let r = 0; r < 3; r++) g[9 + r] = codes[3][(d + r) % L];
  for (let e = 0; e < L; e++) { for (let r = 0; r < 3; r++) g[12 + r] = codes[4][(e + r) % L];
    let w = 0, t = 0;
    for (let i = 0; i < 15; i++) if (g[i] === R) w++;
    for (let li = 0; li < 10; li++) { const ln = LINES[li]; const f = g[ln[0]]; if (f === R || f === F) continue;
      let k = 1; for (let r = 1; r < 5; r++) { const s = g[r * 3 + ln[r]]; if (s === f || s === F) k++; else break; }
      t += pay[f * 6 + k]; }
    hist.set(t, (hist.get(t) || 0) + 1); wh[w]++; tot++;
  }}}}}
  return { hist, wh, tot };
}
const sumCards = BONUS_CARDS.reduce((a, b) => a + b, 0);
const meanCard = sumCards / BONUS_CARDS.length;

function reportExact() {
  const { hist, wh, tot } = exact();
  let ev = 0, hit = 0, ge = 0, m2 = 0;
  for (const [k, v] of hist) { ev += k * v; m2 += k * k * v; if (k > 0) hit += v; if (k >= 10) ge += v; }
  const lineRtp = ev / tot / 10;                       // sobre apuesta total (10 líneas)
  const varLine = (m2 / tot - (ev / tot) ** 2) / 100;  // en múltiplos de la apuesta total
  const p = (k) => wh[k] / tot;
  const bonusRtp = meanCard * (3 * p(3) + 4 * p(4) + 5 * p(5));
  const jackRtp = (JACKPOT.seed + JACKPOT.contribution / JACKPOT.perObolo) * JACKPOT.perObolo;
  console.log('--- EXACTO (10 líneas, 33 554 432 combinaciones) ---');
  console.log('RTP líneas        :', (lineRtp * 100).toFixed(3), '%');
  console.log('P(Ruedas 3/4/5)   :', p(3), p(4), p(5), ' => bonus 1 de cada', (1 / (p(3) + p(4) + p(5))).toFixed(1));
  console.log('RTP bonus         :', (bonusRtp * 100).toFixed(3), '%');
  console.log('RTP bote          :', (jackRtp * 100).toFixed(3), '% (2,5 % aportado + 0,2 % semilla)');
  console.log('RTP TOTAL         :', ((lineRtp + bonusRtp + jackRtp) * 100).toFixed(3), '%');
  console.log('P(algún pago de línea > 0):', (hit / tot).toFixed(4), ' P(pago de línea >= apuesta total):', (ge / tot).toFixed(4));
  console.log('Desv. típica de líneas (x apuesta total):', Math.sqrt(varLine).toFixed(3));
  return { hist, tot };
}

// ---------- Monte Carlo completo ----------
function xorshift(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function monteCarlo(spins, perLine = 5, nLines = 10) {
  const rnd = xorshift(20261204); const rint = (n) => Math.floor(rnd() * n);
  const bet = perLine * nLines; let wagered = 0, paid = 0, pool = JACKPOT.seed, jackHits = 0, bonusHits = 0, hits = 0, big = 0;
  let sumSq = 0, wonSpins = 0;
  for (let i = 0; i < spins; i++) {
    const stops = [rint(L), rint(L), rint(L), rint(L), rint(L)];
    const ev = evaluate(gridFromStops(stops), nLines);
    let win = ev.lineMult * perLine;
    if (ev.wheels >= 3) { // Tirada del Destino
      bonusHits++;
      const picks = BONUS_PICKS[Math.min(5, ev.wheels)];
      const deck = BONUS_CARDS.slice(); let b = 0;
      for (let k = 0; k < picks; k++) b += deck.splice(rint(deck.length), 1)[0];
      win += b * bet;
    }
    wagered += bet; pool += bet * JACKPOT.contribution;
    if (rnd() < bet * JACKPOT.perObolo) { win += Math.floor(pool); pool = JACKPOT.seed; jackHits++; }
    paid += win; sumSq += (win / bet) ** 2; if (win > 0) hits++; if (win >= bet) big++;
  }
  console.log(`--- MONTE CARLO ${spins.toLocaleString('es')} tiradas, ${nLines} líneas x ${perLine} (apuesta ${bet}) ---`);
  console.log('RTP total simulado:', ((paid / wagered) * 100).toFixed(2), '% | bonus:', bonusHits, '| bote:', jackHits,
    '| P(pago>0):', (hits / spins).toFixed(3), '| P(pago>=apuesta):', (big / spins).toFixed(3),
    '| desv.típ. (x apuesta):', Math.sqrt(sumSq / spins - (paid / wagered) ** 2).toFixed(2));
  return paid / wagered;
}

// ---------- ruleta europea ----------
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const WHEEL_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const BETS = { // kind -> {pays (a 1), nums(...)}
  straight: { pays: 35 }, split: { pays: 17 }, street: { pays: 11 }, corner: { pays: 8 }, sixline: { pays: 5 },
  dozen: { pays: 2 }, column: { pays: 2 }, red: { pays: 1 }, black: { pays: 1 }, odd: { pays: 1 }, even: { pays: 1 }, low: { pays: 1 }, high: { pays: 1 },
};
export function coverage(kind, arg) {
  const n = (f) => Array.from({ length: 36 }, (_, i) => i + 1).filter(f);
  switch (kind) {
    case 'red': return n((x) => RED.has(x)); case 'black': return n((x) => !RED.has(x));
    case 'odd': return n((x) => x % 2 === 1); case 'even': return n((x) => x % 2 === 0);
    case 'low': return n((x) => x <= 18); case 'high': return n((x) => x >= 19);
    case 'dozen': return n((x) => Math.ceil(x / 12) === arg); case 'column': return n((x) => ((x - 1) % 3) + 1 === arg);
    default: return arg;
  }
}
function rouletteReport() {
  console.log('--- RULETA EUROPEA (exacto) ---');
  for (const [kind, arg, count] of [['straight', [17], 1], ['split', [1, 2], 2], ['street', [1, 2, 3], 3], ['corner', [1, 2, 4, 5], 4], ['sixline', [1, 2, 3, 4, 5, 6], 6],
    ['dozen', 1, 12], ['column', 1, 12], ['red', 0, 18], ['odd', 0, 18], ['low', 0, 18]]) {
    const cov = coverage(kind, arg); if (cov.length !== count) throw new Error('cobertura ' + kind);
    const rtp = (cov.length / 37) * (BETS[kind].pays + 1);
    console.log(kind.padEnd(9), 'cubre', String(cov.length).padStart(2), 'nº | P =', `${cov.length}/37`, '| paga', BETS[kind].pays + ':1 | RTP', (rtp * 100).toFixed(3) + ' %');
  }
  // simulación
  const rnd = xorshift(77); let w = 0, p = 0; const N = 2_000_000;
  for (let i = 0; i < N; i++) { const r = Math.floor(rnd() * 37); w += 10; if (r >= 1 && r <= 18) p += 20; }
  console.log('Simulación 2 M giros (apuesta a «falta» 1-18):', ((p / w) * 100).toFixed(2), '% (esperado 97,30 %)');
}

import { pathToFileURL } from 'node:url';
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
if (args.exact) reportExact();
monteCarlo(Number(args.spins) || 2_000_000);
monteCarlo(Number(args.spins) || 2_000_000, 1, 1);
rouletteReport();
}
