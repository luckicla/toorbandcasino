// Caché del arte (shared/art/cache.js): determinismo, ids únicos por copia y límites de memoria.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoArt, uniquifyIds, svgIds, hasText, svgImageUrl } from '../shared/art/cache.js';
import { arcanaSVG, arcanaArt, ARCANA_IDS } from '../shared/art/arcana.js';
import { deckPreviewSVG, deckCardSVG } from '../shared/art/decks.js';
import { DECKS } from '../shared/decks.js';

// Numera los ids por orden de aparición: dos SVG iguales salvo ids quedan idénticos.
function canon(svg) {
  const ids = [...svgIds(svg)];
  const map = new Map(ids.map((id, i) => [id, 'I' + i]));
  let out = svg.replace(/(\bid="|url\(#|href="#)([A-Za-z_][\w:.\-]*)/g, (a, p, n) => (map.has(n) ? p + map.get(n) : a));
  // Barajas exóticas: <style> con clases y @keyframes de nombre aleatorio (uid): se numeran igual.
  const names = new Map();
  for (const m of out.matchAll(/@keyframes ([\w-]+)|\.([A-Za-z_][\w-]*)\{/g)) { const n = m[1] || m[2]; if (!names.has(n)) names.set(n, 'N' + names.size); }
  for (const [n, c] of names) out = out.split(n).join(c);
  return out;
}

test('el arte es determinista salvo ids: la caché no cambia el dibujo', () => {
  const mArc = memoArt(arcanaSVG);
  for (const id of ARCANA_IDS) {
    assert.equal(canon(mArc(id)), canon(arcanaSVG(id)), id);
    assert.equal(canon(mArc(id, { foil: true })), canon(arcanaSVG(id, { foil: true })), id + ' foil');
  }
  const mPrev = memoArt(deckPreviewSVG);
  const mCard = memoArt(deckCardSVG);
  for (const d of DECKS) {
    assert.equal(canon(mPrev(d.id)), canon(deckPreviewSVG(d.id)), d.id);
    assert.equal(canon(mCard(d.id, { r: 'K', s: 'H' })), canon(deckCardSVG(d.id, { r: 'K', s: 'H' })), d.id + ' carta');
    // Exóticas: las estrellitas titilantes se siembran con hash(uid)%7, así que difieren entre llamadas por diseño
    // (posición/retardo). Se comprueba que tienen la misma estructura (mismas etiquetas) con la caché.
    const tags = (x) => (x.match(/<[a-zA-Z]+/g) || []).sort().join('');
    assert.equal(tags(mCard(d.id, { r: 'K', s: 'H' }, { exotic: true })), tags(deckCardSVG(d.id, { r: 'K', s: 'H' }, { exotic: true })), d.id + ' exótica');
  }
});

test('cada copia lleva ids propios y las referencias apuntan a ellos', () => {
  const m = memoArt(arcanaSVG);
  const a = m('fool'), b = m('fool');
  assert.notEqual(a, b);
  const ia = [...svgIds(a)], ib = new Set(svgIds(b));
  assert.ok(ia.length > 3);
  for (const id of ia) assert.ok(!ib.has(id), 'id repetido entre copias: ' + id);
  // toda referencia url(#x)/href="#x" apunta a un id definido en la misma copia
  const defined = new Set(ia);
  for (const mm of a.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g)) assert.ok(defined.has(mm[1] || mm[2]), 'referencia colgante ' + (mm[1] || mm[2]));
  assert.equal(m.raw('fool'), m.raw('fool'), 'la plantilla es compartida');
  assert.equal(m.stats().misses, 1);
});

test('uniq:false devuelve el mismo string; LRU respeta maxChars; claves distintas no se mezclan', () => {
  let n = 0;
  const f = (x) => `<svg><linearGradient id="g${x}"/><rect fill="url(#g${x})"/>${String(x).repeat(100)}</svg>`;
  const same = memoArt(f, { uniq: false });
  assert.equal(same(1), same(1));
  const lim = memoArt((x) => { n++; return f(x); }, { maxChars: 450 });
  for (const x of [1, 2, 3, 4, 5, 6]) lim(x);
  assert.ok(lim.stats().entries <= 4 && lim.stats().chars <= 450);
  const before = n; lim(6); assert.equal(n, before, 'el último sigue en caché');
  lim(1); assert.equal(n, before + 1, 'el más antiguo se expulsó');
  assert.notEqual(canon(lim(1)), canon(lim(2)));
});

test('uniquifyIds no toca SVG sin ids; svgImageUrl rechaza <text> salvo permiso', () => {
  assert.equal(uniquifyIds('<svg><rect/></svg>'), '<svg><rect/></svg>');
  assert.ok(hasText(arcanaSVG('fool')));
  assert.equal(svgImageUrl(arcanaSVG('fool')), '');
  assert.match(svgImageUrl(arcanaArt('fool')), /^(blob:|data:image\/svg\+xml)/);
  assert.ok(svgImageUrl(arcanaSVG('fool'), { allowText: true }));
});
