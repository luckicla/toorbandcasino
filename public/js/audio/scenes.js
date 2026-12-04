// Las «bandas»: un arreglo distinto del mismo tema (mismo tempo 96 BPM, misma tonalidad Re, misma rejilla armónica).
// Una escena = qué capas suenan en cada mitad de ciclo (arr), qué toca cada capa en cada compás (layers) y cómo se mezcla (mix).
// Cada función de capa recibe el contexto de compás `c` y devuelve eventos: { i: instrumento, s: paso(0..16), d: pasos, n|notes, v, ... }.
import { STEP, mulberry32, rootMidi, voicing, toneNear } from './theory.js';
import { hookBar, transpose, scaleVel, skeleton, toEighths, anticipate, graceNotes } from './hooks.js';

/* ───────── Utilidades de composición ───────── */
const half = (c, s) => c.ch[s >= 8 ? 1 : 0];
const changes = (c) => c.ch[0] !== c.ch[1];

/** Nota de bajo por código: r fundamental · R octava · 5 quinta · 3 tercera · 7 séptima por debajo. */
function bt(ch, code) {
  const r = rootMidi(ch, 33);
  switch (code) {
    case 'r': return r;
    case 'R': return r + 12;
    case '5': return r + ch.iv[2];
    case '3': return r + ch.iv[1];
    case '7': return r + ch.iv[3] - 12;
    default: return r;
  }
}

/** Reparte una melodía (eventos del hook) en eventos de instrumento con encadenado de glissando. */
function melody(c, ev, inst, extra = {}) {
  let prev = null;
  return ev.map((e) => {
    const o = { i: inst, s: e.s, d: e.d, n: e.n, v: e.v, ...extra };
    if (prev && e.s - (prev.s + prev.d) <= 0.5 && prev.s + prev.d > 0) o.glide = prev.n;
    prev = e;
    return o;
  });
}

/** Mitades del compás como segmentos {ch, s, n} (1 evento por acorde). */
function segs(c) {
  return changes(c) ? [{ ch: c.ch[0], s: 0, n: 8 }, { ch: c.ch[1], s: 8, n: 8 }] : [{ ch: c.ch[0], s: 0, n: 16 }];
}

const pat = (list, fn) => list.map(fn);

/* ───────── MENÚ / HUB (tema principal) ───────── */
const menuArr = [
  ['bass pad arp perc lead fx', 'kick bass pad arp perc lead bell fx'],
  ['kick bass pad arp perc lead bell fx', 'kick bass pad arp perc lead bell fx'],
  ['bass pad arp perc lead bell fx', 'kick bass pad arp perc lead bell fx'],
  ['kick bass pad arp perc lead bell fx', 'kick bass pad arp perc lead bell fx'],
];

const BASS_M0 = [[0, 'r', 6, 1], [8, 'r', 4, 0.8], [12, '5', 3, 0.7]];
const BASS_M1 = [[0, 'r', 3, 1], [3, 'R', 1, 0.5], [6, '5', 2, 0.85], [8, 'r', 3, 0.95], [11, 'R', 1, 0.5], [12, '5', 2, 0.75], [14, '7', 2, 0.7]];
const BASS_M2 = [[0, 'r', 2, 1], [2, 'r', 1, 0.6], [4, '5', 2, 0.85], [6, 'r', 1, 0.6], [8, 'R', 2, 0.95], [10, '5', 1, 0.6], [11, '7', 1, 0.6], [12, 'r', 2, 0.9], [14, 'R', 1, 0.55], [15, '5', 1, 0.5]];

const menu = {
  name: 'menu', trim: 0.63, swing16: 0.1, swing8: 0,
  mix: {
    kick: { lv: 0.389, lp: 20000, hp: 20, rev: 0, room: 0.02, dly: 0 },
    perc: { lv: 0.804, lp: 10500, hp: 160, rev: 0.02, room: 0.2, dly: 0 },
    bass: { lv: 0.245, lp: 9000, hp: 28, rev: 0, room: 0, dly: 0 },
    pad: { lv: 0.279, lp: 7000, hp: 120, rev: 0.4, room: 0, dly: 0 },
    arp: { lv: 1.489, lp: 10000, hp: 200, rev: 0.12, room: 0, dly: 0.28 },
    bell: { lv: 0.381, lp: 12000, hp: 300, rev: 0.4, room: 0, dly: 0.35 },
    lead: { lv: 0.191, lp: 12000, hp: 200, rev: 0.32, room: 0, dly: 0.22 },
    fx: { lv: 0.321, lp: 8000, hp: 80, rev: 0.3, room: 0.1, dly: 0 },
  },
  arr: (c) => menuArr[c.cyc][c.sec],
  auto: (c) => (c.cyc === 0 && c.sec === 0 ? { arp: { lp: 1500 + c.sb * 1100 }, pad: { lp: 1800 + c.sb * 650 } } : null),
  layers: {
    kick(c) {
      const K1 = [[0, 1], [6, 0.65], [10, 0.85]];
      const K2 = [[0, 1], [4, 0.8], [8, 0.95], [10, 0.5], [12, 0.8]];
      let p = (c.sec === 1 && c.cyc >= 1) || c.cyc === 3 ? K2 : K1;
      const ev = pat(p, ([s, v]) => ({ i: 'kick', s, d: 2, v }));
      if (c.sb === 7) ev.push({ i: 'kick', s: 14, d: 1, v: 0.6 }, { i: 'kick', s: 15, d: 1, v: 0.45 });
      return ev;
    },
    perc(c) {
      const ev = [];
      const full = c.cyc >= 1 || c.sec === 1;
      for (let s = 0; s < 16; s++) {
        const acc = [0.6, 0.2, 0.36, 0.22][s % 4] * (c.cyc === 0 && c.sec === 0 ? 0.8 : 1);
        ev.push({ i: 'shaker', s, d: 1, v: acc, pan: s % 2 ? 0.3 : -0.3 });
      }
      if (full) {
        for (const s of [2, 6, 10, 14]) ev.push({ i: 'hat', s, d: 1, v: 0.5, pan: 0.2, open: s === 14 && c.sb % 2 === 1 });
        if (!(c.cyc === 2 && c.sec === 0)) for (const s of [4, 12]) ev.push({ i: 'clap', s, d: 1, v: 0.72 });
        if (c.sb % 2 === 0) ev.push({ i: 'rim', s: 15, d: 1, v: 0.25, f: 2100, pan: -0.3 });
      }
      if (c.sb === 7 && full) {
        for (let k = 0; k < 4; k++) ev.push({ i: 'hat', s: 12 + k, d: 1, v: 0.3 + k * 0.14, pan: k % 2 ? 0.3 : -0.3 });
        ev.push({ i: 'clap', s: 14, d: 1, v: 0.6 }, { i: 'clap', s: 15, d: 1, v: 0.7 });
      }
      return ev;
    },
    bass(c) {
      let p;
      if (c.cyc === 0) p = c.sec === 0 ? (c.sb < 4 ? BASS_M0 : BASS_M1) : (c.sb < 4 ? BASS_M1 : BASS_M2);
      else if (c.cyc === 2) p = c.sec === 0 ? BASS_M0 : (c.sb < 4 ? BASS_M1 : BASS_M2);
      else if (c.cyc === 3) p = BASS_M2;
      else p = c.sec === 0 || c.sb < 4 ? BASS_M1 : BASS_M2;
      return p.map(([s, code, d, v]) => ({ i: 'bass', s, d, n: bt(half(c, s), code), v, style: 'saw' }));
    },
    pad(c) {
      const ev = [];
      for (const sg of segs(c)) {
        const notes = voicing(sg.ch, 50, 72, { skip: [0] });
        const dur = sg.n * STEP + 0.25;
        ev.push({ i: 'pad', s: sg.s, d: sg.n, notes, v: c.cyc === 0 && c.sec === 0 ? 0.6 : 0.75, a: 0.4, r: 1.2, cut: c.cyc >= 1 ? 2200 : 1500, dur });
        if (c.sec === 1 || c.cyc === 2) ev.push({ i: 'choir', s: sg.s, d: sg.n, notes: voicing(sg.ch, 57, 76, { skip: [0] }).slice(-3), v: 0.55, a: 0.8, r: 1.5, vowel: 'o', dur });
      }
      return ev;
    },
    arp(c) {
      const ev = [];
      const rhythm = [0, 3, 6, 8, 11, 14];
      const acc = [1, 0.6, 0.75, 0.9, 0.6, 0.7];
      const seqA = [0, 2, 4, 3, 1, 2], seqB = [0, 1, 2, 3, 4, 3];
      const seq = c.sec === 0 ? seqA : seqB;
      rhythm.forEach((s, k) => {
        if (c.sb === 7 && s >= 11 && c.cyc !== 0) return;
        const t = voicing(half(c, s), 57, 84);
        const n = t[seq[k] % t.length];
        ev.push({ i: 'pluck', s, d: 2, n, v: 0.8 * acc[k], dec: 0.26, pan: k % 2 ? 0.35 : -0.35 });
      });
      return ev;
    },
    bell(c) {
      const ev = [];
      const hk = hookBar(c.cyc, c.sec, c.sb);
      if (c.cyc === 0 && c.sec === 1) {
        ev.push({ i: 'celesta', s: 0, d: 4, n: voicing(c.ch[0], 76, 91).pop(), v: 0.55, ring: 2.6, pan: 0.3 });
        if (changes(c)) ev.push({ i: 'celesta', s: 8, d: 4, n: voicing(c.ch[1], 76, 91).pop(), v: 0.5, ring: 2.2, pan: -0.3 });
      } else if (c.cyc === 1 || c.cyc === 3) {
        for (const e of transpose(hk.filter((x) => x.d >= 3), 12)) ev.push({ i: 'celesta', s: e.s, d: e.d, n: e.n, v: 0.6 * e.v, ring: 1.4, pan: 0.25 });
      } else if (c.cyc === 2) {
        for (const e of transpose(hk.filter((x) => x.d >= 4), 12)) ev.push({ i: 'bell', s: e.s, d: e.d, n: e.n, v: 0.5 * e.v, ring: 3.2, index: 1.1, pan: -0.25 });
      }
      if (c.sb % 4 === 3) {
        const t = voicing(half(c, 12), 72, 95);
        [0, 1, 2, 3].forEach((k) => ev.push({ i: 'celesta', s: 12 + k * 0.75, d: 1, n: t[k % t.length], v: 0.4 + k * 0.08, ring: 1.2, pan: -0.2 + k * 0.13 }));
      }
      return ev;
    },
    lead(c) {
      if (c.cyc === 0 && c.sec === 0 && c.sb < 2) return [];
      const rng = mulberry32(c.bar * 31 + 7);
      let hk = hookBar(c.cyc, c.sec, c.sb);
      let v = 1;
      if (c.cyc === 0) v = c.sec === 0 ? 0.78 : 0.88;
      if (c.cyc === 1 || c.cyc === 3) { hk = graceNotes(anticipate(hk, rng, 0.35), rng, 0.4); v = c.cyc === 3 ? 1 : 0.95; }
      if (c.cyc === 2) v = c.sec === 0 ? 0.8 : 0.95;
      return melody(c, scaleVel(hk, v), 'lead', { timbre: 'oboe' });
    },
    fx(c) {
      const ev = [];
      if (c.sb === 7 && (c.sec === 1 || c.cyc >= 1)) ev.push({ i: 'swell', s: 4, d: 12, dur: 12 * STEP, from: 400, to: 7000, v: c.cyc === 2 ? 0.7 : 0.5 });
      if (c.bb === 0 && c.cyc >= 1) ev.push({ i: 'crash', s: 0, d: 8, v: 0.5, len: 2 });
      if (c.bb === 8) ev.push({ i: 'crash', s: 0, d: 4, v: 0.3, len: 1.2 });
      if (c.bb === 0 && c.cyc === 0 && c.bar < 4) ev.push({ i: 'swell', s: 0, d: 16, dur: 16 * STEP, from: 1800, to: 300, v: 0.35, down: true });
      return ev;
    },
  },
};

/* ───────── LOGIN (íntima y lenta) ───────── */
const login = {
  name: 'login', trim: 0.8, swing16: 0, swing8: 0,
  mix: {
    kick: { lv: 0, lp: 20000, hp: 20, rev: 0, room: 0, dly: 0 },
    perc: { lv: 0, lp: 20000, hp: 160, rev: 0, room: 0, dly: 0 },
    bass: { lv: 0.131, lp: 600, hp: 28, rev: 0.05, room: 0, dly: 0 },
    pad: { lv: 0.520, lp: 3800, hp: 90, rev: 0.55, room: 0, dly: 0 },
    arp: { lv: 0, lp: 12000, hp: 200, rev: 0, room: 0, dly: 0 },
    bell: { lv: 0.556, lp: 12000, hp: 250, rev: 0.6, room: 0, dly: 0.3 },
    lead: { lv: 0.218, lp: 4200, hp: 220, rev: 0.7, room: 0, dly: 0.25 },
    fx: { lv: 0.361, lp: 9000, hp: 100, rev: 0.6, room: 0, dly: 0 },
  },
  arr: (c) => (c.cyc === 0 && c.sec === 0 ? 'pad bell fx' : c.cyc === 0 ? 'pad bell lead fx' : 'pad bass bell lead fx'),
  layers: {
    pad(c) {
      const ev = [];
      for (const sg of segs(c)) {
        const dur = sg.n * STEP + 0.6;
        ev.push({ i: 'choir', s: sg.s, d: sg.n, notes: voicing(sg.ch, 52, 74, { skip: [0] }), v: 0.7, a: 1.1, r: 2, vowel: c.sec === 0 ? 'o' : 'u', dur });
        ev.push({ i: 'organ', s: sg.s, d: sg.n, notes: [rootMidi(sg.ch, 40), rootMidi(sg.ch, 40) + 7], v: 0.5, a: 0.5, r: 1.2, cut: 1600, dur });
      }
      return ev;
    },
    bass(c) {
      return segs(c).map((sg) => ({ i: 'bass', s: sg.s, d: sg.n - 1, n: bt(sg.ch, 'r'), v: 0.75, style: 'sub' }));
    },
    bell(c) {
      const ev = [];
      const seq = [[0, 2, 1, 3], [0, 1, 2, 1], [1, 2, 3, 2], [0, 2, 3, 1]][c.bar % 4];
      [0, 4, 8, 12].forEach((s, k) => {
        const t = voicing(half(c, s), 62, 86, { skip: [0] });
        ev.push({ i: 'celesta', s, d: 4, n: t[seq[k] % t.length], v: k === 0 ? 0.62 : 0.42, ring: 2.2, pan: k % 2 ? 0.35 : -0.35 });
      });
      return ev;
    },
    lead(c) {
      let hk = skeleton(hookBar(c.cyc, c.sec, c.sb), 4, 1.3);
      if (c.cyc === 2) hk = hk.filter((e, k) => k % 2 === 0);
      return melody(c, scaleVel(hk, 0.62), 'lead', { timbre: 'theremin' });
    },
    fx(c) {
      const ev = [];
      if (c.sb === 7) ev.push({ i: 'swell', s: 6, d: 10, dur: 10 * STEP, from: 300, to: 3200, v: 0.3, q: 0.9 });
      if (c.sb === 0 && c.cyc >= 1) ev.push({ i: 'bell', s: 0, d: 8, n: 74, v: 0.35, ring: 4.5, index: 0.8, pan: 0.4 });
      if (c.bb === 0) ev.push({ i: 'swell', s: 0, d: 16, dur: 16 * STEP, from: 1200, to: 250, v: 0.25, down: true });
      return ev;
    },
  },
};

/* ───────── TIENDA (ligera y juguetona) ───────── */
const tienda = {
  name: 'tienda', trim: 0.83, swing16: 0.2, swing8: 0.06,
  mix: {
    kick: { lv: 0.292, lp: 20000, hp: 20, rev: 0, room: 0.03, dly: 0 },
    perc: { lv: 1.225, lp: 10500, hp: 200, rev: 0.02, room: 0.2, dly: 0 },
    bass: { lv: 0.453, lp: 5200, hp: 30, rev: 0, room: 0, dly: 0 },
    pad: { lv: 0.23, lp: 4200, hp: 300, rev: 0.4, room: 0, dly: 0 },
    arp: { lv: 0.862, lp: 11000, hp: 220, rev: 0.2, room: 0, dly: 0.3 },
    bell: { lv: 0.441, lp: 12000, hp: 400, rev: 0.45, room: 0, dly: 0.4 },
    lead: { lv: 0.387, lp: 14000, hp: 240, rev: 0.25, room: 0, dly: 0.2 },
    fx: { lv: 0.395, lp: 16000, hp: 80, rev: 0.3, room: 0.1, dly: 0 },
  },
  arr: (c) => {
    if (c.cyc === 0) return c.sec === 0 ? 'kick perc bass arp pad fx' : 'kick perc bass arp pad bell fx';
    if (c.cyc === 2) return c.sec === 0 ? 'perc bass arp pad bell fx' : 'kick perc bass arp pad bell lead fx';
    return 'kick perc bass arp pad bell lead fx';
  },
  layers: {
    kick(c) {
      const ev = [{ i: 'kick', s: 0, d: 2, v: 0.8, duck: 0.28 }, { i: 'kick', s: 8, d: 2, v: 0.65, duck: 0.28 }];
      if (c.sec === 1) ev.push({ i: 'kick', s: 11, d: 1, v: 0.45, duck: 0.2 });
      return ev;
    },
    perc(c) {
      const ev = [];
      for (let s = 0; s < 16; s += 2) ev.push({ i: 'shaker', s, d: 1, v: s % 4 ? 0.55 : 0.32, f: 7200, dec: 0.05, pan: s % 4 ? 0.3 : -0.3 });
      for (const s of [4, 12]) ev.push({ i: 'snap', s, d: 1, v: 0.7 });
      if (c.cyc >= 1 || c.sec === 1) for (const s of [3, 7, 11, 15]) ev.push({ i: 'hat', s, d: 1, v: 0.32, pan: -0.25 });
      if (c.sb % 2 === 1) ev.push({ i: 'rim', s: 14, d: 1, v: 0.3, f: 2600, pan: 0.3 });
      if (c.sb === 7) for (let k = 0; k < 4; k++) ev.push({ i: 'snap', s: 12 + k, d: 1, v: 0.3 + k * 0.15 });
      return ev;
    },
    bass(c) {
      const P = [[0, 'r', 2, 1], [3, '5', 1, 0.6], [6, 'R', 2, 0.8], [8, 'r', 2, 0.9], [11, '5', 1, 0.6], [14, '3', 2, 0.7]];
      return P.map(([s, code, d, v]) => ({ i: 'bass', s, d, n: bt(half(c, s), code), v, style: 'pluck' }));
    },
    arp(c) {
      const ev = [];
      const seq = [0, 2, 1, 3, 2, 4, 3, 1];
      for (let k = 0; k < 8; k++) {
        const s = k * 2;
        const t = voicing(half(c, s), 62, 88);
        const n = t[seq[k] % t.length];
        ev.push({ i: 'marimba', s, d: 1, n, v: [0.9, 0.5, 0.65, 0.5][k % 4], dec: 0.2, pan: k % 2 ? 0.3 : -0.3 });
      }
      return ev;
    },
    pad(c) {
      const ev = [];
      for (const sg of segs(c)) {
        ev.push({ i: 'organ', s: sg.s, d: sg.n, notes: voicing(sg.ch, 60, 79, { skip: [0] }), v: 0.5, a: 0.04, r: 0.4, cut: 2400, dur: sg.n * STEP * 0.96 });
        if (c.sec === 1 || c.cyc >= 1) for (const s of [6, 14]) {
          if (s < sg.s || s >= sg.s + sg.n) continue;
          ev.push({ i: 'ep', s, d: 2, notes: voicing(sg.ch, 55, 72, { skip: [0] }), v: 0.5, dur: 0.22 });
        }
      }
      return ev;
    },
    bell(c) {
      const hk = hookBar(c.cyc, c.sec, c.sb).filter((e) => e.d >= 2);
      return transpose(hk, 12).map((e) => ({ i: 'celesta', s: e.s, d: 1, n: e.n, v: 0.55 * e.v, ring: 0.85, bright: 1.8, pan: 0.35 }));
    },
    lead(c) {
      return melody(c, scaleVel(hookBar(c.cyc, c.sec, c.sb), 0.7), 'marimba', { dec: 0.4 }).map((e) => ({ ...e, glide: undefined }));
    },
    fx(c) {
      const ev = [];
      if (c.sb === 7) ev.push({ i: 'swell', s: 8, d: 8, dur: 8 * STEP, from: 800, to: 9000, v: 0.4, q: 1 });
      if (c.bb === 0 && c.cyc >= 1) ev.push({ i: 'crash', s: 0, d: 4, v: 0.4, len: 1.4 });
      return ev;
    },
  },
};

/* ───────── COLECCIÓN (ambiental) ───────── */
const coleccion = {
  name: 'coleccion', trim: 0.84, swing16: 0, swing8: 0,
  mix: {
    kick: { lv: 0, lp: 20000, hp: 20, rev: 0, room: 0, dly: 0 },
    perc: { lv: 0, lp: 20000, hp: 160, rev: 0, room: 0, dly: 0 },
    bass: { lv: 0.156, lp: 520, hp: 28, rev: 0.05, room: 0, dly: 0 },
    pad: { lv: 0.260, lp: 3000, hp: 80, rev: 0.7, room: 0, dly: 0 },
    arp: { lv: 0, lp: 12000, hp: 200, rev: 0, room: 0, dly: 0 },
    bell: { lv: 0.424, lp: 11000, hp: 300, rev: 0.75, room: 0, dly: 0.5 },
    lead: { lv: 0.214, lp: 3600, hp: 250, rev: 0.8, room: 0, dly: 0.35 },
    fx: { lv: 0.959, lp: 9000, hp: 100, rev: 0.7, room: 0, dly: 0 },
  },
  arr: (c) => (c.cyc === 1 || c.cyc === 2 ? 'pad bass bell lead fx' : 'pad bass bell fx'),
  layers: {
    pad(c) {
      const ev = [];
      for (const sg of segs(c)) {
        const dur = sg.n * STEP + 1;
        ev.push({ i: 'pad', s: sg.s, d: sg.n, notes: voicing(sg.ch, 48, 79, { skip: [0] }), v: 0.62, a: 1.5, r: 2.8, cut: 1500 + (c.sb % 4) * 160, rate: 0.05, dur });
        ev.push({ i: 'choir', s: sg.s, d: sg.n, notes: voicing(sg.ch, 62, 81, { skip: [0, 2] }).slice(0, 3), v: 0.55, a: 1.6, r: 2.6, vowel: 'u', dur });
      }
      if (c.sb % 2 === 0) ev.push({ i: 'organ', s: 0, d: 32, notes: [38, 45], v: 0.45, a: 1.2, r: 2, cut: 900, dur: 2 * 2.5 + 0.2 });
      return ev;
    },
    bass(c) {
      return segs(c).map((sg) => ({ i: 'bass', s: sg.s, d: sg.n - 1, n: bt(sg.ch, 'r'), v: 0.6, style: 'sub' }));
    },
    bell(c) {
      const ev = [];
      const rng = mulberry32(c.bar * 977 + 13);
      for (let s = 0; s < 16; s += 2) {
        const p = c.sec === 1 ? 0.3 : 0.2;
        if (rng() > p) continue;
        const t = voicing(half(c, s), 67, 93);
        const n = t[Math.floor(rng() * t.length)];
        ev.push({ i: rng() < 0.5 ? 'bell' : 'celesta', s, d: 2, n, v: 0.38 + rng() * 0.3, ring: 3.4, index: 0.9, pan: (rng() - 0.5) * 1.2 });
      }
      if (c.bb % 4 === 0) ev.push({ i: 'bell', s: 0, d: 8, n: 50, v: 0.42, ring: 6, index: 0.6, ratio: 2.76 });
      return ev;
    },
    lead(c) {
      if (c.sb % 2 === 1) return [];
      return melody(c, scaleVel(skeleton(hookBar(c.cyc, c.sec, c.sb), 4, 1.5), 0.5), 'lead', { timbre: 'theremin' });
    },
    fx(c) {
      const ev = [];
      if (c.sb % 2 === 0) ev.push({ i: 'swell', s: 0, d: 32, dur: 5, from: 380 + (c.sb % 4) * 90, to: 1150, v: 0.2, q: 0.8 });
      if (c.bb === 0 && c.cyc >= 1) ev.push({ i: 'gong', s: 0, d: 16, n: 38, v: 0.32, ring: 7 });
      return ev;
    },
  },
};

/* ───────── BLACKJACK (swing y bajo caminante) ───────── */
function walking(c) {
  const rng = mulberry32(c.bar * 131 + 5);
  const ev = [];
  for (let b = 0; b < 4; b++) {
    const s = b * 4;
    const ch = half(c, s);
    const appr = b === 3 ? bt(c.nextCh, 'r') : (b === 1 && changes(c) ? bt(c.ch[1], 'r') : null);
    let n;
    if (b === 0) n = bt(ch, 'r');
    else if (appr !== null) n = appr + (rng() < 0.5 ? -1 : 1);
    else if (b === 1) n = rng() < 0.5 ? bt(ch, '3') : bt(ch, '5');
    else n = rng() < 0.5 ? bt(ch, '5') : bt(ch, 'R');
    while (n > 49) n -= 12;
    while (n < 31) n += 12;
    ev.push({ i: 'bass', s, d: 3.6, n, v: b === 0 ? 1 : 0.8, style: 'pluck' });
  }
  return ev;
}

const blackjack = {
  name: 'blackjack', trim: 0.72, swing16: 0, swing8: 0.28,
  mix: {
    kick: { lv: 0.536, lp: 20000, hp: 20, rev: 0, room: 0.03, dly: 0 },
    perc: { lv: 0.699, lp: 10500, hp: 200, rev: 0.02, room: 0.18, dly: 0 },
    bass: { lv: 0.520, lp: 3800, hp: 30, rev: 0, room: 0, dly: 0 },
    pad: { lv: 0.426, lp: 3200, hp: 120, rev: 0.4, room: 0, dly: 0 },
    arp: { lv: 0.695, lp: 9000, hp: 180, rev: 0.25, room: 0, dly: 0.12 },
    bell: { lv: 0.434, lp: 15000, hp: 320, rev: 0.4, room: 0, dly: 0.3 },
    lead: { lv: 0.201, lp: 9000, hp: 220, rev: 0.3, room: 0, dly: 0.2 },
    fx: { lv: 0.395, lp: 16000, hp: 80, rev: 0.3, room: 0.1, dly: 0 },
  },
  arr: (c) => {
    if (c.cyc === 0) return c.sec === 0 ? 'kick perc bass arp pad fx' : 'kick perc bass arp pad bell lead fx';
    if (c.cyc === 2) return c.sec === 0 ? 'perc bass arp pad bell fx' : 'kick perc bass arp pad bell lead fx';
    return 'kick perc bass arp pad bell lead fx';
  },
  layers: {
    kick() {
      return [{ i: 'kick', s: 0, d: 2, v: 0.8, duck: 0.3 }, { i: 'kick', s: 8, d: 2, v: 0.62, duck: 0.3 },
        { i: 'kick', s: 4, d: 1, v: 0.2, duck: 0.1 }, { i: 'kick', s: 12, d: 1, v: 0.22, duck: 0.1 }];
    },
    perc(c) {
      const ev = [];
      [[0, 0.6], [4, 0.46], [6, 0.38], [8, 0.6], [12, 0.46], [14, 0.38]].forEach(([s, v]) => ev.push({ i: 'hat', s, d: 1, v, dec: 0.09, pan: s % 8 ? 0.2 : -0.2 }));
      for (const s of [4, 12]) ev.push({ i: 'brush', s, d: 2, v: 0.7, len: 0.2 });
      if (c.sec === 1 || c.cyc >= 1) for (let s = 0; s < 16; s += 2) ev.push({ i: 'shaker', s, d: 1, v: s % 4 ? 0.34 : 0.2, f: 7000, pan: -0.2 });
      if (c.sb % 2 === 1) ev.push({ i: 'rim', s: 14, d: 1, v: 0.26, f: 1500, pan: 0.3 });
      if (c.sb === 7) ev.push({ i: 'brush', s: 13, d: 1, v: 0.5, len: 0.12 }, { i: 'brush', s: 14, d: 1, v: 0.6, len: 0.12 }, { i: 'brush', s: 15, d: 1, v: 0.7, len: 0.12 });
      return ev;
    },
    bass(c) {
      if (c.cyc === 2 && c.sec === 0) return segs(c).map((sg) => ({ i: 'bass', s: sg.s, d: sg.n - 1, n: bt(sg.ch, 'r'), v: 0.85, style: 'pluck' }));
      return walking(c);
    },
    arp(c) {
      const ev = [];
      const rng = mulberry32(c.bar * 59 + 3);
      const steps = c.sec === 1 || c.cyc >= 1 ? [0, 6, 10] : [0, 6];
      steps.forEach((s, k) => {
        const ch = half(c, s);
        ev.push({ i: 'ep', s, d: k === 0 ? 4 : 2, notes: voicing(ch, 52, 71, { skip: [0] }), v: k === 0 ? 0.62 : 0.5, dur: k === 0 ? 0.45 : 0.25 });
      });
      if (rng() < 0.3) ev.push({ i: 'ep', s: 14, d: 2, notes: voicing(half(c, 14), 52, 71, { skip: [0] }), v: 0.4, dur: 0.22 });
      return ev;
    },
    pad(c) {
      return segs(c).map((sg) => ({ i: 'organ', s: sg.s, d: sg.n, notes: voicing(sg.ch, 48, 67, { skip: [0] }), v: 0.5, a: 0.05, r: 0.3, cut: 1800, dur: sg.n * STEP * 0.98 }));
    },
    bell(c) {
      const ev = [];
      if (c.sb % 4 === 3) {
        const t = voicing(half(c, 12), 76, 96);
        [0, 1, 2].forEach((k) => ev.push({ i: 'celesta', s: 12 + k * 1.33, d: 1, n: t[(k * 2) % t.length], v: 0.5, ring: 1.1, pan: k * 0.3 - 0.3 }));
      }
      if (c.sb === 0) ev.push({ i: 'bell', s: 0, d: 4, n: voicing(c.ch[0], 84, 100).pop(), v: 0.4, ring: 2.2, pan: 0.3 });
      return ev;
    },
    lead(c) {
      if (c.cyc === 2 && c.sec === 0) return [];
      const hk = toEighths(hookBar(c.cyc, c.sec, c.sb));
      return melody(c, scaleVel(hk, c.cyc === 0 ? 0.7 : 0.82), 'lead', { timbre: 'oboe' });
    },
    fx(c) {
      const ev = [];
      if (c.sb === 7) ev.push({ i: 'swell', s: 8, d: 8, dur: 8 * STEP, from: 500, to: 8000, v: 0.4 });
      if (c.bb === 0 && c.cyc >= 1) ev.push({ i: 'crash', s: 0, d: 4, v: 0.4, len: 1.4 });
      return ev;
    },
  },
};

/* ───────── HOLD'EM (tenso, lento, sigiloso: medio tiempo) ───────── */
const holdem = {
  name: 'holdem', trim: 0.8, swing16: 0, swing8: 0,
  mix: {
    kick: { lv: 0.367, lp: 400, hp: 20, rev: 0, room: 0.05, dly: 0 },
    perc: { lv: 1.103, lp: 9000, hp: 400, rev: 0.12, room: 0.25, dly: 0 },
    bass: { lv: 0.197, lp: 700, hp: 28, rev: 0.05, room: 0, dly: 0 },
    pad: { lv: 0.264, lp: 2400, hp: 100, rev: 0.6, room: 0, dly: 0 },
    arp: { lv: 0.455, lp: 9000, hp: 400, rev: 0.6, room: 0, dly: 0.4 },
    bell: { lv: 0, lp: 12000, hp: 300, rev: 0.5, room: 0, dly: 0.3 },
    lead: { lv: 0.171, lp: 3600, hp: 200, rev: 0.7, room: 0, dly: 0.3 },
    fx: { lv: 0.269, lp: 9000, hp: 60, rev: 0.5, room: 0.1, dly: 0 },
  },
  arr: (c) => (c.cyc === 0 && c.sec === 0 ? 'kick perc bass pad fx' : c.cyc === 2 ? 'kick perc bass pad arp lead fx' : 'kick perc bass pad arp lead fx'),
  layers: {
    kick(c) {
      const ev = [{ i: 'kick', s: 0, d: 2, v: 0.95, style: 'heart', duck: 0.35 }, { i: 'kick', s: 3, d: 2, v: 0.6, style: 'heart', duck: 0.2 }];
      if (c.cyc >= 1 || c.sec === 1) ev.push({ i: 'kick', s: 8, d: 2, v: 0.6, style: 'heart', duck: 0.2 }, { i: 'kick', s: 11, d: 2, v: 0.4, style: 'heart', duck: 0.12 });
      return ev;
    },
    perc(c) {
      const ev = [];
      [0, 4, 8, 12].forEach((s, k) => ev.push({ i: 'rim', s, d: 1, v: k % 2 ? 0.2 : 0.3, f: k % 2 ? 1450 : 1900, dec: 0.03, pan: k % 2 ? 0.45 : -0.45 }));
      if (c.sb % 4 === 3) ev.push({ i: 'brush', s: 13, d: 2, v: 0.5, len: 0.4 });
      if (c.sb === 7) ev.push({ i: 'timp', s: 12, d: 4, n: 38, v: 0.7, ring: 1.4 }, { i: 'timp', s: 14, d: 2, n: 38, v: 0.5, ring: 1.2 });
      else if (c.sb === 3) ev.push({ i: 'timp', s: 8, d: 4, n: 45, v: 0.5, ring: 1.2 });
      return ev;
    },
    bass(c) {
      return segs(c).map((sg) => ({ i: 'bass', s: sg.s, d: sg.n - 1.5, n: bt(sg.ch, 'r'), v: 0.85, style: 'sub' }));
    },
    pad(c) {
      const ev = [];
      for (const sg of segs(c)) {
        const dur = sg.n * STEP + 0.4;
        ev.push({ i: 'pad', s: sg.s, d: sg.n, notes: voicing(sg.ch, 45, 67, { skip: [] }), v: 0.62, a: 1.1, r: 2, cut: 1000 + c.sb * 80, rate: 0.03, dur });
        if (c.sb < 2 || c.sb === 7) ev.push({ i: 'choir', s: sg.s, d: sg.n, notes: [rootMidi(sg.ch, 57) + 1, rootMidi(sg.ch, 57) + 7], v: 0.3, a: 1.4, r: 2, vowel: 'o', dur });
      }
      return ev;
    },
    arp(c) {
      const ev = [];
      if (c.sb % 2 === 0) {
        const t = voicing(half(c, 0), 69, 93);
        ev.push({ i: 'bell', s: 0, d: 8, n: t[t.length - 1], v: 0.42, ring: 3.6, index: 1.2, ratio: 3.5, pan: 0.4 });
        ev.push({ i: 'bell', s: 11, d: 4, n: t[Math.max(0, t.length - 3)], v: 0.3, ring: 3, index: 1.1, pan: -0.4 });
      }
      return ev;
    },
    lead(c) {
      if (c.sb % 4 < 2) return [];
      return melody(c, scaleVel(transpose(skeleton(hookBar(c.cyc, c.sec, c.sb), 4, 1.5), -12), 0.7), 'lead', { timbre: 'theremin' });
    },
    fx(c) {
      const ev = [];
      if (c.sb === 7) ev.push({ i: 'swell', s: 4, d: 12, dur: 12 * STEP, from: 180, to: 2600, v: 0.55, q: 1.1 });
      if (c.bb === 0 && c.cyc >= 1) ev.push({ i: 'boom', s: 0, d: 16, v: 0.55, ring: 2 });
      if (c.sb === 0) ev.push({ i: 'swell', s: 0, d: 16, dur: 16 * STEP, from: 900, to: 220, v: 0.3, down: true });
      return ev;
    },
  },
};

export const SCENES = { menu, login, tienda, coleccion, blackjack, holdem };
export const SCENE_NAMES = Object.keys(SCENES);
export const LAYER_NAMES = ['kick', 'perc', 'bass', 'pad', 'arp', 'bell', 'lead', 'fx'];

/** Ruta del router → escena. */
export function sceneForRoute(info) {
  const view = info?.route?.view;
  switch (view) {
    case 'login': return 'login';
    case 'shop': return 'tienda';
    case 'collection': return 'coleccion';
    case 'table': return 'blackjack';
    case 'offline': return info?.params?.mode === 'holdem' ? 'holdem' : 'blackjack';
    default: return 'menu';
  }
}
