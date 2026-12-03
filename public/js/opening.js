// Apertura de sobre: temblor, rasgado de la tira, abanico de cartas boca abajo y volteo 3D con destello por rareza.
import { h, fromHTML, sleep, clamp, reducedMotion, tilt, fmt } from './ui.js';
import { arcanaSVG, cardBackSVG, packSVG, arcanaOf, rarityLabel, ITEM_INFO } from './assets.js';
import { icon } from './icons.js';
import { loadDecks, deckCard, deckBack, deckName } from './decks.js';

const RAR_ORDER = { comun: 0, raro: 1, epico: 2, mitico: 3 };

function normalize(items) {
  return (items || []).map((it) => {
    if (it.kind === 'deck') return { ...it, exotic: it.exotic !== false, name: deckName(it.id, it.exotic !== false), baseName: deckName(it.id), rarity: 'mitico' };
    if (it.kind === 'arcana') {
      const a = arcanaOf(it.id);
      return { ...it, name: a.name, rarity: a.rarity || 'comun', label: rarityLabel(a.rarity) };
    }
    const info = ITEM_INFO[it.id] || { name: it.id, icon: 'sparkle', rarity: 'comun' };
    return { ...it, kind: 'item', name: info.name, icon: info.icon, rarity: info.rarity, desc: info.desc, label: it.qty != null ? '×' + fmt(it.qty) : '' };
  });
}

const EPIC_CARDS = [null, { r: '7', s: 'D' }, { r: '10', s: 'S' }, { r: 'A', s: 'S' }, { r: 'Q', s: 'H' }, { r: 'K', s: 'C' }, { r: 'J', s: 'D' }];

/** Abre el overlay y reproduce la animación. Devuelve una promesa que se resuelve al cerrar. */
export async function playOpening(pack, rawItems, opts = {}) {
  if ((rawItems || []).some((it) => it.kind === 'deck')) { try { await loadDecks(); } catch { /* nombres por id */ } }
  return openingScene(pack, rawItems, opts);
}

function openingScene(pack, rawItems, { onClose } = {}) {
  return new Promise((resolve) => {
    const all = normalize(rawItems);
    const items = all.filter((it) => it.kind !== 'deck');
    const deckItems = all.filter((it) => it.kind === 'deck');
    const reduce = reducedMotion();
    const active = new Set();
    let skipped = false, ready = false, closed = false, revealing = false;

    const A = (el, kf, opt) => {
      const a = el.animate(kf, { fill: 'both', ...opt });  // fill 'none' en destellos
      active.add(a);
      a.finished.then(() => active.delete(a), () => active.delete(a));
      if (skipped) a.finish();
      return a.finished.catch(() => {});
    };
    const wait = (ms) => (skipped || reduce ? Promise.resolve() : sleep(ms));
    const skip = () => { skipped = true; for (const a of [...active]) { try { a.finish(); } catch {} } };

    /* ── Geometría ── */
    const W = Math.min(window.innerWidth, 1200), H = window.innerHeight;
    const n = items.length;
    const cw = Math.round(clamp(Math.min(W * (n > 3 ? 0.27 : 0.32), H * 0.29), 82, 200));
    const ch = cw * 5 / 3;
    const spacing = n > 1 ? Math.min(cw * 0.94, (W * 0.86 - cw) / (n - 1)) : 0;
    const spread = n > 4 ? 6 : 8;

    /* ── DOM ── */
    const TEAR_Y = 15;
    const zig = (dir) => {
      const pts = [];
      const steps = 16;
      for (let i = 0; i <= steps; i++) pts.push(`${(100 * i / steps).toFixed(1)}% ${(TEAR_Y + (i % 2 ? 2.4 : -1.6) + Math.sin(i * 1.7) * 1.1).toFixed(2)}%`);
      return dir === 'top' ? `polygon(0 0, 100% 0, ${pts.slice().reverse().join(', ')})` : `polygon(${pts.join(', ')}, 100% 100%, 0 100%)`;
    };
    const packHTML = packSVG(pack.id);
    const topEl = fromHTML(packHTML, 'op-part op-top');
    const botEl = fromHTML(packHTML, 'op-part op-bottom');
    topEl.style.clipPath = zig('top'); botEl.style.clipPath = zig('bottom');
    const slit = h('div.op-slit', { style: { top: TEAR_Y + '%' } });
    const glow = h('div.op-glow');
    const packEl = h('div.op-pack', glow, botEl, topEl, slit);

    const cards = items.map((it, i) => buildCard(it, i));
    const cardsBox = h('div.op-cards', { style: { '--cw': cw + 'px' } }, cards.map((c) => c.el));
    const caption = h('div.op-caption');
    const hint = h('p.op-hint', 'El sobre vibra…');
    const btnAll = h('button.btn.gold', { type: 'button', hidden: true, onClick: () => revealAll() }, 'Revelar todo');
    const btnSkip = h('button.btn.ghost.sm', { type: 'button', onClick: skip }, 'Saltar animación');
    const btnDone = h('button.btn.gold.lg', { type: 'button', hidden: true, onClick: () => proceed() }, 'Continuar');
    const flash = h('div.op-flash');
    const rays = h('div.op-rays');
    const under = h('div.op-under');
    const stage = h('div.op-stage', rays, packEl, under, cardsBox);
    const overlay = h('div.opening', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Apertura de ' + pack.name, style: { '--pw': `clamp(150px, 36vmin, 290px)` } },
      h('div.op-bg'), h('h2.op-title', pack.name), stage, flash, caption, hint,
      h('div.op-actions', btnSkip, btnAll, btnDone));
    document.body.append(overlay);
    document.body.classList.add('modal-open');
    requestAnimationFrame(() => overlay.classList.add('in'));

    /* ── Cartas ── */
    function buildCard(it, i) {
      const mid = (i - (n - 1) / 2);
      const x = mid * spacing, y = Math.abs(mid) ** 2 * cw * 0.045, a = mid * spread;
      const front = h('div.oc-face.oc-front');
      if (it.kind === 'arcana') front.append(fromHTML(arcanaSVG(it.id, { foil: !!it.foil }), 'oc-art'));
      else front.append(h('div.oc-item', h('span.oc-item-ico', { html: icon(it.icon, 54) }), h('b', it.name), h('span.oc-item-qty', '×' + fmt(it.qty ?? 1))));
      if (it.foil) front.append(h('div.oc-foil'));
      front.append(h('div.oc-glare'));
      const tags = h('div.oc-tags');
      if (it.kind === 'arcana' && it.isNew) tags.append(h('span.oc-tag.new', 'Nueva'));
      else if (it.kind === 'arcana' && it.dupe) tags.append(h('span.oc-tag.dupe', it.dust ? `+${it.dust} polvo` : 'Repetida'));
      if (it.foil) tags.append(h('span.oc-tag.foil', 'Foil'));
      front.append(tags);
      const back = h('div.oc-face.oc-back', fromHTML(cardBackSVG(), 'oc-art'));
      const inner = h('div.oc-inner', back, front);
      const tl = h('div.oc-tilt', inner);
      const el = h('div.oc.r-' + it.rarity, { role: 'button', tabindex: '0', 'aria-label': `Carta ${i + 1} sin revelar`, style: { '--cw': cw + 'px', opacity: 0, transform: 'translate(0, 0) scale(.4)' } }, tl);
      const c = { it, el, tl, inner, x, y, a, flipped: false, i, home: `translate(${x}px, ${y}px) rotate(${a}deg)` };
      el.addEventListener('click', () => flip(c));
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(c); } });
      return c;
    }

    /* ── Efectos por rareza ── */
    function burst(c) {
      const r = c.it.rarity;
      const box = h('div.fx', { style: { '--rc': `var(--r-${r})` } });
      c.el.append(box);
      const level = RAR_ORDER[r];
      const disc = h('div.fx-disc'); const ring = h('div.fx-ring');
      box.append(disc, ring);
      A(disc, [{ transform: 'translate(-50%,-50%) scale(.2)', opacity: .95 }, { transform: `translate(-50%,-50%) scale(${2 + level})`, opacity: 0 }], { duration: 700 + level * 250, easing: 'ease-out' }).then(() => disc.remove());
      A(ring, [{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 }, { transform: `translate(-50%,-50%) scale(${2.2 + level * .6})`, opacity: 0 }], { duration: 900 + level * 250, easing: 'cubic-bezier(.1,.8,.3,1)' }).then(() => ring.remove());
      const count = [6, 16, 30, 56][level];
      for (let k = 0; k < count && !reduce; k++) {
        const p = h('i.fx-p' + (r === 'mitico' && k % 3 === 0 ? '.w' : ''));
        const ang = Math.random() * Math.PI * 2, dist = (60 + Math.random() * 170) * (1 + level * .35);
        const sz = 2 + Math.random() * (3 + level);
        p.style.cssText = `width:${sz}px;height:${sz}px`;
        box.append(p);
        A(p, [{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(ang) * dist}px), calc(-50% + ${Math.sin(ang) * dist + 30 + level * 20}px)) scale(.2)`, opacity: 0 }], { duration: 800 + Math.random() * 900, easing: 'cubic-bezier(.1,.7,.3,1)' }).then(() => p.remove());
      }
      if (r === 'mitico') {
        under.append(h('div.fx-rays', { style: { '--cw': cw + 'px', left: `calc(50% + ${c.x}px)`, top: `calc(50% + ${c.y - ch * 0.07}px)` } }));
        A(flash, [{ opacity: 0 }, { opacity: .6, offset: .15 }, { opacity: 0 }], { duration: 1000, easing: 'ease-out', fill: 'none' });
        A(stage, [{ transform: 'translate(0,0)' }, { transform: 'translate(-8px,4px)' }, { transform: 'translate(7px,-5px)' }, { transform: 'translate(-5px,-3px)' }, { transform: 'translate(4px,3px)' }, { transform: 'translate(0,0)' }], { duration: 520, fill: 'none' });
      } else if (r === 'epico') {
        A(flash, [{ opacity: 0 }, { opacity: .32, offset: .2, backgroundColor: 'rgba(164,91,224,1)' }, { opacity: 0 }], { duration: 800, fill: 'none' });
        A(stage, [{ transform: 'translate(0,0)' }, { transform: 'translate(-3px,2px)' }, { transform: 'translate(3px,-2px)' }, { transform: 'translate(0,0)' }], { duration: 300, fill: 'none' });
      }
    }

    let flippedCount = 0;
    async function flip(c) {
      if (!ready || c.flipped) return;
      c.flipped = true;
      flippedCount++;
      const r = c.it.rarity, level = RAR_ORDER[r];
      c.el.style.zIndex = 20 + flippedCount;
      c.el.setAttribute('aria-label', `${c.it.name}${c.it.label && c.it.kind === 'arcana' ? ', ' + c.it.label : ''}`);
      // anticipación para épicas y míticas
      if (level >= 2 && !reduce && !skipped) {
        c.el.classList.add('charging');
        await A(c.tl, [{ transform: 'translate(0,0) rotate(0)' }, { transform: 'translate(-3px,0) rotate(-1.5deg)' }, { transform: 'translate(3px,0) rotate(1.5deg)' }, { transform: 'translate(-3px,0) rotate(-1.5deg)' }, { transform: 'translate(0,0)' }], { duration: level === 3 ? 640 : 380, iterations: level === 3 ? 2 : 1, fill: 'none' });
        c.el.classList.remove('charging');
      }
      c.el.classList.add('flipped');
      c.el.style.transform = `translate(${c.x}px, ${c.y - ch * 0.07}px) rotate(0deg) scale(1.12)`;
      setTimeout(() => { burst(c); showCaption(c); c.el.classList.add('revealed'); tilt(c.tl, { max: 16 }); }, skipped ? 0 : 280);
      if (flippedCount === n) setTimeout(finish, skipped ? 0 : 900);
    }

    function showCaption(c) {
      const it = c.it;
      caption.replaceChildren(
        h('div.cap-name', it.name),
        h('div.cap-sub', it.kind === 'arcana' ? h('span.chip.r-' + it.rarity, it.label) : h('span.chip.r-' + it.rarity, it.label),
          it.kind === 'arcana' && it.isNew && h('span.badge', 'Nueva'),
          it.kind === 'arcana' && !it.isNew && it.dupe && h('span.chip.ok', it.dust ? `Repetida: +${it.dust} polvo` : 'Repetida: +1 copia extra'),
          it.foil && h('span.chip', 'Foil')));
      caption.classList.remove('pop'); void caption.offsetWidth; caption.classList.add('pop');
    }

    async function revealAll() {
      if (revealing || !ready) return;
      revealing = true; btnAll.disabled = true;
      for (const c of cards) { if (!c.flipped) { flip(c); await wait(c.it.rarity === 'mitico' ? 1500 : RAR_ORDER[c.it.rarity] >= 2 ? 900 : 420); } }
    }

    function finish() {
      hint.textContent = n === 1 ? 'Ese es tu destino.' : 'El destino está echado.';
      btnAll.hidden = true; btnDone.hidden = false; btnSkip.hidden = true;
      btnDone.focus?.();
    }

    function close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      overlay.classList.remove('in'); overlay.classList.add('out');
      document.body.classList.remove('modal-open');
      setTimeout(() => { overlay.remove(); onClose?.(); resolve(); }, 350);
    }
    function onKey(e) {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (epic) { if (epic.done) epic.finish(); else skip(); return; }
      if (!ready) skip(); else if (flippedCount < n) revealAll(); else proceed();
    }

    /* ── Momento ÉPICO: baraja exótica ── */
    let epic = null;
    async function proceed() {
      if (closed || epic) return;
      btnDone.hidden = true; btnAll.hidden = true;
      for (const it of deckItems.splice(0)) await epicDeck(it);
      close();
    }

    function epicDeck(it) {
      return new Promise((done) => {
        if (reduce) skipped = true;
        const W2 = window.innerWidth, H2 = window.innerHeight;
        const ecw = Math.round(clamp(Math.min(W2 * 0.2, H2 * 0.27), 74, 190));
        const nE = EPIC_CARDS.length, half = (nE - 1) / 2;
        const maxAng = W2 < 560 ? 40 : 54, step = maxAng / half;
        const bg = h('div.ep-bg'), glow = h('div.ep-glow');
        const rays = h('div.ep-rays'), rays2 = h('div.ep-rays.b');
        const embers = h('div.ep-embers');
        for (let k = 0; k < (reduce ? 0 : 38); k++) {
          embers.append(h('i', { style: { left: (Math.random() * 100).toFixed(1) + '%', '--s': (2 + Math.random() * 4).toFixed(1) + 'px', '--d': (5 + Math.random() * 7).toFixed(1) + 's', '--dl': (-Math.random() * 10).toFixed(1) + 's', '--x': ((Math.random() - 0.5) * 120).toFixed(0) + 'px' } }));
        }
        const cards = EPIC_CARDS.map((c, i) => {
          const front = h('div.ep-face.front', fromHTML(deckCard(it.id, c, true), 'ep-art'), h('div.ep-sheen'));
          const back = h('div.ep-face.back', fromHTML(deckBack(it.id, true), 'ep-art'));
          const inner = h('div.ep-inner', back, front);
          const el = h('div.ep-card' + (i === 3 ? '.mid' : ''), { style: { opacity: 0, zIndex: i === 3 ? 9 : 8 - Math.abs(i - 3) } }, inner);
          return { el, inner, ang: (i - half) * step, i };
        });
        const fanBox = h('div.ep-fan', { style: { '--ecw': ecw + 'px' } }, cards.map((c) => c.el));
        const fanTilt = h('div.ep-tilt', fanBox);
        const kicker = h('div.ep-kicker');
        const name = h('h2.ep-name');
        const tags = h('div.ep-tags');
        const btn = h('button.btn.gold.lg', { type: 'button', hidden: true }, 'Continuar');
        const box = h('div.ep-text', kicker, name, tags);
        const ep = h('div.ep', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Baraja exótica: ' + it.name }, bg, rays, rays2, glow, embers, fanTilt, box, h('div.ep-actions', btn));
        epic = { done: false, finish: () => finish() };
        overlay.append(ep);
        ep.addEventListener('click', (e) => { if (!epic.done && !e.target.closest('button')) skip(); });
        const disposeTilt = tilt(fanTilt, { max: 9 });
        let ended = false;
        function finish() { if (ended) return; ended = true; disposeTilt(); A(ep, [{ opacity: 1 }, { opacity: 0 }], { duration: 450 }).then(() => { ep.remove(); epic = null; done(); }); }
        btn.addEventListener('click', finish);

        (async () => {
          kicker.textContent = 'Algo se agita en el mazo…';
          await A(ep, [{ opacity: 0 }, { opacity: 1 }], { duration: 650 });
          A(rays, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.4)' }, { opacity: .85, transform: 'translate(-50%,-50%) scale(1)' }], { duration: 1600, easing: 'ease-out' });
          A(glow, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.3)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)' }], { duration: 2000, easing: 'ease-in' });
          // la pila entra boca abajo
          for (const c of cards) c.inner.style.transform = 'rotateY(180deg)';
          await Promise.all(cards.map((c, i) => wait(i * 60).then(() => {
            c.el.style.opacity = 1;
            return A(c.el, [{ transform: `translateY(${ecw * 1.4}px) scale(.55)`, opacity: 0 }, { transform: `translateY(${-i * 1.2}px) scale(1)`, opacity: 1 }], { duration: 700, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
          })));
          // temblor creciente de la pila
          const kf = [];
          for (let k = 0; k <= 18; k++) { const q = k / 18, amp = 1 + q * 9; kf.push({ transform: `translate(${(k % 2 ? 1 : -1) * amp * (.5 + Math.random() * .6)}px, ${((k % 3) - 1) * amp * .4}px) rotate(${(k % 2 ? 1 : -1) * q * 2.6}deg)` }); }
          await A(fanBox, kf, { duration: 1400, easing: 'linear', fill: 'none' });
          // estallido y abanico
          kicker.textContent = '';
          flash.style.zIndex = 60;
          A(flash, [{ opacity: 0 }, { opacity: .9, offset: .22 }, { opacity: 0 }], { duration: 1100, easing: 'ease-out', fill: 'none' });
          A(ep, [{ transform: 'translate(0,0)' }, { transform: 'translate(-7px,4px)' }, { transform: 'translate(6px,-5px)' }, { transform: 'translate(-4px,-3px)' }, { transform: 'translate(0,0)' }], { duration: 480, fill: 'none' });
          const lift = ecw * 0.05;
          await Promise.all(cards.map((c, i) => wait(i * 85).then(() => {
            A(c.inner, [{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0deg)' }], { duration: 760, delay: 140, easing: 'cubic-bezier(.3,1.2,.5,1)' });
            const mid = i === 3;
            return A(c.el, [{ transform: 'translateY(0) rotate(0deg) scale(1)' }, { transform: `rotate(${c.ang * 1.12}deg) translateY(${-lift * 2}px) scale(1.04)`, offset: .62 }, { transform: `rotate(${c.ang}deg) translateY(${mid ? -ecw * 0.12 : 0}px) scale(${mid ? 1.1 : 1})` }], { duration: 1150, easing: 'cubic-bezier(.2,.9,.3,1)' });
          })));
          for (const c of cards) {
            c.el.getAnimations().forEach((a) => a.cancel()); c.inner.getAnimations().forEach((a) => a.cancel());
            c.el.style.opacity = 1; c.el.style.transform = `rotate(${c.ang}deg) translateY(${c.i === 3 ? -ecw * 0.12 : 0}px) scale(${c.i === 3 ? 1.1 : 1})`; c.inner.style.transform = 'rotateY(0deg)';
          }
          ep.classList.add('revealed');
          // nombre y etiqueta
          kicker.textContent = 'Baraja exótica' + (it.baseName && it.baseName !== it.name ? ' · ' + it.baseName : '');
          name.textContent = it.name;
          const dupe = it.isNew === false || it.dupe;
          tags.append(dupe ? h('span.ep-tag.dupe', `+${it.dust ?? 500} polvo`) : h('span.ep-tag.new', 'Nueva'), h('span.ep-tag.exo', 'Exótica'));
          if (dupe) tags.append(h('small', 'Ya la tenías: se convierte en polvo.'));
          box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
          epic.done = true;
          btn.hidden = false; btn.focus?.();
        })();
      });
    }
    document.addEventListener('keydown', onKey);
    overlay._close = close;

    /* ── Guion ── */
    (async () => {
      await wait(350);
      // entrada del sobre
      await A(packEl, [{ transform: 'translate(-50%,-46%) scale(.55) rotate(-4deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1) rotate(0)', opacity: 1 }], { duration: 650, easing: 'cubic-bezier(.2,1.2,.4,1)' });
      await wait(250);
      // temblor creciente
      const kf = [];
      const steps = 22;
      for (let i = 0; i <= steps; i++) {
        const k = i / steps, amp = 1 + k * 11;
        kf.push({ transform: `translate(calc(-50% + ${(i % 2 ? 1 : -1) * amp * (.6 + Math.random() * .6)}px), calc(-50% + ${((i % 3) - 1) * amp * .4}px)) rotate(${(i % 2 ? 1 : -1) * k * 3.2}deg) scale(${1 + k * .06})` });
      }
      A(glow, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.6)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1.5)' }], { duration: 1500, easing: 'ease-in' });
      A(rays, [{ opacity: 0 }, { opacity: .8 }], { duration: 1500 });
      hint.textContent = 'El sobre vibra…';
      await A(packEl, kf, { duration: 1500, easing: 'linear' });
      // rasgado
      hint.textContent = '';
      botEl.style.transformOrigin = '50% 100%';
      topEl.style.transformOrigin = '0% ' + TEAR_Y + '%';
      A(slit, [{ opacity: 0, transform: 'translateX(-50%) scaleX(.1)' }, { opacity: 1, transform: 'translateX(-50%) scaleX(1.25)' }], { duration: 260 });
      A(flash, [{ opacity: 0 }, { opacity: .65, offset: .3 }, { opacity: 0 }], { duration: 650, fill: 'none' });
      setTimeout(() => A(slit, [{ opacity: 1 }, { opacity: 0 }], { duration: 500 }), skipped ? 0 : 280);
      A(topEl, [{ transform: 'rotate(0)', opacity: 1 }, { transform: 'rotate(-6deg) translateY(-6px)', opacity: 1, offset: .25 }, { transform: 'translate(-40px,-30vh) rotate(-38deg)', opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.4,0,.7,.4)' });
      await wait(260);
      // cartas fuera
      const py = 0;
      await Promise.all(cards.map((c, i) => wait(i * 150).then(() => {
        c.el.style.opacity = 1;
        return A(c.el, [{ transform: `translate(0, ${py + ch * .1}px) rotate(0) scale(.45)`, opacity: 0 }, { transform: `translate(${c.x * .3}px, ${-ch * .55}px) rotate(${c.a * .5}deg) scale(.9)`, opacity: 1, offset: .45 }, { transform: c.home + ' scale(1)', opacity: 1 }], { duration: 850, easing: 'cubic-bezier(.2,.9,.3,1.05)' });
      })));
      for (const c of cards) {
        c.el.style.transition = 'none';
        for (const a of c.el.getAnimations()) a.cancel();
        c.el.style.transform = c.home + ' scale(1)'; c.el.style.opacity = 1;
        void c.el.offsetWidth;
        c.el.style.transition = ''; c.el.classList.add('out');
      }
      A(botEl, [{ transform: 'translateY(0) rotate(0)', opacity: 1 }, { transform: 'translateY(46vh) rotate(8deg)', opacity: 0 }], { duration: 800, easing: 'ease-in' });
      A(glow, [{ opacity: 1 }, { opacity: 0 }], { duration: 900 });
      ready = true;
      if (!n) { btnSkip.hidden = true; hint.textContent = ''; if (deckItems.length) proceed(); else finish(); return; }
      btnSkip.hidden = true; btnAll.hidden = false;
      hint.textContent = n === 1 ? 'Toca la carta para revelarla.' : 'Toca cada carta para revelarla.';
      overlay.classList.add('ready');
    })();
  });
}

export function forceCloseOpening() {
  document.querySelectorAll('.opening').forEach((o) => o._close?.());
}
