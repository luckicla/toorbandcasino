// Metadatos visuales de arcanos (shared/arcana-visual.js): cobertura completa y fidelidad al motor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCANA, ARCANA_IDS } from '../shared/arcana.js';
import { arcanaVisual, omenVisual, parseTag, TAG_INFO, TARGET_INFO, REQ_INFO } from '../shared/arcana-visual.js';
import { mulberry32 } from '../shared/engine/rng.js';
import * as BJ from '../shared/engine/blackjack.js';
import * as HE from '../shared/engine/holdem.js';

const CARD = /^(?:\?|(?:10|[2-9JQKA])[SHDC])[*!~]?$/;

test('arcana-visual: cobertura 22 × modo × orientación × nivel y datos bien formados', () => {
  assert.equal(ARCANA_IDS.length, 22);
  for (const a of ARCANA) {
    for (const mode of ['bj', 'holdem']) {
      for (const o of ['upright', 'reversed']) {
        for (const L of [1, 2, 3]) {
          const v = arcanaVisual(a.id, mode, o, L);
          const w = `${a.id}/${mode}/${o}/${L}`;
          assert.ok(v, w);
          assert.ok(TARGET_INFO[v.target], `${w}: objetivo`);
          for (const r of v.req) assert.ok(REQ_INFO[r], `${w}: requisito ${r}`);
          assert.ok(v.tags.length >= 1 && v.tags.length <= 4, `${w}: tags`);
          for (const t of v.tags) assert.ok(TAG_INFO[t.k], `${w}: tag ${t.k}`);
          assert.ok(v.demo.length >= 1, `${w}: demo`);
          for (const l of v.demo) {
            assert.ok(['you', 'rival', 'dealer', 'board', 'deck'].includes(l.who), `${w}: carril ${l.who}`);
            for (const c of [...l.before, ...l.after]) assert.match(c, CARD, `${w}: carta ${c}`);
            for (const t of l.fx) assert.ok(TAG_INFO[t.k], `${w}: fx ${t.k}`);
          }
          assert.ok(!/NaN|undefined|\{[nL]/.test(v.text), `${w}: texto sin plantillas sin resolver`);
          assert.ok(v.tags.every((t) => !/NaN|undefined/.test(t.label)), `${w}: etiquetas`);
        }
      }
      const om = omenVisual(a.id, mode);
      assert.ok(om.tags.length >= 1, `${a.id}: presagio ${mode}`);
    }
  }
  assert.equal(parseTag('bonus:+n%', 25).label, 'Extra +25%');
  assert.equal(parseTag('draw:n', 2).label, 'Robar ×2');
});

// Reúne las entradas `legal.arcana` que el motor da en turnos reales y contrasta objetivo/orientación.
function collect(Eng, mode, seed, group) {
  const rng = mulberry32(seed);
  const mk = (id, arcana = []) => ({ id, name: id, chips: 5000, arcana, bot: false });
  const players = [mk('a', group.map((id) => ({ id, level: 3 }))), mk('b'), mk('c')];
  let S = Eng.createGame({ players, config: mode === 'blackjack' ? { minBet: 10, maxBet: 500 } : { smallBlind: 5, bigBlind: 10 }, seed });
  const seen = [];
  for (let hand = 0; hand < 3; hand++) {
    const r = Eng.startHand(S, rng);
    S = r.state;
    for (const p of S.players) p.rest = {};
    let guard = 0;
    while (guard++ < 80) {
      const pd = Eng.pending(S);
      if (mode === 'blackjack' && pd.phase === 'betting' && pd.waiting?.length) {
        for (const id of pd.waiting) S = Eng.applyAction(S, id, { type: 'bet', amount: 50 }, rng).state;
        continue;
      }
      if (pd.handOver || !pd.playerId) break;
      if (pd.playerId === 'a') {
        const v = Eng.view(S, 'a');
        for (const en of v.you.legal.arcana || []) seen.push({ en, level: 3 });
        const act = mode === 'blackjack' ? { type: 'stand' } : v.you.legal.check ? { type: 'check' } : { type: 'call' };
        S = Eng.applyAction(S, 'a', act, rng).state;
      } else {
        const act = Eng.timeoutAction(S, pd.playerId);
        S = Eng.applyAction(S, pd.playerId, act, rng).state;
      }
    }
  }
  return seen;
}

test('arcana-visual: el objetivo coincide con lo que el motor permite elegir', () => {
  const groups = [];
  for (let i = 0; i < ARCANA_IDS.length; i += 3) groups.push(ARCANA_IDS.slice(i, i + 3));
  for (const [name, Eng, mode] of [['blackjack', BJ, 'bj'], ['holdem', HE, 'holdem']]) {
    const verified = new Set();
    for (const group of groups) {
      for (let seed = 1; seed <= 6; seed++) {
        for (const { en } of collect(Eng, name, seed, group)) {
          for (const [o, key] of [['upright', 'uprightTargets'], ['reversed', 'targets']]) {
            if (!en[o]) continue; // no invocable ahora: no hay información de objetivo
            const v = arcanaVisual(en.id, mode, o, 3);
            const t = en[key] || [];
            const w = `${name}/${en.id}/${o}`;
            if (v.target === 'rival') assert.ok(t.length > 0 && t.every((x) => x !== 'dealer'), `${w}: debería ser rival, motor: ${t}`);
            else if (v.target === 'dealer') assert.deepEqual(t, ['dealer'], `${w}: debería ser banca`);
            else assert.equal(t.length, 0, `${w}: objetivo ${v.target} pero el motor pide ${t}`);
            verified.add(w);
          }
        }
      }
    }
    assert.ok(verified.size >= 30, `${name}: solo ${verified.size} combinaciones contrastadas`);
  }
});
