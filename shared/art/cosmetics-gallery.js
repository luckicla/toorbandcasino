import { COSMETICS, COSMETIC_PACK, COSMETIC_RARITY_NAMES, cosmeticsOfKind } from '../cosmetics.js';
import { frameSVG, portraitSVG, bannerSVG, titleBadge, cosmeticPreviewSVG, mirrorPackSVG, sampleAvatarSVG } from './cosmetics.js';

const q = new URLSearchParams(location.search);
const only = q.get('only') ? q.get('only').split(',') : null;
const animate = !q.get('static');
if (q.get('wide')) document.body.classList.add('dark-fonts');
const root = document.getElementById('root');
const want = (k) => !only || only.includes(k);
const el = (html, cls = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; };
const head = (c) => `<h3><span>${c.name}</span><span class="rar ${c.rarity}">${COSMETIC_RARITY_NAMES[c.rarity]}${c.animated ? ' · anim' : ''}</span></h3>`;
const meta = (c) => `<div class="meta">${c.id} · ${c.price ? c.price + ' Óbolos' : 'solo en sobre'}<br>${c.desc}</div>`;
const avatar = (size, frameId, inner) => `<div class="av" style="width:${size}px;height:${size}px"><div class="a">${typeof inner === 'function' ? inner() : inner}</div>${frameId ? frameSVG(frameId, { size, animate }) : ''}</div>`;
function section(title, cls = '') { const s = document.createElement('section'); s.innerHTML = `<h2>${title}</h2>`; const g = document.createElement('div'); g.className = 'grid ' + cls; s.append(g); root.append(s); return g; }
function safe(g, c, fn) { try { g.append(fn()); } catch (e) { const p = document.createElement('pre'); p.className = 'err'; p.textContent = c.id + ': ' + (e.stack || e); g.append(p); } }

if (want('frame')) {
  const g = section('Marcos de avatar · 48 / 96 / 200 px');
  const av = () => sampleAvatarSVG(256);
  for (const c of cosmeticsOfKind('frame')) safe(g, c, () => el(`${head(c)}<div class="row">${avatar(48, c.id, av)}${avatar(96, c.id, av)}${avatar(200, c.id, av)}</div>${meta(c)}`, 'card'));
}
if (want('portrait')) {
  const g = section('Retratos · cuadrado y recorte circular');
  for (const c of cosmeticsOfKind('portrait')) safe(g, c, () => el(`${head(c)}<div class="row"><div class="sq" style="width:200px">${portraitSVG(c.id, { animate })}</div><div><div class="round" style="width:96px;height:96px">${portraitSVG(c.id, { size: 96, animate })}</div><div class="round" style="width:48px;height:48px;margin-top:8px">${portraitSVG(c.id, { size: 48, animate })}</div></div></div>${meta(c)}`, 'card'));
}
if (want('banner')) {
  const g = section('Fondos de cabecera · con tarjeta de perfil encima');
  const frames = cosmeticsOfKind('frame'), ports = cosmeticsOfKind('portrait'), titles = cosmeticsOfKind('title');
  cosmeticsOfKind('banner').forEach((c, i) => safe(g, c, () => {
    const fr = frames[(i * 5 + 3) % frames.length], po = ports[(i * 3 + 1) % ports.length], ti = titles[(i * 5 + 2) % titles.length];
    return el(`${head(c)}<div class="bn">${bannerSVG(c.id, { w: 600, h: 150, animate })}<div class="prof">${avatar(112, fr.id, portraitSVG(po.id, { animate }))}<div><div class="name">Lluc Arcano</div><div class="sub">${fr.name} · ${po.name}</div><div class="tt">${titleBadge(ti.id)}</div></div></div></div>${meta(c)}`, 'card');
  }));
  const g2 = section('Fondos · recortes extremos (slice): 320×120 y 700×90');
  for (const c of cosmeticsOfKind('banner').slice(0, 6)) safe(g2, c, () => el(`<h3>${c.name}</h3>${bannerSVG(c.id, { w: 320, h: 120, animate })}<div style="height:6px"></div>${bannerSVG(c.id, { w: 320, h: 70, animate })}`, 'card'));
}
if (want('title')) {
  const g = section('Títulos · insignias por rareza (más prueba de texto largo)');
  for (const c of cosmeticsOfKind('title')) safe(g, c, () => el(`${head(c)}<div class="tl">${titleBadge(c.id)}${titleBadge(c.id, undefined, { maxW: 150 })}</div>${meta(c)}`, 'card'));
  safe(g, { id: 'long' }, () => el(`<h3>Texto propio largo</h3><div class="tl">${['comun', 'raro', 'epico', 'mitico'].map((r) => titleBadge('title_' + { comun: 'vidente', raro: 'tahur', epico: 'senor', mitico: 'ojo' }[r], 'Gran Maestre de las Mil y Una Cartas Perdidas', { maxW: 260 })).join('')}</div>`, 'card'));
}
if (want('pack')) {
  const g = section('Sobre del Espejo', 'pack');
  g.append(el(mirrorPackSVG({ animate }), 'card pack'));
  const b = el(`<h3>${COSMETIC_PACK.name}</h3><div class="meta">${COSMETIC_PACK.price} Óbolos · ${COSMETIC_PACK.slots} objetos<br>${Object.entries(COSMETIC_PACK.odds).map(([k, v]) => `${k} ${(v * 100).toFixed(0)}%`).join(' · ')}<br>${COSMETIC_PACK.desc}</div>`, 'card');
  g.append(b);
}
if (want('preview')) {
  const g = section('Miniaturas de tienda (cosmeticPreviewSVG)', 'previews');
  for (const c of COSMETICS) safe(g, c, () => el(`${cosmeticPreviewSVG(c.id)}<div class="meta" style="max-width:150px">${c.id}</div>`, 'card p'));
}
