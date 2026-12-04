// Toorband Casino · tutorial · el guion de El Cartomante (frases de una línea; el jugador DEBE hacer cada gesto).
// env: { D (Director), openTable(mode) -> {R, G, t, destroy}, openPack(), arcanaThumbs(ids), sleep(ms), finish(path?) }
import { TUTORIAL_TIRADA } from './guided.js';

const $ = (sel) => document.querySelector(sel);

/** Espera a que fn() sea cierto (sondeo por frames; el director ya cancela si se salta). */
const poll = (D, fn) => new Promise((res) => {
  const tick = () => { if (D.dead) return; let ok = false; try { ok = !!fn(); } catch { /* aún no */ } if (ok) res(true); else requestAnimationFrame(tick); };
  tick();
});
const once = (el, ev) => new Promise((res) => el.addEventListener(ev, () => res(true), { once: true }));
const used = (id) => (v) => !!v.you?.arcana?.find((a) => a.id === id)?.usedThisHand;
const seatsTargetable = (t) => () => [...t.seats.values()].filter((s) => s.el.classList.contains('targetable')).map((s) => s.el);

/**
 * Invocar un arcano a mano: tocar su carta → elegir orientación → «Invocar».
 * Cada gesto es un paso con foco; la mesa solo acepta el arcano y la orientación esperados.
 */
async function invokeFlow({ D, t, G }, { index, id, ori, open, pick, go }) {
  G.allow = () => false;
  await D.say({ text: open, target: () => t.tirada.el_of(index), hint: 'Toca la carta brillante', until: () => poll(D, () => t.modal.open) });
  const btn = () => (ori === 'reversed' ? t.modal.optR : t.modal.optU);
  await D.say({ text: pick, target: btn, hint: ori === 'reversed' ? 'Elige «Invertido»' : 'Elige «Derecho»', until: () => once(btn(), 'click') });
  G.allow = (a) => a.type === 'arcana' && a.id === id && a.orientation === ori;
  await D.say({ text: go, target: () => t.modal.ok, hint: 'Pulsa «Invocar»', until: () => poll(D, () => t.target || used(id)(G.view())) });
}

export async function run(env) {
  const { D, sleep } = env;
  const ctx = (b) => ({ D, t: b.R.table, G: b.G });

  /* ① Bienvenida y Óbolos (sobre el hub real) */
  D.chapter(0);
  await D.say({ text: 'Acércate, viajero. Soy El Cartomante, guardián de esta mesa.', next: 'Acercarme', noArrow: true });
  await D.say({ text: 'Aquí se apuesta con Óbolos: monedas ficticias, jamás dinero real. En la práctica usas fichas de práctica, que no gastan Óbolos.', target: () => $('.home-player .player-bal') || $('.player-bal'), next: 'Entendido' });

  /* ② Blackjack: Presagio opcional y un arcano DERECHO */
  D.chapter(1);
  D.idle('Barajando el Mazo del Destino…');
  const tb = await env.openTable('blackjack');
  const { R, G } = tb, t = R.table;
  G.allow = () => false;
  G.deal(0);
  await sleep(1300);
  await D.say({ text: 'Esta mesa tiene Presagios: cada mano revela una regla para todos. Hoy, La Estrella: ¡todos los arcanos están listos!', target: () => [t.omen.el, t.tirada.label], next: 'Siguiente' });

  G.allow = (a) => a.type === 'bet';
  await D.say({ text: 'Haz tu apuesta con fichas de juguete.', target: () => t.btnBet, hint: 'Pulsa «Apostar»', until: () => G.until((v) => v.phase === 'playing') });
  G.allow = () => false;
  D.idle();
  await sleep(1700);

  await invokeFlow(ctx(tb), {
    index: 0, id: 'hermit', ori: 'upright',
    open: 'Sumas 16 y una figura te pasaría de 21. Pide ayuda a un Arcano.',
    pick: 'Derecho te favorece a ti; invertido maldice a tus rivales. Elige Derecho.',
    go: 'El Ermitaño alza su linterna: descartará la carta que te pasaría. Luego descansará 3 manos.',
  });
  D.idle();
  await sleep(2400);
  G.allow = (a) => a.type === 'hit';
  await D.say({ text: 'La linterna vigila tu próxima carta. Ahora sí: pide carta.', target: () => t.bHit, hint: 'Pulsa «Pedir»', until: () => G.until((v) => v.phase === 'settle') });
  G.allow = () => false;
  D.idle();
  await sleep(3000);
  await D.say({ text: '¡La linterna se tragó al Rey! Veintiuno, y la banca se queda en 18.', next: 'Otra mano', target: () => [t.dealerCardsEl, t.seats.get('you')?.el] });

  /* ③ Otra mano: arcano INVERTIDO contra la banca */
  D.chapter(2);
  D.idle();
  G.deal(1, { auto: true });
  await G.until((v) => v.phase === 'playing' && v.turn === 'you');
  await sleep(2400);
  await D.say({ text: 'El Sol muestra las dos cartas de la banca: 16, y le toca robar.', target: () => [t.dealerCardsEl, t.omen.el], next: 'Siguiente' });
  await invokeFlow(ctx(tb), {
    index: 1, id: 'magician', ori: 'reversed',
    open: 'Veo el mazo: su próximo naipe es un 5, y le daría 21. ¡Invoca al Mago!',
    pick: 'Invertido maldice a la banca. Elige Invertido.',
    go: 'Un arcano por mano: la banca tomará la peor de dos cartas.',
  });
  D.idle();
  await sleep(2600);
  G.allow = (a) => a.type === 'stand';
  await D.say({ text: 'Con 18 te basta. Plántate.', target: () => t.bStand, hint: 'Pulsa «Plantarse»', until: () => G.until((v) => v.phase === 'settle') });
  G.allow = () => false;
  D.idle();
  await sleep(3000);
  await D.say({ text: '¡La banca se pasa! Tu Derecho te ayuda; tu Invertido castiga a la banca.', next: 'Siguiente', target: () => t.dealerEl });
  tb.destroy();

  /* ④ Vistazo a Hold'em: lo mismo, contra jugadores */
  D.chapter(3);
  D.idle('Cruzando a la otra mesa…');
  const hb = await env.openTable('holdem');
  const H = hb.R.table;
  hb.G.allow = () => false;
  hb.G.deal(0);
  await sleep(1700);
  hb.G.allow = (a) => a.type === 'call';
  await D.say({ text: "En Hold'em no hay banca: juegas contra otros. Todos ponen una apuesta inicial pequeña (la «ciega»). Tienes dos ases; iguala la apuesta.", target: () => H.bCall, hint: 'Pulsa «Igualar»', until: () => hb.G.until((v) => v.phase === 'flop' && v.turn === 'you') });
  hb.G.allow = () => false;
  D.idle();
  await sleep(1400);
  await invokeFlow(ctx(hb), {
    index: 2, id: 'empress', ori: 'reversed',
    open: 'El flop te sonríe. Invoca a La Emperatriz.',
    pick: 'Invertida: eliges a un rival y paga una ofrenda al bote.',
    go: 'Tras invocarla, elige a tu víctima.',
  });
  await D.say({ text: '¿A quién maldices? Toca a un rival.', target: seatsTargetable(H), hint: 'Toca un rival resaltado', until: () => hb.G.until(used('empress')) });
  hb.G.allow = () => false;
  D.idle();
  await sleep(2700);
  await D.say({ text: 'El bote engorda a costa de tu rival. Mismos Arcanos, otra mesa.', next: 'Siguiente', target: () => H.potEl });
  hb.destroy();

  /* ⑤ Recompensa: sobre de La Luna (demostración) y la Tirada */
  D.chapter(4);
  D.showStage(false);
  await D.say({ text: 'Has superado la prueba. Toma un sobre de La Luna (de demostración).', next: 'Abrir el sobre', noArrow: true });
  D.pause(true);
  await env.openPack();
  D.pause(false);
  await D.say({
    text: 'Cada carta es un Arcano. Tres de ellos forman tu Tirada: los que llevas a la mesa.',
    extra: env.arcanaThumbs(TUTORIAL_TIRADA.map((a) => a.id)), next: 'Siguiente', noArrow: true,
  });

  /* ⑥ Dónde está cada cosa (foco sobre el hub real; pulsar el elemento resaltado avanza, sin navegar) */
  D.chapter(5);
  const tile = (href) => () => $(`.home-center a.tile[href="${href}"]`) || $(`a.tile[href="${href}"]`) || $(`.hud-nav a[href="${href}"]`);
  const scroll = (get) => () => { const el = get(); el?.scrollIntoView?.({ block: 'center', behavior: 'instant' }); return el; };
  await D.say({ text: 'Jugar: mesas con amigos, o práctica contra bots sin gastar Óbolos.', target: scroll(() => $('.home-center .play-big') || $('.play-big')), click: true, hint: 'Toca «Jugar»' });
  await D.say({ text: 'Colección: tus Arcanos, tu Tirada y tus barajas.', target: scroll(tile('#/collection')), click: true, hint: 'Toca «Colección»' });
  await D.say({ text: 'Amigos: busca compañeros y siéntate a su mesa.', target: scroll(tile('#/friends')), click: true, hint: 'Toca «Amigos»' });
  await D.say({ text: 'Tienda: sobres de Arcanos y barajas. Tu primer sobre te espera en la Tienda.', target: scroll(tile('#/shop')), click: true, hint: 'Toca «Tienda»' });
  env.finish('/shop');
}
