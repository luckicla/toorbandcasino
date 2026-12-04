// Caché del arte (shared/art/cache.js): determinismo, ids únicos por copia y límites de memoria.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoArt, uniquifyIds, svgIds, hasText, svgImageUrl, splitSvgText, svgImgHtml } from '../shared/art/cache.js';
import { arcanaSVG, arcanaArt, ARCANA_IDS } from '../shared/art/arcana.js';
import { playingCardSVG, cardBackSVG } from '../shared/art/cards.js';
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

test('splitSvgText: separa el dibujo de los <text> sin perder ni mover ninguno (fase 2: arcano/cartas como <img> + texto en línea)', () => {
  const count = (s) => (s.match(/<text[\s>]/g) || []).length;
  for (const id of ARCANA_IDS) {
    const raw = arcanaSVG(id, { variant: 'noir' });
    const sp = splitSvgText(raw);
    if (id === 'high_priestess') { assert.equal(sp, null, 'tiene letras (B, J) dentro de la escena, con clip-path y filtro: se queda en línea'); continue; }
    assert.ok(sp, 'el arcano ' + id + ' debe poder separarse');
    assert.equal(count(sp.body), 0, 'el dibujo no lleva texto');
    assert.equal(sp.texts.length, count(raw), 'ningún texto se pierde');
    assert.equal(sp.viewBox, '0 0 300 500');
    // mismo orden y mismos atributos: reconstruir (texto al final) conserva todos los elementos
    assert.equal(sp.body.length + sp.texts.join('').length, raw.length, 'solo se mueve texto');
  }
  // cartas de póker: el índice girado 180° va dentro de <g transform>, que se conserva alrededor del texto
  const card = splitSvgText(playingCardSVG({ r: 'K', s: 'H' }));
  assert.ok(card && card.texts.length === 2);
  assert.ok(card.texts.some((t) => t.startsWith('<g transform="rotate(180')) && card.texts.some((t) => t.startsWith('<text')));
  assert.equal(splitSvgText(cardBackSVG()).texts.length, 0);
  // no procede: foil (animación propia), texto con degradado, texto dentro de un grupo con clip-path, no-SVG
  assert.equal(splitSvgText(arcanaSVG('fool', { foil: true })), null);
  assert.equal(splitSvgText('<svg><text fill="url(#a)">x</text></svg>'), null);
  assert.equal(splitSvgText('<svg><g clip-path="url(#c)"><text>x</text></g></svg>'), null);
  assert.equal(splitSvgText('<div>hola</div>'), null);
  // sin DOM (Node) devuelve la cadena tal cual
  const raw = arcanaSVG('fool');
  assert.equal(svgImgHtml(raw), raw);
});
