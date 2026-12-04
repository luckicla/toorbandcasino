// Apertura de la caja de una baraja: se rompe el precinto, se abre la tapa, salen las cartas y se despliegan en abanico.
// Si la caja trae la baraja exótica (2 %) hay un giro dramático: la caja se transforma en su versión exótica, rayos, partículas
// y el nombre exótico con «¡EXÓTICA! (2 %)». También la usa la apertura de sobres (fromPack) con la caja exótica ya revelada.
import { h, sleep, clamp, reducedMotion } from './ui.js';
import { deckBox3D } from './deckui.js';
import { loadDecks, deckName, DECK_BOX_EXOTIC_ODDS, pct } from './decks.js';
import { music } from './audio/music.js';
import { rayTexture } from './openfx.js';
import { quality } from './quality.js';

const SHARD_COLORS = ['#ffe9a8', '#ffffff', '#e8c56d', '#ff8a5a', '#fff3c4'];

/**
 * @param {object} o
 *  deckId, exotic (la caja trae la exótica), fromPack (viene de un sobre: la caja ya es exótica al empezar),
 *  isNew / dust (exótica repetida de sobre → polvo), onEquip(exotic) opcional (botón «Equipar ahora»).
 * @returns Promise<{equipped:boolean}> al cerrar.
 */
export async function playBoxOpening({ deckId, exotic = false, fromPack = false, isNew = true, dust = null, onEquip = null } = {}) {
  try { await loadDecks(); } catch { /* nombres por id */ }
  return scene({ deckId, exotic, fromPack, isNew, dust, onEquip });
}

function scene({ deckId, exotic, fromPack, isNew, dust, onEquip }) {
  return new Promise((resolve) => {
    const reduce = reducedMotion();
    const active = new Set();
    let skipped = false, closed = false, finished = false, equipped = false;
    const startExo = exotic && fromPack, morph = exotic && !fromPack;
    const baseName = deckName(deckId), exoName = deckName(deckId, true);

    const A = (el, kf, opt) => {
      const a = el.animate(kf, { fill: 'both', ...opt });
      active.add(a);
      a.finished.then(() => active.delete(a), () => active.delete(a));
      if (skipped) a.finish();
      return a.finished.catch(() => {});
    };
    const wait = (ms) => (skipped || reduce ? Promise.resolve() : sleep(ms));
    const skip = () => { skipped = true; for (const a of [...active]) { try { a.finish(); } catch { /* ya terminada */ } } };

    /* ── DOM ── */
    const bx = deckBox3D(deckId, { exotic: startExo, still: true, cards: 7, tiltMax: 0 });
    const P = bx.parts;
    const pose = h('div.bxo-pose', bx.el);
    const stage = h('div.bxo-stage', pose);
    // rayos: texturas pre-renderizadas (sin repeating-conic-gradient + mask sobre una capa de 170vmax)
    const texA = rayTexture({ color: '#ffd678', alpha: 0.55, wedge: 2, period: 10, hold: 0.09, end: 0.9, size: 640 });
    const texB = rayTexture({ color: '#ff7846', alpha: 0.45, from: 5, wedge: 1, period: 15, hold: 0.09, end: 0.9, size: 640 });
    const glow = h('div.bxo-glow'), rays = h('div.bxo-rays', { style: { '--tex': texA } }), rays2 = h('div.bxo-rays.b', { style: { '--tex': texB } }), beam = h('div.bxo-beam');
    const fxBox = h('div.bxo-fx');
    const embers = h('div.ep-embers', { hidden: true });
    if (!reduce) {
      for (let k = 0; k < 38; k++) embers.append(h('i', { style: { left: (Math.random() * 100).toFixed(1) + '%', '--s': (2 + Math.random() * 4).toFixed(1) + 'px', '--d': (5 + Math.random() * 7).toFixed(1) + 's', '--dl': (-Math.random() * 10).toFixed(1) + 's', '--x': ((Math.random() - 0.5) * 120).toFixed(0) + 'px' } }));
    }
    const flash = h('div.bxo-flash');
    const exoBanner = h('div.bxo-exo', h('b', '¡EXÓTICA!', morph && h('small', { style: 'font-size:.5em;letter-spacing:.06em' }, ` (${pct(DECK_BOX_EXOTIC_ODDS)})`)));
    const kicker = h('div.bxo-kicker'), name = h('h2.bxo-name'), tags = h('div.bxo-tags');
    const textBox = h('div.bxo-text', kicker, name, tags);
    const btnSkip = h('button.btn.ghost.sm', { type: 'button', onClick: () => skip() }, 'Saltar animación');
    const btnEquip = h('button.btn.ghost.lg', { type: 'button', hidden: true, onClick: async () => { btnEquip.disabled = true; try { await onEquip(exotic); equipped = true; } catch { /* lo avisa quien llama */ } close(); } }, 'Equipar ahora');
    const btnDone = h('button.btn.gold.lg', { type: 'button', hidden: true, onClick: () => close() }, 'Continuar');
    const title = h('h2.op-title', startExo ? 'Baraja exótica' : 'Abriendo la caja');
    const overlay = h('div.opening.bxo' + (exotic ? '.exotic' : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Apertura de la caja de ' + baseName },
      h('div.op-bg'), title, rays, rays2, glow, embers, stage, beam, fxBox, flash, exoBanner, textBox, h('div.bxo-actions', btnSkip, btnEquip, btnDone));
    document.body.append(overlay); document.body.classList.add("pk-open");
    document.body.classList.add('modal-open');
    requestAnimationFrame(() => overlay.classList.add('in'));

    /* ── utilidades visuales ── */
    const centerOf = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    function shards(cx, cy, n, power = 1, colors = SHARD_COLORS) {
      if (reduce) return;
      for (let k = 0; k < n; k++) {
        const s = 3 + Math.random() * 6 * power, el = h('i.bxo-shard', { style: { width: s + 'px', height: s * (0.5 + Math.random()) + 'px', background: colors[k % colors.length], left: cx + 'px', top: cy + 'px', boxShadow: `0 0 ${s * 1.5}px ${colors[k % colors.length]}` } });
        fxBox.append(el);
        const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, dist = (80 + Math.random() * 240) * power;
        A(el, [{ transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(ang) * dist}px), calc(-50% + ${Math.sin(ang) * dist * 0.7}px)) rotate(${(Math.random() - 0.5) * 540}deg)`, opacity: 1, offset: 0.45 }, { transform: `translate(calc(-50% + ${Math.cos(ang) * dist * 1.15}px), calc(-50% + ${Math.sin(ang) * dist * 0.7 + 200 + Math.random() * 140}px)) rotate(${(Math.random() - 0.5) * 900}deg)`, opacity: 0 }], { duration: 900 + Math.random() * 900, easing: 'cubic-bezier(.2,.7,.4,1)' }).then(() => el.remove());
      }
    }
    const shake = (el, amp = 6, ms = 480) => A(el, [{ transform: 'translate(0,0)' }, { transform: `translate(${-amp}px,${amp * 0.6}px)` }, { transform: `translate(${amp * 0.9}px,${-amp * 0.7}px)` }, { transform: `translate(${-amp * 0.6}px,${-amp * 0.4}px)` }, { transform: `translate(${amp * 0.5}px,${amp * 0.5}px)` }, { transform: 'translate(0,0)' }], { duration: ms, fill: 'none' });
    const flashOn = (peak = 0.9, ms = 900) => A(flash, [{ opacity: 0 }, { opacity: peak, offset: 0.2 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'none' });
    const setCam = (bxDeg, byDeg) => { P.tilt.style.setProperty('--bx', bxDeg + 'deg'); P.tilt.style.setProperty('--by', byDeg + 'deg'); };

    /* ── cierre ── */
    function close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey, true);
      bx.dispose();
      overlay.classList.remove('in'); overlay.classList.add('out');
      document.body.classList.remove('modal-open');
      if (!document.querySelector(".opening.pk")) document.body.classList.remove("pk-open"); setTimeout(() => { overlay.remove(); resolve({ equipped }); }, 350);
    }
    function onKey(e) {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (finished) close(); else skip();
    }
    document.addEventListener('keydown', onKey, true);
    overlay._close = close;
    overlay.addEventListener('click', (e) => { if (!finished && !e.target.closest('button')) skip(); });

    /* ── guion ── */
    (async () => {
      const { w: bw, h: bh, d: bd } = P.dims();
      const zOf = (c) => Number(c.style.getPropertyValue('--k')) * bd * 0.06;
      if (exotic) overlay.classList.add('dark');
      // posición inicial: la caja gira hasta quedar de tres cuartos
      setCam(-14, startExo ? 380 : 200);
      kicker.textContent = startExo ? 'Algo se agita en el mazo…' : '';
      await wait(250);
      requestAnimationFrame(() => setCam(-11, 24));
      if (startExo) {
        A(rays, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 0.85, transform: 'scale(1)' }], { duration: 1600, easing: 'ease-out' });
        A(glow, [{ opacity: 0 }, { opacity: 1 }], { duration: 2000, easing: 'ease-in' });
      }
      await A(pose, [{ transform: 'translateY(32vh) scale(.5) rotate(-8deg)', opacity: 0 }, { transform: 'translateY(0) scale(1) rotate(0)', opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.2,1.1,.4,1)' });
      await wait(startExo ? 700 : 350);

      // anticipación: el precinto brilla y la caja vibra
      kicker.textContent = morph ? 'El precinto vibra de un modo extraño…' : 'El precinto se resiste…';
      P.seal?.classList.add('glow');
      A(glow, [{ opacity: glow.style.opacity || 0, transform: 'translate(-50%,-50%) scale(.6)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1.2)' }], { duration: 1300, easing: 'ease-in' });
      if (morph) { A(rays, [{ opacity: 0 }, { opacity: 0.75 }], { duration: 1300 }); }
      const kf = [];
      for (let i = 0; i <= 20; i++) { const k = i / 20, amp = 1 + k * (morph ? 12 : 8); kf.push({ transform: `translate(${(i % 2 ? 1 : -1) * amp * (0.6 + Math.random() * 0.6)}px, ${((i % 3) - 1) * amp * 0.35}px) rotate(${(i % 2 ? 1 : -1) * k * 2.4}deg) scale(${1 + k * 0.05})` }); }
      await A(pose, kf, { duration: morph ? 1500 : 1100, easing: 'linear' });

      // el precinto se rompe
      kicker.textContent = '';
      P.seal?.classList.remove('glow');
      const [sx, sy] = P.seal ? centerOf(P.seal) : [innerWidth / 2, innerHeight / 2];
      const halves = P.breakSeal();
      if (halves) {
        A(halves.l, [{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${-bw * 0.35}px, ${bh * 0.55}px) rotate(-62deg)`, opacity: 0 }], { duration: 850, easing: 'cubic-bezier(.3,0,.8,.6)' });
        A(halves.r, [{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${bw * 0.35}px, ${bh * 0.62}px) rotate(70deg)`, opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.3,0,.8,.6)' });
      }
      shards(sx, sy, 18, 0.8);
      flashOn(0.45, 600);
      shake(pose, 5, 360);
      await wait(380);

      // giro dramático + transformación en exótica
      if (morph) {
        kicker.textContent = '¡Esa caja no es normal!';
        music.stinger('cajaexotica'); // el golpe cae con el destello (≈1,2 s)
        const spinEl = bx.el.querySelector('.bx3d-spin');
        A(pose, [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-5vh) scale(1.16)' }], { duration: 2300, easing: 'ease-in-out' });
        A(rays, [{ opacity: 0.75 }, { opacity: 1 }], { duration: 2000 });
        await A(spinEl, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(560deg)' }], { duration: 1200, easing: 'cubic-bezier(.55,0,.9,.55)' });
        // destello: bajo la luz blanca el arte pasa a la versión exótica
        P.setExotic(true);
        overlay.classList.add('exotic');
        embers.hidden = false;
        A(rays2, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 0.9, transform: 'scale(1)' }], { duration: 1400, easing: 'ease-out' });
        A(glow, [{ opacity: 1 }, { opacity: 1 }], { duration: 10 });
        flashOn(1, 1200); shake(overlay, 9, 520);
        shards(innerWidth / 2, innerHeight * 0.5, 46, 1.6);
        await A(spinEl, [{ transform: 'rotateY(560deg)' }, { transform: 'rotateY(1080deg)' }], { duration: 1100, easing: 'cubic-bezier(.1,.75,.2,1)' });
        spinEl.getAnimations().forEach((a) => a.cancel()); spinEl.style.transform = '';
        kicker.textContent = '';
        title.textContent = 'Baraja exótica';
        A(exoBanner, [{ opacity: 0, transform: 'scale(3.2)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 650, easing: 'cubic-bezier(.2,1.3,.4,1)' });
        shake(overlay, 5, 420);
        await wait(1100);
        A(pose, [{ transform: 'translateY(-5vh) scale(1.16)' }, { transform: 'translateY(0) scale(1)' }], { duration: 600, easing: 'ease-in-out' });
      } else if (startExo) {
        flashOn(0.85, 1100); embers.hidden = false;
        shards(innerWidth / 2, innerHeight * 0.5, 30, 1.3);
        A(exoBanner, [{ opacity: 0, transform: 'scale(3)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 650, easing: 'cubic-bezier(.2,1.3,.4,1)' });
        await wait(900);
      }

      // se abre la tapa
      kicker.textContent = exotic ? '' : '¡Ábrete!';
      setCam(-27, 10);
      A(beam, [{ opacity: 0 }, { opacity: exotic ? 1 : 0.85 }], { duration: 700, easing: 'ease-out' });
      A(glow, [{ opacity: 0.6 }, { opacity: 1 }], { duration: 900 });
      A(rays, [{ opacity: 0 }, { opacity: 0.85 }], { duration: 1200 });
      await A(P.hinge, [{ transform: `translateZ(${-bd / 2}px) rotateX(0deg)` }, { transform: `translateZ(${-bd / 2}px) rotateX(122deg)` }], { duration: 850, easing: 'cubic-bezier(.3,1.35,.5,1)' });
      shards(...centerOf(P.hinge), 14, 0.7);
      await wait(150);

      // las cartas salen deslizándose
      const n = P.cards.length, rise = bh * 0.62;
      await Promise.all(P.cards.map((c, i) => wait(i * 120).then(() => A(c, [{ transform: `translateZ(${zOf(c)}px) translateY(0)` }, { transform: `translateZ(${zOf(c)}px) translateY(${-rise * (0.55 + i * 0.03)}px) rotate(${(i - (n - 1) / 2) * 1.2}deg)`, offset: 0.7 }, { transform: `translateZ(${i * 3}px) translateY(${-rise}px) rotate(0deg)` }], { duration: 800, easing: 'cubic-bezier(.2,.9,.3,1)' }))));
      beam.style.opacity = 0.0;
      A(beam, [{ opacity: 0.8 }, { opacity: 0 }], { duration: 700 });

      // la caja cae y las cartas se despliegan en abanico
      const shell = [...P.box.children].filter((el) => !el.classList.contains('bx-card'));
      for (const el of shell) A(el, [{ transform: getComputedStyle(el).transform === 'none' ? 'none' : getComputedStyle(el).transform }, { transform: `translateY(${bh * 1.6}px) ` + (getComputedStyle(el).transform === 'none' ? '' : getComputedStyle(el).transform) }], { duration: 700, easing: 'cubic-bezier(.6,0,.9,.5)' });
      setCam(-5, 0);
      kicker.textContent = '';
      const maxAng = innerWidth < 560 ? 40 : 52, half = (n - 1) / 2, stepA = maxAng / half;
      A(pose, [{ transform: 'translateY(0) scale(1)' }, { transform: `translateY(${bh * 0.12}px) scale(${innerWidth < 560 ? 0.92 : 1})` }], { duration: 1300, easing: 'ease-in-out', delay: 250 });
      await wait(260);
      await Promise.all(P.cards.map((c, i) => wait(i * 70).then(() => A(c, [{ transform: `translateZ(${i * 3}px) translateY(${-rise}px) rotate(0deg)` }, { transform: `translateZ(${i * 3}px) translateY(${-rise}px) rotate(${(i - half) * stepA * 1.12}deg)`, offset: 0.65 }, { transform: `translateZ(${i * 3}px) translateY(${-rise}px) rotate(${(i - half) * stepA}deg)` }], { duration: 1000, easing: 'cubic-bezier(.2,.9,.3,1)' }))));
      for (const el of shell) el.style.visibility = 'hidden';
      // volteo de las cartas
      await Promise.all(P.cards.map((c, i) => wait(i * 90).then(() => {
        const inner = c.querySelector('.bx-card-in');
        if (!quality.fx.flip3d) {   // calidad Baja: fundido en lugar de giro 3D (el CSS anula la rotación; ver css/quality.css)
          const [fb, ff] = [c.querySelector('.bx-cback'), c.querySelector('.bx-cfront')];
          return Promise.all([A(fb, [{ opacity: 1 }, { opacity: 0 }], { duration: 480, easing: 'ease-out' }), A(ff, [{ opacity: 0 }, { opacity: 1 }], { duration: 480, easing: 'ease-out' })]);
        }
        return A(inner, [{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0deg)' }], { duration: 700, easing: 'cubic-bezier(.3,1.2,.5,1)' });
      })));
      if (exotic) for (const c of P.cards) c.classList.add('shine');
      if (exotic) shards(innerWidth / 2, innerHeight * 0.4, 24, 1.1);

      // nombre y etiquetas
      title.textContent = exotic ? 'Baraja exótica' : 'Baraja nueva';
      kicker.textContent = exotic ? (morph ? `Baraja exótica · ${baseName}` : 'Baraja exótica' + (exoName !== baseName ? ' · ' + baseName : '')) : 'Tu nueva baraja';
      name.textContent = exotic ? exoName : baseName;
      const dupe = fromPack && (isNew === false);
      tags.append(...(exotic
        ? [dupe ? h('span.ep-tag.dupe', `+${dust ?? 500} polvo`) : h('span.ep-tag.new', 'Nueva'), h('span.ep-tag.exo', 'Exótica'),
          morph && h('small', `También tienes «${baseName}» normal.`), dupe && h('small', 'Ya la tenías: se convierte en polvo.')].filter(Boolean)
        : [h('span.ep-tag.new', 'Nueva')]));
      textBox.classList.add('pop');
      btnSkip.hidden = true; btnDone.hidden = false;
      if (onEquip && !dupe) { btnEquip.hidden = false; }
      finished = true;
      btnDone.focus?.();
    })().catch((e) => { console.warn('[caja] animación interrumpida', e); finished = true; close(); });
  });
}

export function forceCloseBoxOpening() {
  document.querySelectorAll('.bxo').forEach((o) => o._close?.());
}
