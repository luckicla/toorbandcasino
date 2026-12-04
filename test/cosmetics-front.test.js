// Front de cosméticos de perfil: normalización y mapa de rutas Supabase (sin DOM ni red).
import test from 'node:test';
import assert from 'node:assert/strict';
import { normCos, hasAnyCos, KINDS } from '../public/js/cosmeticsart.js';

test('normCos: ids o null, nunca basura', () => {
  assert.deepEqual(normCos(null), { frame: null, portrait: null, banner: null, title: null });
  const n = normCos({ frame: 'frame_filo', portrait: 5, banner: '', title: 'title_vidente', extra: 'x' });
  assert.deepEqual(n, { frame: 'frame_filo', portrait: null, banner: null, title: 'title_vidente' });
  assert.ok(hasAnyCos(n) && !hasAnyCos(normCos({})));
  assert.deepEqual(KINDS, ['frame', 'portrait', 'banner', 'title']);
});

test('api.js expone las rutas de cosméticos del contrato', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../public/js/api.js', import.meta.url), 'utf8');
  assert.match(src, /api\/shop\/cosmetic/);
  assert.match(src, /packId: 'mirror'/);
  assert.match(src, /put\('api\/profile\/cosmetics'/);
  const sb = (await import('node:fs')).readFileSync(new URL('../public/js/backend/supabase-api.js', import.meta.url), 'utf8');
  for (const rpc of ['buy_cosmetic', 'set_profile_cosmetics']) assert.ok(sb.includes(`'${rpc}'`), rpc);
});
