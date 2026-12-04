// Las seis escenas son ARREGLOS DISTINTOS DE LA MISMA PIEZA (como hace Balatro: sus 5 temas duran lo mismo, 4:01, porque
// suenan sincronizados y el juego cruza capas). Comparten tempo, forma AABA, armonía y melodía; cambian instrumentos,
// figuras, filtros y mezcla. Por eso una transición nunca corta: en el siguiente compás cada bus cambia de arreglo y su
// nivel/filtro se funden; las capas comunes (contrabajo, piano eléctrico, pad…) siguen tocando.
//
// Generadores: (pos, st, rng) → eventos { i: instrumento, n | notes, s: corchea 0-8, d: corcheas, v: 0-1, o? }.
import { chordAt, rootless, spread, nearestPc, chordTones, scaleNotes, clamp } from './theory.js';
import { melodyFor, isResponse, gapAt, fillLick, skeleton, themeBar } from './score.js';

const same = (a, b) => a.sym === b.sym;

/* ───────────────────────── contrabajo ───────────────────────── */
function bassNote(pc, prev, lo = 28, hi = 50) {
  let n = nearestPc(pc, prev, lo, hi);
  if (n > 45 && n - 12 >= lo && Math.abs(n - 12 - prev) <= 7) n -= 12;   // tirar hacia el registro grave
  if (n < 31 && n + 12 <= hi && prev > 36) n += 12;
  return n;
}
function bass(feel = 'walk', opt = {}) {
  const g = bassGen(feel, opt);
  return (pos, st, rng) => g(pos, st, rng).map((e) => { let n = e.n; while (n > 50) n -= 12; while (n < 28) n += 12; return { ...e, n }; });
}
function bassGen(feel, { skip = 0.15 } = {}) {
  return (pos, st, rng) => {
    const ev = [];
    let prev = st.bass ?? 38;
    const [c1, c2] = pos.chords, split = !same(c1, c2);
    if (feel === 'far') {
      const n = bassNote(c1.bass, prev, 28, 45);
      ev.push({ i: 'bass', n, s: 0, d: split ? 3.6 : 7.5, v: 0.5 + rng() * 0.08, o: { bend: 6, rel: 0.25 } });
      if (split) ev.push({ i: 'bass', n: bassNote(c2.bass, n, 28, 45), s: 4, d: 3.6, v: 0.45, o: { bend: 6, rel: 0.25 } });
      st.bass = n; return ev;
    }
    if (feel === 'pedal') {
      const pedal = pos.sec !== 'B' && pos.sb < 4;
      const n = pedal ? 38 : bassNote(c1.bass, prev, 28, 45);
      ev.push({ i: 'bass', n, s: 0, d: 3.4, v: 0.78 });
      if (rng() < 0.5) ev.push({ i: 'bass', n: n + (pedal ? 12 : 7), s: 3, d: 0.6, v: 0.36 });
      const n2 = pedal ? (rng() < 0.6 ? 38 : 45) : split ? bassNote(c2.bass, n) : n + (rng() < 0.5 ? 7 : -5);
      ev.push({ i: 'bass', n: clamp(n2, 28, 50), s: 4, d: 2.8, v: 0.62 });
      if (pos.phraseEnd) ev.push({ i: 'bass', n: bassNote(pos.next.bass, n2) + 1, s: 7, d: 0.9, v: 0.5 });
      st.bass = n; return ev;
    }
    const beats = feel === 'two' ? [0, 2] : [0, 1, 2, 3];
    for (const b of beats) {
      const s = b * 2;
      const ch = chordAt(pos, s);
      const starts = b === 0 || (b === 2 && split);
      const lastBeforeNext = feel === 'two' ? b === 2 && !split : b === 3;
      const beforeHalf = feel !== 'two' && b === 1 && split;
      let n;
      if (starts) n = bassNote(ch.bass, prev);
      else if (lastBeforeNext || beforeHalf) {
        const tgtCh = beforeHalf ? c2 : pos.next;
        const tgt = bassNote(tgtCh.bass, prev);
        const r = rng();
        if (r < 0.5) n = tgt + (prev > tgt ? 1 : -1);                       // aproximación cromática
        else if (r < 0.78) n = tgt + (tgt + 7 <= 50 && rng() < 0.5 ? 7 : -5); // dominante
        else { const sc = scaleNotes(ch, 28, 50); n = sc.reduce((a, m) => (m !== tgt && Math.abs(m - tgt) < Math.abs(a - tgt) ? m : a), sc[0]); }
      } else {
        const tones = chordTones(ch).map((pc) => nearestPc(pc, prev, 28, 50)).filter((m) => m !== prev);
        const sc = scaleNotes(ch, 28, 50).filter((m) => Math.abs(m - prev) <= 2 && m !== prev);
        const pool = rng() < 0.6 ? tones : sc.length ? sc : tones;
        n = pool.sort((a, b2) => Math.abs(a - prev) - Math.abs(b2 - prev))[Math.floor(rng() * Math.min(2, pool.length))];
      }
      n = clamp(n, 28, 50);
      const len = feel === 'two' ? 3.3 : 1.75;
      ev.push({ i: 'bass', n, s, d: len, v: (b === 0 ? 0.84 : b === 2 ? 0.74 : 0.66) + rng() * 0.08 });
      if (rng() < (feel === 'two' ? skip * 1.6 : skip) && b < 3) ev.push({ i: 'bass', n: rng() < 0.5 ? n : n + (rng() < 0.5 ? 12 : -1), s: s + (feel === 'two' ? 3 : 1), d: 0.55, v: 0.34 });
      prev = n;
    }
    st.bass = prev;
    return ev;
  };
}

/* ───────────────────────── piano eléctrico ───────────────────────── */
const PATTERNS = {
  charleston: [[[0, 1.6], [3, 1]], [[0, 1.6], [3, 1]], [[1, 1], [4, 1.5]], [[0, 0.9], [3, 0.9], [5, 1]], [[2, 1], [5, 1], [7, 1]], [[0, 2.5], [7, 1]], [[3, 1.2], [6, 1.5]]],
  sparse: [[[0, 1.2]], [[0, 1.2], [5, 0.9]], [[1, 1], [6, 1.6]], [[0, 3]]],
};
function comp(style = 'charleston', { lo = 50, hi = 72, vel = 0.55, inst = 'rhodes' } = {}) {
  return (pos, st, rng) => {
    const ev = [];
    const voice = (ch) => (st.voicing = rootless(ch, st.voicing, lo, hi));
    if (style === 'lounge') {
      const [c1, c2] = pos.chords;
      const hits = same(c1, c2) ? [[0, 7.6, c1]] : [[0, 3.7, c1], [4, 3.7, c2]];
      if (pos.cyc >= 1 && same(c1, c2) && rng() < 0.35) { hits[0][1] = 4.5; hits.push([5, 2.5, c1]); }
      for (const [s, d, ch] of hits) {
        const v = voice(ch);
        v.forEach((n, k) => ev.push({ i: inst, n, s: s + k * 0.045, d: d - k * 0.045, v: vel * (0.82 + (k === v.length - 1 ? 0.14 : 0)) + rng() * 0.05, o: { pedal: true } }));
      }
      return ev;
    }
    const list = PATTERNS[style] || PATTERNS.charleston;
    let pat = list[Math.floor(rng() * list.length)];
    if (st.anticipated) pat = pat.filter(([s]) => s !== 0);
    st.anticipated = false;
    for (const [s, d] of pat) {
      const ch = s >= 7 ? pos.next : chordAt(pos, s);
      if (s >= 7) st.anticipated = true;
      const v = voice(ch);
      const acc = s % 2 === 1 ? 1.06 : 1;
      v.forEach((n, k) => ev.push({ i: inst, n, s: s + k * 0.02, d, v: clamp(vel * acc * (0.85 + (k === v.length - 1 ? 0.12 : 0)) + (rng() - 0.5) * 0.08, 0.1, 1) }));
    }
    return ev;
  };
}

/* ───────────────────────── pads ───────────────────────── */
function pad(inst = 'pad', { lo = 50, hi = 77, vel = 0.7, att, wave } = {}) {
  return (pos, st) => {
    const [c1, c2] = pos.chords;
    const hits = same(c1, c2) ? [[0, 8, c1]] : [[0, 4, c1], [4, 4, c2]];
    return hits.map(([s, d, ch]) => {
      st.pad = inst === 'organ' ? rootless(ch, st.pad, lo, hi) : spread(ch, st.pad, lo, hi);
      return { i: inst, notes: st.pad, s, d: d + 0.2, v: vel, o: { att: att ?? (inst === 'organ' ? 0.25 : 0.9), rel: 1.4, wave } };
    });
  };
}

/* ───────────────────────── melodía ───────────────────────── */
function lead(inst, { form = 'full', oct = 0, vel = 0.8, role = 'lead', lo, hi } = {}) {
  return (pos, st, rng) => {
    const resp = isResponse(pos);
    if (role === 'lead' && resp && st.hasLead2) return [];
    if (role === 'lead2' && !resp) return [];
    let ev;
    if (form === 'frag') {                                   // Hold'em: solo las cabezas de frase, ligadas y graves
      if (pos.sb % 2 === 1 && !(pos.sec === 'B' && pos.sb === 7)) return [];
      ev = skeleton(themeBar(pos), 2);
    } else ev = melodyFor(pos, rng, { form });
    return ev.map((e) => {
      const n = e.n + oct;
      const hiN = Math.max(...ev.map((x) => x.n + oct));
      return { i: inst, n: lo ? Math.max(lo, n) : n, s: e.s, d: Math.max(0.3, e.d * (form === 'skeleton' ? 1 : 0.94)), v: clamp(vel * (e.v / 0.8) * (n === hiN ? 1.05 : 0.95) * (e.s % 2 === 0 ? 1 : 0.92) + (rng() - 0.5) * 0.06, 0.1, 1) };
    });
  };
}
/** Doblaje de la melodía a la octava (celesta en la tienda). */
function doubling(inst, oct = 12, vel = 0.4) {
  return (pos, st, rng) => melodyFor(pos, rng, { form: 'play' }).filter((e) => e.d <= 2.5 || e.s % 4 === 0).map((e) => ({ i: inst, n: e.n + oct, s: e.s, d: Math.min(e.d, 1), v: vel }));
}
/** Respuestas del acompañamiento en los huecos de la melodía. */
function fills(inst, { p = 0.6, lo = 62, hi = 81, vel = 0.5 } = {}) {
  return (pos, st, rng) => {
    if (pos.cyc === 0 && pos.sec !== 'B') return [];
    const g = gapAt(pos);
    if (g === null || rng() > p) return [];
    return fillLick(pos, rng, g, lo, hi).map((e) => ({ ...e, i: inst, v: e.v * vel / 0.5 }));
  };
}

/* ───────────────────────── arpa / celesta / campanas ───────────────────────── */
function harpArp({ vel = 0.45, every = 1, lo = 50 } = {}) {
  return (pos, st, rng) => {
    if (pos.bar % every) return [];
    const ev = [];
    const [c1, c2] = pos.chords;
    const halves = same(c1, c2) ? [[0, 8, c1]] : [[0, 4, c1], [4, 4, c2]];
    for (const [s0, len, ch] of halves) {
      const tones = [...new Set([0, 7, ...ch.iv.slice(1)].map((i) => (ch.root + i) % 12))];
      const notes = [];
      for (let m = lo; m <= lo + 26 && notes.length < 9; m++) if (tones.includes(m % 12)) notes.push(m);
      const up = (pos.bar + s0) % 2 === 0;
      const seq = up ? notes : [...notes].reverse();
      for (let k = 0; k < len; k++) ev.push({ i: 'harp', n: seq[k % seq.length], s: s0 + k, d: 6, v: vel * (k === 0 ? 1.1 : 0.85) + rng() * 0.08 });
    }
    return ev;
  };
}
function harpRoll({ vel = 0.4 } = {}) {
  return (pos, st, rng) => {
    if (pos.sb % 4 !== 0) return [];
    const ch = pos.chords[0];
    const v = spread(ch, null, 45, 79);
    return [...v, v[v.length - 1] + 12].map((n, k) => ({ i: 'harp', n, s: k * 0.18, d: 8, v: vel + rng() * 0.08 }));
  };
}
function sparkle({ vel = 0.32, every = [3, 7] } = {}) {
  return (pos, st, rng) => {
    if (!every.includes(pos.sb) || rng() < 0.25) return [];
    const ch = chordAt(pos, 5);
    const tens = [2, 9, 14].map((i) => (ch.root + i) % 12).filter((pc) => scaleNotes(ch, 0, 11).includes(pc) || true);
    const ev = [];
    let n = nearestPc(tens[0], 88);
    for (let k = 0; k < 4; k++) { ev.push({ i: 'celesta', n, s: 4 + k * 0.67, d: 2, v: vel * (1 - k * 0.12), o: { ring: true } }); n = nearestPc(tens[(k + 1) % tens.length], n + 4, 84, 96); }
    return ev;
  };
}
function bellLow({ vel = 0.4 } = {}) {
  return (pos) => (pos.sb === 0 && (pos.sec === 'A1' || pos.sec === 'B') ? [{ i: 'bell', n: nearestPc(pos.chords[0].root, 62, 57, 68), s: 0, d: 8, v: vel }] : []);
}

/* ───────────────────────── batería ───────────────────────── */
function drums(style) {
  return (pos, st, rng) => {
    const ev = [];
    const add = (i, s, v, o) => ev.push({ i, s, d: 1, v: clamp(v + (rng() - 0.5) * 0.07, 0.05, 1), o });
    const fill = pos.sb === 7;
    const bigFill = fill && (pos.sec === 'A2' || pos.sec === 'A3');
    const ridePat = (skipP = 0.85) => {
      for (const [s, v] of [[0, 0.6], [2, 0.72], [4, 0.6], [6, 0.74]]) add('ride', s, v);
      for (const s of [3, 7]) if (rng() < skipP) add('ride', s, 0.48);
      if (rng() < 0.12) add('ride', 5, 0.42);
    };
    if (style === 'brush') {
      for (let b = 0; b < 4; b++) add('swish', b * 2, 0.5, { len: 0.6, pan: b % 2 ? 0.2 : -0.2 });
      ridePat();
      add('hat', 2, 0.55); add('hat', 6, 0.58);
      for (let b = 0; b < 4; b++) add('kick', b * 2, 0.28);
      if (!fill) { add('tap', 2, 0.6); add('tap', 6, 0.64); if (rng() < 0.5) add('tap', 1 + 2 * Math.floor(rng() * 3) + 0.33, 0.3); }
      else {
        add('tap', 2, 0.6);
        const tr = bigFill ? [4, 4.67, 5.33, 6, 6.67, 7.33] : [5.33, 6, 6.67, 7.33];
        tr.forEach((s, k) => add('tap', s, 0.4 + k * 0.06));
        add('kick', 7.33, 0.55);
      }
      if (pos.sb === 0 && pos.sec !== 'A2') add('bell', 0, 0.5);
    } else if (style === 'lounge') {
      add('swish', 0, 0.42, { len: 1 }); add('swish', 4, 0.42, { len: 1 });
      for (const s of [0, 2, 4, 6]) add('ride', s, s % 4 ? 0.62 : 0.55);
      if (rng() < 0.7) add('ride', 7, 0.42);
      add('hat', 2, 0.5); add('hat', 6, 0.5);
      add('kick', 0, 0.48); add('kick', 3, 0.3);
      if (!fill) add('rim', 6, 0.5);
      else { add('rim', 5, 0.42); add('tap', 6, 0.5); add('tap', 6.67, 0.45); add('tap', 7.33, 0.55); }
    } else if (style === 'snap') {
      ridePat(0.95);
      add('snap', 2, 0.6, { pan: 0.42 }); add('snap', 6, 0.64, { pan: -0.38 });
      for (let s = 0; s < 8; s++) add('shaker', s, s % 2 ? 0.48 : 0.3);
      add('hat', 2, 0.48); add('hat', 6, 0.48);
      add('kick', 0, 0.42); add('kick', 4, 0.36);
      if (fill) { add('tap', 5.33, 0.45); add('tap', 6, 0.5); add('tap', 6.67, 0.55); add('tap', 7.33, 0.62); }
    } else if (style === 'half') {
      for (const s of [0, 2, 4, 6]) add('ride', s, 0.48);
      if (rng() < 0.4) add('ride', 7, 0.35);
      if (pos.bar % 2 === 0) add('bell', 0, 0.42);
      add('swish', 0, 0.3, { len: 1 }); add('swish', 4, 0.3, { len: 1 });
      add('kick', 0, 0.55); if (rng() < 0.6) add('kick', 5, 0.3);
      add('hat', 2, 0.38); add('hat', 6, 0.38);
      if (!fill) add('rim', 4, 0.55);
      else { add('rim', 4, 0.5); add('tom', 6, 0.4); add('tom', 7, 0.5); }
    } else if (style === 'air') {
      if (pos.bar % 2 === 0) add('swish', 0, 0.28, { len: 1 });
      if (pos.sb === 0) add('bell', 0, 0.3);
    }
    if (ev.some((e) => e.i === 'kick')) st.kicks = ev.filter((e) => e.i === 'kick').map((e) => e.s);
    return ev;
  };
}

/* ───────────────────────── escenas ─────────────────────────
   part: { gen, lv (nivel del bus), lp (filtro del bus, Hz), hall, plate (envíos), human: { jit s, lay s } } */
const P = (gen, lv, lp = 18000, hall = 0.15, plate = 0.08, human = {}) => ({ gen, lv, lp, hall, plate, human });

export const SCENES = {
  login: {
    swing: { ride: 0.5, mel: 0.5 }, bright: -2.5, gain: 1.3, label: 'íntimo',
    parts: {
      pad: P(pad('pad', { vel: 0.75, lo: 50, hi: 74, att: 1.8 }), 0.64, 950, 0.5, 0.05),
      bass: P(bass('far'), 0.73, 900, 0.25, 0, { jit: 0.012 }),
      lead: P(lead('celesta', { form: 'skeleton', vel: 0.62 }), 1.1, 18000, 0.55, 0.15, { jit: 0.018, lay: 0.02 }),
      keys: P(harpRoll({ vel: 0.32 }), 0.49, 9000, 0.55, 0.1, { jit: 0.01 }),
      color: P(bellLow({ vel: 0.3 }), 0.6, 6000, 0.7, 0),
    },
  },
  menu: {
    swing: { ride: 0.62, mel: 0.58 }, bright: 0, gain: 0.93, label: 'lounge místico',
    parts: {
      pad: P(pad('pad', { vel: 0.6 }), 0.45, 1700, 0.4, 0.05),
      bass: P((pos, st, rng) => (pos.sec === 'B' ? bass('walk', { skip: 0.12 }) : bass('two', { skip: 0.2 }))(pos, st, rng), 0.81, 18000, 0.08, 0, { lay: -0.004 }),
      comp: P(comp('lounge', { vel: 0.5 }), 0.66, 9000, 0.15, 0.22, { jit: 0.006 }),
      lead: P(lead('vibes', { vel: 0.8 }), 1.1, 18000, 0.28, 0.14, { lay: 0.012 }),
      lead2: P(lead('celesta', { role: 'lead2', vel: 0.7 }), 0.75, 18000, 0.3, 0.15),
      drums: P(drums('lounge'), 0.73, 18000, 0.1, 0.08),
      color: P(sparkle({ vel: 0.3 }), 0.68, 18000, 0.45, 0.2),
    },
  },
  tienda: {
    swing: { ride: 0.64, mel: 0.62 }, bright: 2.5, gain: 0.9, label: 'juguetón',
    parts: {
      bass: P(bass('walk', { skip: 0.3 }), 0.78, 18000, 0.06, 0, { lay: -0.005 }),
      comp: P(comp('charleston', { lo: 55, hi: 77, vel: 0.52 }), 0.56, 12000, 0.08, 0.2, { jit: 0.005 }),
      lead: P(lead('vibes', { form: 'play', vel: 0.86 }), 1.13, 18000, 0.18, 0.18, { lay: 0.006 }),
      lead2: P(lead('rhodes', { role: 'lead2', vel: 0.75 }), 1.2, 18000, 0.15, 0.15),
      keys: P(doubling('celesta', 12, 0.42), 0.67, 18000, 0.2, 0.2),
      drums: P(drums('snap'), 0.58, 18000, 0.06, 0.08),
    },
  },
  coleccion: {
    swing: { ride: 0.5, mel: 0.5 }, bright: 0.5, gain: 1.07, label: 'ambiental',
    parts: {
      pad: P(pad('pad', { vel: 0.75, lo: 50, hi: 79, att: 1.6 }), 0.58, 2300, 0.6, 0.08),
      bass: P(bass('far'), 0.66, 1000, 0.25, 0, { jit: 0.01 }),
      keys: P(harpArp({ vel: 0.42 }), 0.56, 18000, 0.5, 0.1, { jit: 0.008 }),
      lead: P(lead('celesta', { form: 'skeleton', vel: 0.6 }), 1.15, 18000, 0.55, 0.15, { jit: 0.015, lay: 0.015 }),
      color: P(bellLow({ vel: 0.35 }), 0.6, 8000, 0.7, 0),
      drums: P(drums('air'), 0.5, 18000, 0.4, 0.05),
    },
  },
  blackjack: {
    swing: { ride: 0.66, mel: 0.62 }, bright: 0.5, gain: 0.93, label: 'jazz noir',
    parts: {
      pad: P(pad('pad', { vel: 0.5 }), 0.43, 1100, 0.35, 0.05),
      bass: P(bass('walk', { skip: 0.18 }), 0.75, 18000, 0.06, 0, { lay: -0.004 }),
      comp: P(comp('charleston', { vel: 0.55 }), 0.55, 9000, 0.1, 0.2, { jit: 0.006 }),
      lead: P(lead('horn', { vel: 0.78, oct: 0 }), 0.8, 18000, 0.22, 0.18, { lay: 0.016, jit: 0.007 }),
      lead2: P(lead('vibes', { role: 'lead2', vel: 0.78 }), 0.85, 18000, 0.25, 0.15),
      color: P(fills('vibes', { p: 0.55, vel: 0.45 }), 0.8, 18000, 0.25, 0.15),
      drums: P(drums('brush'), 0.6, 18000, 0.08, 0.1),
    },
  },
  holdem: {
    swing: { ride: 0.62, mel: 0.6 }, bright: -1.5, gain: 1.15, label: 'cool jazz sigiloso',
    parts: {
      pad: P(pad('organ', { vel: 0.55, lo: 50, hi: 70 }), 0.6, 2400, 0.35, 0.05),
      bass: P(bass('pedal'), 1, 18000, 0.08, 0, { lay: -0.002 }),
      comp: P(comp('sparse', { vel: 0.46, lo: 52, hi: 72 }), 0.6, 7000, 0.15, 0.2, { jit: 0.008 }),
      lead: P(lead('clar', { form: 'frag', oct: -12, vel: 0.72 }), 0.62, 18000, 0.3, 0.12, { lay: 0.02, jit: 0.01 }),
      lead2: P(lead('vibes', { role: 'lead2', vel: 0.62 }), 0.75, 18000, 0.35, 0.15),
      color: P((pos, st, rng) => [...bellLow({ vel: 0.33 })(pos, st, rng), ...sparkle({ vel: 0.22, every: [7] })(pos, st, rng)], 0.5, 18000, 0.6, 0.1),
      drums: P(drums('half'), 0.87, 18000, 0.1, 0.08),
    },
  },
  // Tragaperras «El Oráculo» (agente F): lounge místico y brillante, con arpa, celesta y vibráfono sobre escobillas suaves.
  slots: {
    swing: { ride: 0.6, mel: 0.58 }, bright: 2, gain: 0.95, label: 'oráculo de feria',
    parts: {
      pad: P(pad('pad', { vel: 0.5, lo: 50, hi: 76, att: 1.2 }), 0.42, 2200, 0.5, 0.06),
      bass: P(bass('two', { skip: 0.22 }), 0.74, 12000, 0.1, 0, { lay: -0.004 }),
      comp: P(comp('lounge', { vel: 0.42, lo: 52, hi: 74 }), 0.5, 9000, 0.2, 0.2, { jit: 0.006 }),
      keys: P(harpArp({ vel: 0.4, every: 1 }), 0.55, 18000, 0.5, 0.12, { jit: 0.008 }),
      lead: P(lead('celesta', { form: 'play', vel: 0.74 }), 0.95, 18000, 0.4, 0.16, { lay: 0.01, jit: 0.008 }),
      lead2: P(lead('vibes', { role: 'lead2', vel: 0.68 }), 0.78, 18000, 0.3, 0.15),
      color: P((pos, st, rng) => [...bellLow({ vel: 0.3 })(pos, st, rng), ...sparkle({ vel: 0.26 })(pos, st, rng)], 0.6, 18000, 0.6, 0.15),
      drums: P(drums('half'), 0.5, 18000, 0.14, 0.08),
    },
  },
  // Ruleta «La Rueda del Destino» (agente G): hipnótica y nocturna; arpa y campanas sobre un pedal grave, escobillas muy suaves
  // para que el rodar de la bola y el repique de las fichas queden por encima.
  roulette: {
    swing: { ride: 0.55, mel: 0.55 }, bright: -0.5, gain: 0.95, label: 'rueda del destino',
    parts: {
      pad: P(pad('pad', { vel: 0.55, lo: 48, hi: 72, att: 1.6 }), 0.5, 1800, 0.55, 0.06),
      bass: P(bass('pedal'), 0.8, 14000, 0.12, 0, { lay: -0.003 }),
      comp: P(comp('sparse', { vel: 0.4, lo: 52, hi: 74 }), 0.45, 8000, 0.25, 0.18, { jit: 0.008 }),
      keys: P(harpRoll({ vel: 0.34 }), 0.5, 12000, 0.55, 0.12, { jit: 0.01 }),
      lead: P(lead('vibes', { form: 'frag', vel: 0.66 }), 0.85, 18000, 0.4, 0.16, { lay: 0.014, jit: 0.01 }),
      color: P((pos, st, rng) => [...bellLow({ vel: 0.3 })(pos, st, rng), ...sparkle({ vel: 0.2, every: [5] })(pos, st, rng)], 0.55, 18000, 0.65, 0.12),
      drums: P(drums('air'), 0.55, 18000, 0.3, 0.06),
    },
  },
};
export const SCENE_NAMES = Object.keys(SCENES);
export const PART_NAMES = ['pad', 'bass', 'comp', 'keys', 'lead', 'lead2', 'color', 'drums'];
export const LAYER_NAMES = PART_NAMES;

/** Ruta del router → escena. */
export function sceneForRoute(info) {
  const view = info?.route?.view;
  switch (view) {
    case 'login': return 'login';
    case 'slots': return 'slots';
    case 'shop': return 'tienda';
    case 'collection': return 'coleccion';
    case 'table': case 'offline': return info?.params?.mode === 'holdem' ? 'holdem' : info?.params?.mode === 'roulette' ? 'roulette' : 'blackjack';
    default: return 'menu';
  }
}
