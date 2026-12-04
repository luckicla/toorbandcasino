// Cosméticos de perfil: catálogo (shared/cosmetics.js) y arte (shared/art/cosmetics.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { COSMETICS, COSMETIC_PACK, COSMETIC_DUPE_DUST, COSMETIC_KINDS, COSMETIC_RARITIES, cosmeticsOfKind } from '../shared/cosmetics.js';
import { frameSVG, portraitSVG, bannerSVG, titleBadge, cosmeticPreviewSVG, mirrorPackSVG, sampleAvatarSVG, FRAME_HOLE_R } from '../shared/art/cosmetics.js';
import { svgIds, uniquifyIds } from '../shared/art/cache.js';

const art = (c) => (c.kind === 'frame' ? frameSVG(c.id) : c.kind === 'portrait' ? portraitSVG(c.id, { size: 96 }) : c.kind === 'banner' ? bannerSVG(c.id) : titleBadge(c.id));
const ids = (s) => [...s.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);

test('catálogo: ids únicos, tipos, rarezas y precios', () => {
  assert.equal(new Set(COSMETICS.map((c) => c.id)).size, COSMETICS.length);
  const range = { comun: [200, 500], raro: [600, 1200], epico: [1500, 3000] };
  for (const c of COSMETICS) {
    assert.ok(COSMETIC_KINDS.includes(c.kind) && COSMETIC_RARITIES.includes(c.rarity), c.id);
    assert.ok(c.id.startsWith(c.kind + '_') && c.name && c.desc && typeof c.animated === 'boolean', c.id);
    if (c.rarity === 'mitico') assert.equal(c.price, 0, c.id + ' (los míticos solo salen del sobre)');
    else if (c.price) assert.ok(c.price >= range[c.rarity][0] && c.price <= range[c.rarity][1], `${c.id} ${c.price}`);
  }
  const n = (k) => cosmeticsOfKind(k).length;
  assert.ok(n('frame') >= 14 && n('portrait') >= 16 && n('banner') >= 12 && n('title') >= 10);
  assert.ok(COSMETICS.filter((c) => c.price === 0 && c.rarity !== 'mitico').length >= 2);
  assert.ok(COSMETICS.some((c) => c.rarity === 'comun' && c.price));
});

test('sobre del espejo y polvo por repetido', () => {
  assert.equal(COSMETIC_PACK.id, 'mirror');
  assert.equal(COSMETIC_PACK.slots, 3);
  assert.ok(COSMETIC_PACK.price >= 500 && COSMETIC_PACK.price <= 700);
  assert.ok(Math.abs(Object.values(COSMETIC_PACK.odds).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.deepEqual(COSMETIC_DUPE_DUST, { comun: 20, raro: 50, epico: 120, mitico: 300 });
});

test('arte: todo se dibuja, sin NaN ni recursos externos, ids únicos por copia', () => {
  for (const c of COSMETICS) {
    const a = art(c), b = art(c), p = cosmeticPreviewSVG(c.id);
    for (const s of [a, p]) {
      assert.match(s, /^<svg /, c.id);
      assert.ok(!/NaN|undefined|Infinity|\[object/.test(s), c.id + ' tiene valores inválidos');
      assert.ok(!/<image|<foreignObject|<script|url\((?!#)|href="(?!#)/.test(s), c.id + ' referencia recursos externos');
      assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(s), c.id);
      const list = ids(s);
      assert.equal(new Set(list).size, list.length, c.id + ' ids duplicados');
    }
    const shared = ids(a).filter((i) => ids(b).includes(i));
    assert.equal(shared.length, 0, c.id + ': dos copias comparten ids');
    // compatible con la caché de arte (renombrado de ids)
    const u = uniquifyIds(a);
    assert.equal(svgIds(u).size, svgIds(a).size);
  }
  for (const s of [mirrorPackSVG(), mirrorPackSVG({ animate: false }), sampleAvatarSVG(64)]) {
    assert.ok(!/NaN|undefined/.test(s));
    const list = ids(s); assert.equal(new Set(list).size, list.length);
  }
  assert.ok(!ids(mirrorPackSVG()).some((i) => ids(mirrorPackSVG()).includes(i)));
});

test('animación: solo los animated:true llevan CSS; reduced-motion ralentiza (no apaga)', () => {
  for (const c of COSMETICS) {
    const s = art(c);
    if (c.animated) {
      assert.ok(s.includes('class="tcx"') && s.includes('<style>'), c.id + ' dice animated pero no anima');
      assert.match(s, /prefers-reduced-motion:reduce\)\{\.tcx\{--k:2\.6\}/);
      assert.ok(!/animation:none|animation-name:none/.test(s));
    } else assert.ok(!s.includes('tcx') && !s.includes('<style>'), c.id + ' es estático pero lleva animación');
    const st = c.kind === 'frame' ? frameSVG(c.id, { animate: false }) : c.kind === 'portrait' ? portraitSVG(c.id, { animate: false }) : c.kind === 'banner' ? bannerSVG(c.id, { animate: false }) : titleBadge(c.id, undefined, { animate: false });
    assert.ok(!st.includes('tcx'), c.id + ' con animate:false');
  }
});

test('marcos: overlay 256×256, hueco circular recortado y tamaños', () => {
  assert.equal(FRAME_HOLE_R, 88);
  for (const c of cosmeticsOfKind('frame')) {
    const s = frameSVG(c.id, { size: 48 });
    assert.match(s, /viewBox="0 0 256 256" width="48" height="48"/);
    assert.ok(s.includes('clip-rule="evenodd"') && s.includes('clip-path="url(#'), c.id);
  }
});

test('fondos: viewBox 800×200 con slice, w/h configurables', () => {
  for (const c of cosmeticsOfKind('banner')) {
    const s = bannerSVG(c.id, { w: 320, h: 90 });
    assert.match(s, /viewBox="0 0 800 200" width="320" height="90" preserveAspectRatio="xMidYMid slice"/);
  }
});

test('títulos: ancho calculado y texto propio; errores claros', () => {
  const a = titleBadge('title_vidente'), b = titleBadge('title_vidente', 'Un título larguísimo que no cabe', { maxW: 200 });
  const w = (s) => +s.match(/viewBox="0 0 (\d+) /)[1];
  assert.ok(w(b) <= 200 && w(a) < 200 && w(a) > 60);
  assert.ok(b.includes('textLength') || +b.match(/font-size="([\d.]+)"/)[1] < 13);
  assert.throws(() => frameSVG('nope'), /desconocido/);
  assert.throws(() => frameSVG('portrait_gato'), /desconocido/);
  assert.throws(() => titleBadge('frame_filo'), /desconocido/);
});
