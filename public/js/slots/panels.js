// Paneles de «El Oráculo»: tabla de pagos, probabilidades (cifras exactas), historial/estadísticas/bestiario, misiones y juego sano.
// Todo en español claro y sin trucos: el RTP, la frecuencia de premio y las probabilidades del bonus y del bote son las reales.
import { h, fmt, openModal, toast, toastError, clamp } from '../ui.js';
import { slotSymbolSVG } from '../../shared/art/slots/symbols.js';
import { svgImageUrl } from '../../shared/art/cache.js';
import { lineGlyph } from './machine.js';
import * as S from '../../shared/slots.js';

const symImg = (id, size = 64) => h('img', { src: svgImageUrl(slotSymbolSVG.raw(id), { allowText: true }), alt: '', width: size, height: size, draggable: 'false' });
const pct = (x, d = 2) => (x * 100).toFixed(d).replace('.', ',') + ' %';
const oneIn = (x) => '1 de ' + fmt(Math.round(x * 10) / 10 >= 100 ? Math.round(x) : Math.round(x * 10) / 10);
const nf = (n, d = 1) => Number(n).toLocaleString('es-ES', { maximumFractionDigits: d });
const FINE = 'Juego de ficción con moneda ficticia (Óbolos): no se puede comprar, vender ni cambiar por dinero real.';

const DESC = {
  coins: 'Símbolo común.', swords: 'Símbolo común.', cups: 'Símbolo común.', candle: 'Símbolo medio.', skull: 'Símbolo medio.', moon: 'Símbolo medio.',
  star: 'Símbolo alto.', sun: 'El símbolo que más paga.',
  fool: 'COMODÍN. Sustituye a cualquier símbolo menos a la Rueda. Aparece solo en los rodillos 2, 3 y 4 y nunca abre una línea.',
  wheel: 'DISPERSOR. 3, 4 o 5 Ruedas en cualquier lugar abren la Tirada del Destino con 3, 4 o 5 cartas. No hace falta que estén en línea.',
};

function payTab(ctx) {
  const per = ctx.state().bet?.per ?? 1;
  const rows = S.SYMBOLS.filter((s) => S.PAY[s.code]).slice().reverse();
  const grid = h('div.sl-pay');
  for (const s of rows) {
    const t = S.PAY[s.code];
    grid.append(h('div.sym', symImg(s.id), h('div', h('h4', s.name), h('div.pt', Object.entries(t).map(([n, m]) => h('span', `${n}×  `, h('b', fmt(m * per)))),), h('p', 'Paga de izquierda a derecha desde el primer rodillo.'))));
  }
  for (const code of ['F', 'R']) { const s = S.SYMBOLS.find((x) => x.code === code); grid.append(h('div.sym', symImg(s.id), h('div', h('h4', s.name), h('p', DESC[s.id])))); }
  const lines = h('div.sl-lines', S.LINES.map((_, i) => h('div.ln', h('div', { html: lineGlyph(i) }), 'Línea ' + (i + 1))));
  return h('div', h('p.sl-note', `Premios en Óbolos con tu apuesta actual de ${per} por línea (se multiplican por tu apuesta por línea). Gana la combinación más larga de cada línea; se suman todas las líneas activas.`), grid,
    h('h3', { style: 'margin-top:14px;font-size:.9rem;letter-spacing:.14em' }, 'Las 10 líneas'), lines, h('p.sl-fine', FINE));
}

function oddsTab() {
  const pl = S.lineProbabilities();
  const rows = pl.rows.slice().sort((a, b) => b.mult - a.mult);
  const sym = (c) => S.SYMBOLS.find((s) => s.code === c)?.name || c;
  const kpis = [['RTP teórico', pct(pl.rtp)], ['Tiradas con premio', pct(S.ODDS.hitAny, 1)], ['Premio ≥ tu apuesta', pct(S.ODDS.hitGeBet, 1)], ['Tirada del Destino', 'cada ' + nf(pl.bonusEvery) + ' tiradas'], ['Bote de los Amigos', '1 de 500 000 Óbolos']];
  return h('div',
    h('div.sl-kpis', kpis.map(([k, v]) => h('div.sl-kpi', h('span.k', k), h('span.v', v)))),
    h('p.sl-note', `De cada 100 Óbolos que se apuestan, a largo plazo vuelven unos ${nf(pl.rtp * 100, 2)}: ${nf(pl.lineRtp * 100, 1)} por las líneas, ${nf(pl.bonusRtp * 100, 1)} por la Tirada del Destino y ${nf(pl.jackpotRtp * 100, 1)} por el Bote. A corto plazo cualquier resultado es posible: cada tirada es independiente y no hay rachas, ni tiradas «calientes» o «frías».`),
    h('table.sl-table', h('thead', h('tr', ['Combinación', 'Premio', 'Probabilidad', 'Frecuencia'].map((t) => h('th', t)))),
      h('tbody', rows.map((r) => h('tr', h('td', `${r.count} × ${sym(r.sym)}`), h('td', r.mult + '× línea'), h('td', pct(r.prob, 3)), h('td', oneIn(r.oneIn)))),
        h('tr', h('td', '3 Ruedas (3 cartas)'), h('td', 'Tirada del Destino'), h('td', pct(pl.wheelProb[3], 3)), h('td', oneIn(1 / pl.wheelProb[3]))),
        h('tr', h('td', '4 Ruedas (4 cartas)'), h('td', 'Tirada del Destino'), h('td', pct(pl.wheelProb[4], 3)), h('td', oneIn(1 / pl.wheelProb[4]))),
        h('tr', h('td', '5 Ruedas (5 cartas)'), h('td', 'Tirada del Destino'), h('td', pct(pl.wheelProb[5], 4)), h('td', oneIn(1 / pl.wheelProb[5]))))),
    h('p.sl-note', 'La Tirada del Destino reparte 9 cartas con múltiplos de tu apuesta total: ×2, ×2, ×4, ×4, ×6, ×8, ×12, ×22 y ×50. Eliges de verdad y se te suma lo que elijas (3, 4 o 5 cartas). Valor medio de cada carta: ×' + nf(pl.meanCard, 2) + '.'),
    h('p.sl-note', `El Bote de los Amigos devuelve de media ${nf(pl.jackpotRtp * 100, 1)} de cada 100 Óbolos apostados y se lo lleva quien lo sortea: la probabilidad en cada tirada es tu apuesta total dividida entre 500 000. Un solo bote para todos; tras llevarse, vuelve a 1 000.`),
    h('p.sl-fine', 'Los resultados los decide siempre el servidor con un generador aleatorio criptográfico; la animación solo los muestra. ' + FINE));
}

async function historyTab(ctx) {
  const box = h('div', h('p.sl-note', 'Cargando…'));
  const [hist, stats, bes] = await Promise.all([ctx.A.slotHistory(50).catch(() => ({ spins: [] })), ctx.A.slotStats().catch(() => ({ stats: ctx.state().stats })), ctx.A.bestiary().catch(() => ({ seen: [], total: 0 }))]);
  const st = stats.stats || {};
  const session = ctx.state();
  box.replaceChildren(
    h('div.sl-kpis', [['Tiradas', fmt(st.spins || 0)], ['Apostado', fmt(st.wagered || 0)], ['Devuelto', fmt(st.returned || 0)], ['Retorno propio', st.rtp != null ? pct(st.rtp, 1) : '—'], ['Mejor premio', fmt(st.bestWin || 0)], ['Tiradas del Destino', fmt(st.bonuses || 0)]].map(([k, v]) => h('div.sl-kpi', h('span.k', k), h('span.v', v)))),
    h('p.sl-note', `Esta sesión: ${session.spins} ${session.spins === 1 ? 'tirada' : 'tiradas'}, ${fmt(session.wagered)} apostados y ${fmt(session.returned)} devueltos. Tu retorno propio puede alejarse mucho del teórico (96 %) con pocas tiradas: es normal.`),
    h('h3', { style: 'font-size:.9rem;letter-spacing:.14em;margin:10px 0 6px' }, 'Últimas tiradas'),
    h('div.sl-hist', (hist.spins || []).map((s) => h('div.h', h('span', new Date(s.at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })), h('span', `${s.bet.lines} líneas × ${s.bet.perLine}${s.wheels >= 3 ? ' · Tirada del Destino' : ''}${s.jackpot ? ' · ¡Bote!' : ''}`), h('span', fmt(s.bet.total)), h('span.w' + (s.totalWin > 0 ? '' : '.z'), s.totalWin > 0 ? '+' + fmt(s.totalWin) : '0')))),
    ...((hist.spins || []).length ? [] : [h('p.sl-note', 'Aún no has girado.')]),
    h('h3', { style: 'font-size:.9rem;letter-spacing:.14em;margin:14px 0 6px' }, `Bestiario · ${(bes.seen || []).length}/${bes.total || 0}`),
    h('p.sl-note', 'Cada combinación que consigues por primera vez se anota aquí. No da premios: es solo para coleccionar.'),
    bestiary(bes.seen || []));
  return box;
}
function bestiary(seen) {
  const set = new Set(seen);
  const out = h('div.sl-bestiary');
  for (const s of S.SYMBOLS) {
    const t = S.PAY[s.code]; if (!t) continue;
    for (const n of Object.keys(t)) {
      const key = `${s.id}${n}`, on = set.has(key);
      out.append(h('div.be' + (on ? '' : '.lock'), symImg(s.id, 92), on ? `${n} × ${s.name}` : '???'));
    }
  }
  for (const n of [3, 4, 5]) out.append(h('div.be' + (set.has('bonus' + n) ? '' : '.lock'), symImg('wheel', 92), set.has('bonus' + n) ? `${n} Ruedas` : '???'));
  out.append(h('div.be' + (set.has('jackpot') ? '' : '.lock'), symImg('world', 92), set.has('jackpot') ? 'El Bote' : '???'));
  return out;
}

async function questTab(ctx) {
  const box = h('div');
  const paint = () => {
    const ms = ctx.state().missions || [];
    box.replaceChildren(h('p.sl-note', 'Misiones diarias: son pequeñas y no dependen de ganar ni de apostar mucho. Se reinician cada día.'),
      ...ms.map((m) => h('div.sl-quest', h('div', h('b', m.title), h('div.sl-note', { style: 'margin:0' }, `${m.desc} · ${m.progress}/${m.goal} · +${m.reward.obolos} Óbolos y ${m.reward.xp} XP`)),
        m.claimed ? h('span.sl-btn', { style: 'opacity:.6' }, 'Cobrada') : h('button.sl-btn' + (m.done ? '.on' : ''), { type: 'button', disabled: !m.done, onClick: async (e) => { e.currentTarget.disabled = true; try { const r = await ctx.claim(m.id); ctx.state().missions = ctx.state().missions.map((x) => (x.id === m.id ? (r.mission || { ...x, claimed: true }) : x)); toast(`+${m.reward.obolos} Óbolos`, 'ok'); } catch (er) { toastError(er); } paint(); } }, m.done ? 'Cobrar' : 'En curso'),
        h('div.bar', h('i', { style: { width: Math.round((m.progress / m.goal) * 100) + '%' } })))));
  };
  await ctx.refresh(); paint();
  return box;
}

function limitsTab(ctx) {
  const lim = ctx.state().limits || {};
  const ses = ctx.state();
  const mins = Math.round((Date.now() - ses.startedAt) / 60000);
  const daily = h('select', ['', '100', '300', '500', '1000', '2000', '5000'].map((v) => h('option', { value: v, selected: String(lim.dailyWager ?? '') === v }, v ? `${fmt(+v)} Óbolos al día` : 'Sin límite diario')));
  const brk = h('select', ['45', '60', '90'].map((v) => h('option', { value: v, selected: String(lim.breakMinutes ?? 45) === v }, `Cada ${v} minutos`)));
  const ant = h('input', { type: 'checkbox', checked: ctx.state().anticipation });
  const msg = h('p.sl-note', lim.pending ? `Cambio pendiente: ${lim.pending.dailyWager === null ? 'sin límite' : fmt(lim.pending.dailyWager) + ' al día'} a partir de ${new Date(lim.pending.effectiveAt).toLocaleString('es-ES')}.` : '');
  const save = h('button.btn.gold', { type: 'button', onClick: async (e) => {
    e.currentTarget.disabled = true;
    try {
      const r = await ctx.A.setPlayLimits({ dailyWager: daily.value ? Number(daily.value) : null, breakMinutes: Number(brk.value) });
      ctx.state().limits = r.limits; ctx.state().restDue = r.limits.breakMinutes * 60000;
      ctx.onAnticipation(ant.checked);
      toast(r.limits.pending ? 'Guardado. Subir el límite tarda 24 horas en aplicarse.' : 'Guardado.', 'ok');
      ctx.closePanel?.();
    } catch (er) { toastError(er); e.currentTarget.disabled = false; }
  } }, 'Guardar');
  return h('div',
    h('div.sl-ring', h('b', `${mins} min`), h('span', `en la máquina · ${ses.spins} ${ses.spins === 1 ? "tirada" : "tiradas"} · ${fmt(ses.wagered)} apostados · ${fmt(lim.wageredToday || 0)} hoy`)),
    h('p.sl-note', 'Los Óbolos son ficticios, pero tu tiempo es real. Aquí puedes poner tus propios límites. Bajar un límite es inmediato; subirlo o quitarlo tarda 24 horas, para que lo decidas con calma.'),
    h('div.sl-field', h('label', 'Límite diario de apuestas'), daily), h('div.sl-field', h('label', 'Recordatorio de descanso'), brk),
    h('label.sl-sw', ant, h('span', 'Suspense: los últimos rodillos giran más despacio si ya se ven 2 Ruedas (no cambia el resultado).')),
    msg, h('div', { style: 'margin-top:10px' }, save),
    h('p.sl-fine', 'Si el juego deja de ser divertido, para. En España puedes pedir ayuda gratuita y confidencial al 900 200 225 (FEJAR). ' + FINE));
}

/** Abre un panel. kind: pay | odds | history | quests | limits. Devuelve el modal. */
export async function openPanel(kind, ctx) {
  const titles = { pay: 'Tabla de pagos', odds: 'Probabilidades', history: 'Historial y bestiario', quests: 'Misiones del Oráculo', limits: 'Juego sano', shield: 'Juego sano' };
  let modal;
  const body = h('div', h('p.sl-note', 'Cargando…'));
  modal = openModal({ title: titles[kind] || 'Oráculo', content: body, className: 'sl-modal', wide: true, onClose: ctx.onClose });
  ctx.closePanel = () => modal.close();
  try {
    const el = kind === 'pay' ? payTab(ctx) : kind === 'odds' ? oddsTab() : kind === 'history' ? await historyTab(ctx) : kind === 'quests' ? await questTab(ctx) : limitsTab(ctx);
    body.replaceChildren(el);
  } catch (e) { body.replaceChildren(h('p.sl-note', e?.message || 'No se pudo cargar.')); }
  void clamp;
  return modal;
}
