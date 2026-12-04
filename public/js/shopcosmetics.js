// Tienda · pestaña «Perfil»: Sobre del Espejo destacado y catálogo de marcos, retratos, fondos y títulos.
import { A } from './api.js';
import { store } from './store.js';
import { h, fromHTML, tilt, gyroTilt, toast, toastError, loading, fmt, openModal } from './ui.js';
import { icon, coin } from './icons.js';
import { svgMask } from './assets.js';
import { packRig } from './tiltrig.js';
import {
  loadCosmeticsArt, cosmeticsOfKind, COSMETICS, COSMETIC_PACK, KINDS, KIND_PLURAL, KIND_NAMES, RARITY_NAMES, normCos, packSVG, packRawSVG,
} from './cosmeticsart.js';
import { cosmeticThumb, profileCard, rarityChip, oddsPct } from './cosmeticsui.js';
import { playCosmeticOpening, forceCloseCosmeticOpening } from './cosmeticopening.js';

const ONLY_PACK = 'Solo en el Sobre del Espejo';

/** ids poseídos a partir de lo que devuelva el servidor (['id'] | [{id, owned}]). */
const idsOf = (x) => (Array.isArray(x) ? x.filter((e) => typeof e === 'string' || e?.owned !== false).map((e) => (typeof e === 'string' ? e : e?.id)) : []).filter(Boolean);

export function createCosmeticsShop({ cleanups }) {
  const el = h('div.shop-panel#panel-perfil', { role: 'tabpanel', hidden: true });
  let owned = new Set(), serverPack = null, serverById = new Map(), started = false, ready = false, buying = false;
  const cards = new Map(); // id → { refresh() }
  const packBtn = h('button.btn.gold.block', { type: 'button' });
  const tiltTargets = [];
  const bal = () => store.user?.balance ?? 0;
  const equipped = () => normCos(store.user?.cosmetics);
  const priceOf = (c) => (serverById.get(c.id)?.price ?? c.price) | 0;
  const pack = () => ({ ...COSMETIC_PACK, ...(serverPack || {}) });

  function setData(shop) {
    serverPack = shop?.cosmeticPack || null;
    serverById = new Map((shop?.cosmetics || []).map((c) => [c.id, c]));
    for (const c of shop?.cosmetics || []) if (c.owned) owned.add(c.id);
  }

  async function activate() {
    if (started) return;
    started = true;
    el.replaceChildren(loading('Puliendo los espejos…'));
    try {
      await loadCosmeticsArt();
      try {
        const col = await A.collection();
        for (const id of idsOf(col.cosmetics)) owned.add(id);
        if (col.profileCosmetics) store.patchUser({ cosmetics: normCos(col.profileCosmetics) });
      } catch { /* sin colección: se usa lo que diga la tienda */ }
      if (!COSMETICS.length) throw new Error('El catálogo de cosméticos no está disponible.');
      paint();
    } catch (e) {
      started = false;
      el.replaceChildren(h('div.state.state-error', h('p', e.message || 'No se pudo abrir la pestaña de Perfil.'), h('button.btn.sm', { type: 'button', onClick: activate }, 'Reintentar')));
    }
  }

  /* ───── Sobre del Espejo ───── */
  function hero() {
    const p = pack();
    const svg = packSVG(true), mask = svgMask(packRawSVG());
    const face = h('div.pack3d-face', fromHTML(svg, 'pack3d-art'), h('div.pack3d-holo', h('i')), h('div.pack3d-glare', h('i')));
    const layers = [3, 2, 1].map((k) => h('div.pack3d-layer', { style: { transform: `translateZ(${-k * 4}px)`, filter: `brightness(${1 - k * .18})` } }));
    const pack3d = h('div.pack3d.mirror-pack', { style: { '--pack-mask': mask }, role: 'img', 'aria-label': p.name }, h('div.pack3d-float', h('div.pack3d-tilt', ...layers, h('div.pack3d-dshadow', h('i')), face)), h('div.pack3d-shadow'));
    cleanups.push(tilt(pack3d, { max: 18, rig: packRig(pack3d) }));
    tiltTargets.push(pack3d);
    pack3d.addEventListener('click', () => buyPack());
    const pc = oddsPct(p.odds);
    const odds = h('div.odds',
      h('div.odds-bar', pc.map((o) => o.pct > 0 && h('i', { class: 'r-' + o.k, style: { flexGrow: Math.max(o.pct, 2) }, title: `${o.label} ${o.pct.toFixed(o.pct < 10 ? 1 : 0)}%` }))),
      h('div.odds-legend', pc.map((o) => o.pct > 0 && h('span', { class: 'r-' + o.k }, h('i'), `${o.label} ${o.pct.toFixed(o.pct < 10 ? 1 : 0)}%`))));
    const exclusive = COSMETICS.filter((c) => priceOf(c) === 0).length;
    packBtn.onclick = () => buyPack();
    return h('section.mirror-hero.noir',
      h('div.mh-rays'), h('div.mh-motes'),
      h('div.mh-pack', pack3d),
      h('div.mh-info',
        h('small.mh-kicker', 'Edición del otro lado'),
        h('h2', p.name),
        h('p.mh-desc', p.desc || 'Tres reflejos del otro lado: marcos, retratos, fondos y títulos.'),
        h('div.mh-chips', h('span.chip', `${p.slots} reflejos`), h('span.chip.r-mitico', { html: icon('sparkle', 12) + ' Míticos solo aquí' }), exclusive ? h('span.chip.r-epico', `${exclusive} exclusivos`) : null),
        odds,
        h('p.mh-dupe.small.dim', 'Los repetidos se convierten en polvo arcano.'),
        packBtn));
  }

  function paintPackBtn() {
    const p = pack(), can = bal() >= p.price;
    packBtn.classList.toggle('is-poor', !can);
    packBtn.replaceChildren(h('span.coin-ico', { html: coin(20) }), fmt(p.price), can ? ' · Abrir el sobre' : ' · Faltan ' + fmt(p.price - bal()));
  }

  async function buyPack() {
    if (buying) return;
    const p = pack();
    if (bal() < p.price) { toast(`Te faltan ${fmt(p.price - bal())} Óbolos para este sobre.`, 'warn'); return; }
    if (!(await confirm({ title: p.name, body: h('div.cs-confirm', h('div.cs-confirm-pack', { html: packSVG(false) }), h('p', `Abrir el sobre cuesta ${fmt(p.price)} Óbolos y revela ${p.slots} reflejos al azar.`), h('p.dim.small', `Te quedarán ${fmt(bal() - p.price)} Óbolos.`)), label: `Abrir · ${fmt(p.price)}` }))) return;
    buying = true; packBtn.classList.add('is-busy');
    let again = false;
    try {
      const r = await A.openMirror();
      if (typeof r.balance === 'number') store.setBalance(r.balance);
      for (const it of r.items || []) if (it.id && it.isNew !== false) owned.add(it.id);
      packBtn.classList.remove('is-busy');
      refreshAll();
      const res = await playCosmeticOpening(p, r.items || [], { onEquip: (c) => equip(c, { quiet: true }) });
      again = !!res?.again;
    } catch (e) { toastError(e); }
    finally { buying = false; packBtn.classList.remove('is-busy'); paintPackBtn(); refreshAll(); }
    if (again) setTimeout(buyPack, 80);
  }

  /* ───── Catálogo ───── */
  function card(c) {
    const thumb = cosmeticThumb(c, { animate: true });
    thumb.setAttribute('role', 'button'); thumb.tabIndex = 0;
    thumb.setAttribute('aria-label', `Ver ${KIND_NAMES[c.kind].toLowerCase()} «${c.name}»`);
    thumb.addEventListener('click', () => view(c));
    thumb.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); view(c); } });
    const badges = h('div.cs-badges'), foot = h('div.cs-foot');
    const root = h('article.cs-card.r-' + c.rarity, { dataset: { id: c.id } },
      h('div.cs-thumbwrap', thumb, h('i.cs-shine')),
      h('div.cs-info', h('h4', c.name), badges, h('p.cs-desc', c.desc), foot));
    const entry = {
      refresh() {
        const has = owned.has(c.id), eq = equipped()[c.kind] === c.id, price = priceOf(c);
        root.classList.toggle('owned', has); root.classList.toggle('equipped', eq);
        badges.replaceChildren(...[rarityChip(c.rarity), c.animated ? h('span.chip.anim', { title: 'Animado' }, 'Animado') : null, has ? h('span.chip.ok', 'Comprado') : null, eq ? h('span.chip.crimson', { html: icon('check', 12) + ' Equipado' }) : null].filter(Boolean));
        foot.replaceChildren(...footFor(c, has, eq, price));
      },
    };
    cards.set(c.id, entry);
    return root;
  }

  function footFor(c, has, eq, price) {
    if (eq) return [h('button.btn.sm.ghost.block', { type: 'button', onClick: (e) => unequip(c, e.currentTarget) }, 'Quitar')];
    if (has) return [h('button.btn.sm.block', { type: 'button', onClick: (e) => equipBtn(c, e.currentTarget) }, 'Equipar'), h('button.btn.sm.ghost.block', { type: 'button', onClick: () => view(c) }, 'Probar')];
    if (!price) return [h('div.cs-only', { html: icon('sparkle', 14) }, h('span', ONLY_PACK)), h('button.btn.sm.ghost.block', { type: 'button', onClick: () => view(c) }, 'Probar')];
    const can = bal() >= price;
    const b = h('button.btn.sm.gold.block' + (can ? '' : '.is-poor'), { type: 'button', onClick: () => buy(c) }, h('span.coin-ico', { html: coin(18) }), fmt(price), can ? ' · Comprar' : ' · Faltan ' + fmt(price - bal()));
    return [b, h('button.btn.sm.ghost.block', { type: 'button', onClick: () => view(c) }, 'Probar')];
  }

  function refreshAll() { for (const e of cards.values()) e.refresh(); paintPackBtn(); paintCount(); }
  const countEl = h('p.center.dim.cs-count');
  const paintCount = () => { countEl.textContent = `${COSMETICS.filter((c) => owned.has(c.id)).length} de ${COSMETICS.length} cosméticos en tu poder.`; };

  function paint() {
    cards.clear(); tiltTargets.length = 0;
    const nav = h('nav.cs-nav', { 'aria-label': 'Secciones' }, KINDS.map((k) => h('button.chip', { type: 'button', onClick: () => el.querySelector('#cs-sec-' + k)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, KIND_PLURAL[k])));
    const secs = KINDS.map((k) => {
      const list = cosmeticsOfKind(k);
      const grid = h('div.cs-grid.k-' + k);
      list.forEach((c, i) => { const cd = card(c); cd.style.setProperty('--i', Math.min(i, 10)); grid.append(cd); });
      return h('section.cs-sec', { id: 'cs-sec-' + k }, h('div.cs-sec-head', h('h3', KIND_PLURAL[k]), h('span.cs-sec-n.faint', `${list.filter((c) => owned.has(c.id)).length}/${list.length}`)), grid);
    });
    el.replaceChildren(hero(), countEl, nav, ...secs);
    refreshAll();
    cleanups.push(gyroTilt(() => tiltTargets));
    ready = true;
  }

  /* ───── Acciones ───── */
  function confirm({ title, body, label }) {
    return new Promise((resolve) => openModal({
      title, content: body, onClose: (r) => resolve(r === true),
      actions: [{ label: 'Cancelar', kind: 'ghost', value: false }, { label, kind: 'gold', value: true }],
    }));
  }

  async function buy(c) {
    const price = priceOf(c);
    if (bal() < price) { toast(`Te faltan ${fmt(price - bal())} Óbolos para «${c.name}».`, 'warn'); return false; }
    const ok = await confirm({
      title: 'Comprar ' + KIND_NAMES[c.kind].toLowerCase(),
      body: h('div.cs-confirm', cosmeticThumb(c, { animate: true }), h('h4', c.name), h('div.row', { style: 'justify-content:center;gap:.5rem' }, rarityChip(c.rarity), h('span.chip', KIND_NAMES[c.kind])),
        h('p', `Cuesta ${fmt(price)} Óbolos. Te quedarán ${fmt(bal() - price)}.`)),
      label: `Comprar · ${fmt(price)}`,
    });
    if (!ok) return false;
    try {
      const r = await A.buyCosmetic(c.id);
      if (typeof r.balance === 'number') store.setBalance(r.balance);
      owned.add(c.id);
      for (const id of idsOf(r.cosmetics)) owned.add(id);
      refreshAll();
      toast(`«${c.name}» es tuyo. Equípalo para lucirlo en tu perfil.`, 'ok');
      return true;
    } catch (e) { toastError(e); return false; }
  }

  async function save(next, okMsg) {
    const r = await A.setCosmetics(next);
    const cos = normCos(r.profileCosmetics || next);
    store.patchUser({ cosmetics: cos });
    refreshAll();
    if (okMsg) toast(okMsg, 'ok');
    return cos;
  }
  async function equip(c, { quiet = false } = {}) {
    try { await save({ ...equipped(), [c.kind]: c.id }, quiet ? '' : `«${c.name}» equipado.`); if (quiet) toast(`«${c.name}» equipado.`, 'ok'); }
    catch (e) { toastError(e); throw e; }
  }
  async function equipBtn(c, btn) { btn.disabled = true; try { await equip(c); } catch { /* ya avisado */ } finally { btn.disabled = false; } }
  async function unequip(c, btn) { btn.disabled = true; try { await save({ ...equipped(), [c.kind]: null }, `${KIND_NAMES[c.kind]} quitado.`); } catch (e) { toastError(e); } finally { btn.disabled = false; } }

  /** Visor: el cosmético sobre tu propia tarjeta de perfil, en grande. */
  function view(c) {
    const pcard = profileCard(store.user, { ...equipped(), [c.kind]: c.id }, { size: 110 });
    const has = () => owned.has(c.id), eq = () => equipped()[c.kind] === c.id;
    const bar = h('div.cs-view-bar');
    const info = h('div.cs-view-info', h('div.row', { style: 'gap:.5rem;flex-wrap:wrap' }, rarityChip(c.rarity), h('span.chip', KIND_NAMES[c.kind]), c.animated ? h('span.chip.anim', 'Animado') : null), h('p', c.desc));
    const m = openModal({ title: c.name, wide: false, className: 'cs-view', content: h('div.cs-view-body', pcard, info, bar), actions: [] });
    const paintBar = () => {
      const price = priceOf(c);
      bar.replaceChildren(...(eq() ? [h('button.btn.ghost', { type: 'button', onClick: async (e) => { e.currentTarget.disabled = true; try { await save({ ...equipped(), [c.kind]: null }, `${KIND_NAMES[c.kind]} quitado.`); paintBar(); } catch (er) { toastError(er); } } }, 'Quitar de mi perfil')]
        : has() ? [h('button.btn.gold', { type: 'button', onClick: async (e) => { e.currentTarget.disabled = true; try { await equip(c); paintBar(); } catch { /* aviso hecho */ } } }, 'Equipar')]
          : price ? [h('button.btn.gold', { type: 'button', onClick: async () => { m.close(true); await buy(c); } }, h('span.coin-ico', { html: coin(18) }), `${fmt(price)} · Comprar`)]
            : [h('p.cs-only.big', { html: icon('sparkle', 16) }, h('span', ONLY_PACK))]), h('button.btn.ghost', { type: 'button', onClick: () => m.close(true) }, 'Cerrar'));
    };
    paintBar();
  }

  cleanups.push(store.subscribe(() => { if (ready) refreshAll(); }));
  cleanups.push(() => { forceCloseCosmeticOpening(); });

  return { el, setData, activate, refresh: () => ready && refreshAll() };
}
