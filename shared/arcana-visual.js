// Metadatos VISUALES de los 22 arcanos × modo × orientación (para tooltips, selector de modo, colección y tienda).
// Solo datos y funciones puras (sin DOM, sin Node): lo importan navegador, servidor y tests.
// Fiel a shared/engine/{blackjack,holdem}.js: objetivo, fase, requisitos y efectos salen de FX / H del motor.
//
//   arcanaVisual(id, 'bj'|'holdem', 'upright'|'reversed', nivel) -> { target, phase, req, tags, demo, n, text }
//   omenVisual(id, modo)                                          -> { tags }
//
// Tags de efecto: 'clave' | 'clave:n' | 'clave:n%' | 'clave:+n' | 'clave:-n' | 'clave:3' | 'clave:texto'.
//   'n' se sustituye por el parámetro del nivel (arcanaParam). Valor numérico sin signo ni % => «×n».
// Demo («antes → después»): lista de carriles [quién, antes, después, fx?, opts?]
//   quién: you | rival | dealer | board | deck
//   cartas: '9S' '10H' 'KD' 'AC' (palo S H D C); '?' = carta tapada.
//   sufijos: '*' la ves solo tú · '!' expuesta a toda la mesa · '~' cambiada (tapada)
//   fx: tags que se pintan como fichas al final del carril. opts: { tot:[antes,después] } fija la suma mostrada.
//   Los ejemplos son ilustrativos: las cartas nuevas del mazo son aleatorias en el juego real.
import { arcanaParam, arcanaCost, arcanaText, omenText, BY_ID, MAX_ETHER } from './arcana.js';

export { MAX_ETHER };

/* ───────────── catálogos ───────────── */
export const TARGET_INFO = {
  self: { label: 'Tú', hint: 'Te afecta a ti, sin elegir objetivo' },
  rival: { label: 'Rival', hint: 'Eliges a un rival de la mesa' },
  dealer: { label: 'Banca', hint: 'Afecta a la banca' },
  board: { label: 'Mesa', hint: 'Afecta a las cartas comunitarias' },
  table: { label: 'Toda la mesa', hint: 'Afecta a todos los jugadores' },
};

export const PHASE_INFO = {
  turn: { label: 'En tu turno', hint: 'Solo puedes invocar cuando te toca actuar' },
};

export const REQ_INFO = {
  twoCards: { label: 'Con 2 cartas', hint: 'Solo con tus dos primeras cartas' },
  flop: { label: 'Desde el flop', hint: 'Necesita al menos 3 cartas en el tablero' },
  preRiver: { label: 'Antes del river', hint: 'Aún debe quedar una carta por salir' },
  rival12: { label: 'Rival con 12+', hint: 'El rival debe sumar 12 o más' },
  rivalTwoCards: { label: 'Rival con 2 cartas', hint: 'El rival solo tiene sus dos primeras cartas' },
  underLimit: { label: 'Sin llegar a 21', hint: 'Tu suma aún no puede ser 21' },
};

// label: plantilla con {v}. Si no hay valor se quita.
export const TAG_INFO = {
  draw: { label: 'Robar {v}', ico: 'draw' },
  best: { label: 'La mejor de {v}', ico: 'best' },
  worst: { label: 'La peor de {v}', ico: 'worst' },
  lowest: { label: 'La más baja de {v}', ico: 'worst' },
  destroy: { label: 'Destruir {v}', ico: 'destroy' },
  burn: { label: 'Quemar {v}', ico: 'burn' },
  peek: { label: 'Ver {v}', ico: 'peek' },
  deck: { label: 'Mazo {v}', ico: 'deck' },
  expose: { label: 'Exponer {v}', ico: 'expose' },
  swap: { label: 'Cambiar {v}', ico: 'swap' },
  swapAll: { label: 'Cambiar mano', ico: 'swapAll' },
  trade: { label: 'Intercambiar {v}', ico: 'swap' },
  protect: { label: 'Salvar {v}', ico: 'protect' },
  safe: { label: 'Sin pasarte {v}', ico: 'protect' },
  chips: { label: 'Fichas {v}', ico: 'chips' },
  bet: { label: 'Apuesta {v}', ico: 'bet' },
  pay: { label: 'Pagas {v}', ico: 'pay' },
  ether: { label: 'Éter {v}', ico: 'ether' },
  lock: { label: 'Bloquear {v}', ico: 'lock' },
  force: { label: 'Obligar a pedir {v}', ico: 'force' },
  limit: { label: 'Máx. cartas {v}', ico: 'limit' },
  reach: { label: 'Debe sumar {v}+', ico: 'reach' },
  stand: { label: 'Plantarse', ico: 'stand' },
  fold: { label: 'Retirarse', ico: 'fold' },
  bonus: { label: 'Extra {v}', ico: 'bonus' },
  cut: { label: 'Recorte {v}', ico: 'cut' },
  penalty: { label: 'Si se pasa, {v} más', ico: 'cut' },
  refund: { label: 'Devuelve {v}', ico: 'refund' },
  double: { label: 'Doblar', ico: 'double' },
  rank: { label: 'Rango {v}', ico: 'rank' },
  suit: { label: 'Cambia palo', ico: 'suit' },
  copy: { label: 'Copia rango del tablero', ico: 'board' },
  sb: { label: 'Ciegas pequeñas {v}', ico: 'blind' },
  bb: { label: 'Ciegas grandes {v}', ico: 'blind' },
  pot: { label: 'Al bote', ico: 'pot' },
  tribute: { label: 'Tributo {v}', ico: 'pay' },
  pact: { label: 'Pacto {v}', ico: 'bonus' },
  board: { label: 'Carta comunitaria', ico: 'board' },
  compare: { label: 'Comparar {v}', ico: 'compare' },
  handname: { label: 'Su jugada pública', ico: 'compare' },
  showdown: { label: 'Showdown ya', ico: 'showdown' },
  silence: { label: 'Silencio', ico: 'silence' },
  total: { label: 'Suma {v}', ico: 'total' },
  hand21: { label: 'Cuenta como 21 {v}', ico: 'hand21' },
  tie: { label: 'Empate', ico: 'tie' },
  win: { label: 'Si ganas', ico: 'win' },
  rule: { label: '{v}', ico: 'rule' },
  rounds: { label: 'Rondas {v}', ico: 'rounds' },
  dstand: { label: 'Banca se planta con {v}+', ico: 'dealer' },
  dhit: { label: 'Banca pide hasta {v}', ico: 'dealer' },
  freeze: { label: 'Banca congelada', ico: 'dealer' },
  aces1: { label: 'Ases de la banca = 1', ico: 'dealer' },
};

/* ───────────── analizador de tags ───────────── */
export function parseTag(str, n = 0) {
  const s = String(str);
  const i = s.indexOf(':');
  const k = i < 0 ? s : s.slice(0, i);
  let raw = i < 0 ? '' : s.slice(i + 1);
  let v = null, sign = '', unit = '', text = null;
  if (raw !== '') {
    const m = /^([+-]?)(n|\d+(?:\.\d+)?)(%?)$/.exec(raw);
    if (m) {
      sign = m[1] === '-' ? '−' : m[1];
      v = m[2] === 'n' ? n : Number(m[2]);
      unit = m[3];
    } else text = raw;
  }
  const info = TAG_INFO[k] || { label: k, ico: 'rule' };
  const shown = text != null ? text : v == null ? '' : sign || unit ? `${sign}${v}${unit}` : `×${v}`;
  const label = info.label.replace('{v}', shown).replace(/\s+/g, ' ').trim();
  return { k, v, sign, unit, text, ico: info.ico, label, shown };
}

/* ───────────── datos ───────────── */
const RK = [, , '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const e = (t, tags, demo, req = []) => ({ t, tags, demo, req });

export const ARCANA_VISUAL = {
  fool: {
    bj: {
      u: e('self', ['swapAll', 'refund:n%'], [['you', 'KS 5H', '8D AC', ['refund:n%']]]),
      r: e('dealer', ['swapAll', 'worst:n'], [['dealer', 'KD ?', '6C ?~']]),
    },
    holdem: {
      u: e('self', ['swapAll', 'ether:+n'], [['you', 'KS 4D', '6C 2H', ['ether:+n']]]),
      r: e('rival', ['swapAll', 'worst:n'], [['rival', 'AS AH', '7C 2D']]),
    },
  },
  magician: {
    bj: {
      u: e('self', ['best:n'], [['you', '9S 5H', '9S 5H 6D']]),
      r: e('dealer', ['worst:n', 'draw:1'], [['dealer', 'KD ?', 'KD ? QC']]),
    },
    holdem: {
      u: e('self', ['swap:1', 'best:n'], [['you', 'AS 2D', 'AS KD']]),
      r: e('rival', ['swap:1', 'ether:+n'], [['you', '3D 9C', 'KS 9C', ['ether:+n']], ['rival', 'KS 5H', '3D 5H', ['ether:-n']]]),
    },
  },
  high_priestess: {
    bj: {
      u: e('self', ['peek', 'deck:n'], [['dealer', 'KD ?', 'KD 6S*'], ['deck', '? ?', '4H* 9C*']]),
      r: e('rival', ['ether:-n', 'silence'], [['rival', '', '', ['ether:-n', 'silence']]]),
    },
    holdem: {
      u: e('rival', ['peek:n'], [['rival', '? ?', 'KH* ?']]),
      r: e('rival', ['expose:n'], [['rival', '? ?', 'KH! ?']]),
    },
  },
  empress: {
    bj: {
      u: e('self', ['bonus:n%', 'win'], [['you', 'KS 9H', 'KS 9H', ['win', 'bonus:n%']]]),
      r: e('rival', ['cut:n%'], [['rival', 'KS 9H', 'KS 9H', ['win', 'cut:n%']]]),
    },
    holdem: {
      u: e('self', ['refund:n%', 'protect'], [['you', 'KS 4D', 'KS 4D', ['fold', 'refund:n%']]]),
      r: e('rival', ['pot', 'sb:n'], [['rival', '', '', ['sb:n', 'pot']]]),
    },
  },
  emperor: {
    bj: {
      u: e('self', ['tie', 'bonus:n%'], [['you', 'KS 9H', 'KS 9H', ['tie', 'bonus:n%']], ['dealer', 'KD 9C', 'KD 9C']]),
      r: e('dealer', ['dstand:n'], [['dealer', 'KD 6S', 'KD 6S', ['dstand:n']]]),
    },
    holdem: {
      u: e('self', ['lock:subir', 'rounds:n'], [['rival', '', '', ['lock:subir', 'rounds:n']]]),
      r: e('rival', ['sb:n', 'tribute'], [['rival', '', '', ['sb:-n']], ['you', '', '', ['sb:+n']]]),
    },
  },
  hierophant: {
    bj: {
      u: e('self', ['protect:n'], [['you', '9S 8H KD', '9S 8H']]),
      r: e('rival', ['lock:doblar', 'penalty:n%'], [['rival', 'KS 6H', 'KS 6H', ['lock:doblar', 'penalty:n%']]]),
    },
    holdem: {
      u: e('self', ['rank:+n'], (n) => [['you', 'AS 4D', `AS ${RK[4 + n]}D`]]),
      r: e('rival', ['rank:-n'], (n) => [['rival', 'AH 6C', `${RK[14 - n]}H 6C`]]),
    },
  },
  lovers: {
    bj: {
      u: e('rival', ['pact:n%'], [['rival', 'KS 9H', 'KS 9H', ['win']], ['you', '', '', ['chips:+n%']]]),
      r: e('rival', ['trade:n'], (n) => (n >= 2
        ? [['you', '9S 7H 4D', '9S 3C 8H'], ['rival', 'KD 5C 3H', 'KD 7H 4D']]
        : [['you', '9S 7H', '9S 5C'], ['rival', 'KD 5C', 'KD 7H']])),
    },
    holdem: {
      u: e('self', ['suit', 'rank:+n'], (n) => [['you', 'AS 5D', `AS ${RK[5 + n]}S`]]),
      r: e('rival', ['suit', 'rank:-n'], (n) => [['rival', 'KH 7H', `KH ${RK[7 - n]}S`]]),
    },
  },
  chariot: {
    bj: {
      u: e('self', ['draw:n', 'safe'], (n) => [['you', '5S 4H', n >= 3 ? '5S 4H 3D 6C 2H' : '5S 4H 3D 6C']]),
      r: e('rival', ['force:n'], [['rival', 'KS 5H', 'KS 5H 9D']], ['rival12']),
    },
    holdem: {
      u: e('board', ['board', 'best:n'], [['you', 'AS KD', 'AS KD'], ['board', 'AH 7D 2C ?', 'AH 7D 2C AD']], ['preRiver']),
      r: e('rival', ['board', 'worst:n'], [['rival', 'QS JS', 'QS JS'], ['board', 'AH 7D 2C ?', 'AH 7D 2C 2D']], ['preRiver']),
    },
  },
  strength: {
    bj: {
      u: e('self', ['bet:+n%'], [['you', '8S 5H', '8S 5H', ['bet:+n%']]]),
      r: e('dealer', ['swap:1', 'worst:n'], [['dealer', 'KD ?', 'KD ?~']]),
    },
    holdem: {
      u: e('self', ['fold', 'refund:n%'], [['you', 'KS 4D', 'KS 4D', ['fold', 'refund:n%']]]),
      r: e('rival', ['lock:pasar', 'rounds:n'], [['rival', '', '', ['lock:pasar', 'rounds:n']]]),
    },
  },
  hermit: {
    bj: {
      u: e('self', ['safe:n'], [['you', '9S 8H', '9S 8H 3C', ['safe:n']]]),
      r: e('rival', ['limit:n'], [['rival', 'KS 4H', 'KS 4H', ['limit:n']]]),
    },
    holdem: {
      u: e('board', ['peek:n', 'board'], (n) => [['board', 'AH 7D 2C', 'AH 7D 2C 9S*' + (n >= 2 ? ' 3C*' : '')]], ['preRiver']),
      r: e('rival', ['ether:-n'], [['rival', '', '', ['ether:-n']]]),
    },
  },
  wheel: {
    bj: {
      u: e('self', ['swap:n'], (n) => [['you', n >= 2 ? '2S 3H 9D' : '2S 9H 5D', n >= 2 ? '7C 4D 9D' : '7C 9H 5D']]),
      r: e('rival', ['swap:1', 'worst:n'], [['rival', '6S 9H 3D', '6S 9H KD']]),
    },
    holdem: {
      u: e('board', ['board', 'best:n'], [['you', 'KS 4D', 'KS 4D'], ['board', 'AH 7D 2C 9S', 'AH 7D 2C KD']], ['flop']),
      r: e('rival', ['board', 'worst:n'], [['rival', 'KH QD', 'KH QD'], ['board', 'AH 7D 2C KD', 'AH 7D 2C 3S']], ['flop']),
    },
  },
  justice: {
    bj: {
      u: e('self', ['tie', 'total:n'], [['you', 'KS 8H', 'KS 8H', ['tie']], ['dealer', 'KD 9C', 'KD 9C']]),
      r: e('rival', ['tribute:n%'], [['rival', 'KS 9H', 'KS 9H', ['win']], ['you', '', '', ['chips:+n%']]]),
    },
    holdem: {
      u: e('rival', ['compare:n'], [['you', 'AS AD', 'AS AD', ['compare:n']], ['rival', '? ?', '? ?']]),
      r: e('rival', ['compare', 'sb:n'], [['you', 'AS AD', 'AS AD', ['win']], ['rival', '? ?', '? ?', ['sb:n', 'pot']]]),
    },
  },
  hanged_man: {
    bj: {
      u: e('self', ['stand', 'hand21:n'], [['you', '10S 10H', '10S 10H', ['stand', 'hand21:n']]]),
      r: e('rival', ['stand', 'total:-n'], [['rival', 'KS 8H', 'KS 8H', ['stand', 'total:-n']]]),
    },
    holdem: {
      u: e('self', ['fold', 'ether:+n'], [['you', 'KS 4D', 'KS 4D', ['fold', 'ether:+n']]]),
      r: (n) => e('rival', ['handname', ...(n ? [`expose:${n}`] : [])], [['rival', '? ?', n >= 2 ? 'KH! 9C!' : n === 1 ? 'KH! ?' : '? ?', ['handname']]]),
    },
  },
  death: {
    bj: {
      u: e('self', ['ether:+n', 'win'], [['you', 'KS 9H', 'KS 9H', ['win', 'ether:+n']]]),
      r: e('dealer', ['swap:1', 'worst:n'], [['dealer', 'KD ?', '2C ?']]),
    },
    holdem: {
      u: e('board', ['burn:n', 'board'], [['board', 'KH 9D 3C', 'KH 9D 7S']], ['flop']),
      r: e('rival', ['burn:n', 'board'], [['rival', 'QH 9H', 'QH 9H'], ['board', 'KH 9D 3C', 'KH 9D 7S']], ['flop']),
    },
  },
  temperance: {
    bj: {
      u: e('self', ['total:+n'], [['you', '9S 7H', '9S 7H', ['total:+n']]], ['underLimit']),
      r: e('dealer', ['total:-n'], [['dealer', 'KD 9C', 'KD 9C', ['total:-n']]]),
    },
    holdem: {
      u: e('rival', ['chips:+n%'], [['you', '', '', ['chips:+n%']], ['rival', '', '', ['chips:-n%']]]),
      r: e('rival', ['pot', 'chips:-n%'], [['rival', '', '', ['chips:-n%', 'pot']]]),
    },
  },
  devil: {
    bj: {
      u: e('self', ['pay:25%', 'bonus:n%'], [['you', 'KS 9H', 'KS 9H', ['pay:25%', 'win', 'bonus:n%']]]),
      r: e('rival', ['lock:plantarse', 'reach:n'], [['rival', 'KS 3H', 'KS 3H', ['lock:plantarse', 'reach:n']]]),
    },
    holdem: {
      u: e('self', ['bb:n', 'swap:1'], [['you', 'AS 3D', 'AS KD', ['bb:n']]]),
      r: e('rival', ['lock:retirarse', 'rounds:n'], [['rival', '', '', ['lock:retirarse', 'rounds:n']]]),
    },
  },
  tower: {
    bj: {
      u: e('self', ['destroy:n', 'draw:n'], (n) => [['you', '9S 8H 6D', n >= 2 ? '9S 2C 4H' : '9S 8H 3C']]),
      r: e('rival', ['destroy:n'], (n) => [['rival', 'KS 7H 4D', n >= 2 ? '4D' : '7H 4D']]),
    },
    holdem: {
      u: e('self', ['destroy:n', 'draw:n'], (n) => [['you', 'KS 2D', n >= 2 ? '9C QH' : 'KS 9C']]),
      r: e('rival', ['destroy:n', 'draw:n'], (n) => [['rival', 'AS KD', n >= 2 ? '4C 8H' : '4C KD']]),
    },
  },
  star: {
    bj: {
      u: e('self', ['fold', 'refund:n%'], [['you', 'KS 5H', 'KS 5H', ['fold', 'refund:n%']]]),
      r: e('rival', ['ether:+n'], [['rival', '', '', ['ether:-n']], ['you', '', '', ['ether:+n']]]),
    },
    holdem: {
      u: e('self', ['ether:+n', 'win'], [['you', 'KS KD', 'KS KD', ['win', 'ether:+n']]]),
      r: e('rival', ['ether:+n'], [['rival', '', '', ['ether:-n']], ['you', '', '', ['ether:+n']]]),
    },
  },
  moon: {
    bj: {
      u: e('self', ['lowest:n'], [['you', '9S 6H', '9S 6H 2C']]),
      r: e('dealer', ['aces1', 'worst:n'], [['dealer', 'AS 5D', 'AS 5D', ['aces1'], { tot: [16, 6] }]]),
    },
    holdem: {
      u: e('self', ['copy'], (n) => [['board', 'KH 9D 3C', 'KH 9D 3C'], ['you', 'AS 2D', `AS ${['K', '9', '3'][n - 1]}S`]], ['flop']),
      r: e('rival', ['lock:subir', 'rounds:n'], [['rival', '', '', ['lock:subir', 'rounds:n']]]),
    },
  },
  sun: {
    bj: {
      u: e('self', ['expose', 'bonus:n%'], [['dealer', 'KD ?', 'KD 6S!'], ['you', '', '', ['win', 'bonus:n%']]]),
      r: e('dealer', ['dhit:n'], [['dealer', 'KD 7S', 'KD 7S 2H', ['dhit:n']]]),
    },
    holdem: {
      u: e('self', ['fold', 'sb:+n'], [['rival', '', '', ['fold', 'sb:-n']], ['you', '', '', ['sb:+n']]]),
      r: e('rival', ['sb:n', 'board'], [['board', 'KH 9D 3C', 'KH 9D 3C'], ['rival', '', '', ['sb:n', 'pot']]], ['flop']),
    },
  },
  judgement: {
    bj: {
      u: e('self', ['double', 'best:n', 'stand'], [['you', '5S 6H', '5S 6H 10D', ['double', 'stand']]], ['twoCards']),
      r: e('rival', ['double', 'worst:n'], [['rival', '10S 5H', '10S 5H 9D', ['double']]], ['rivalTwoCards']),
    },
    holdem: {
      u: e('self', ['swapAll', 'best:n'], [['you', 'KS 4D', 'AS AD']]),
      r: e('rival', ['swap:1', 'worst:n'], [['rival', 'AS KD', '2C KD']]),
    },
  },
  world: {
    bj: {
      u: e('self', ['hand21', 'stand', 'bonus:n%'], [['you', '9S 5H', '9S 5H', ['hand21', 'stand', 'bonus:n%'], { tot: [14, 21] }]]),
      r: e('dealer', ['freeze', 'total:-n'], [['dealer', 'KD 8C', 'KD 8C', ['freeze', 'total:-n']]]),
    },
    holdem: {
      u: (n, L) => e('self', [`peek:${n}`, ...(L >= 3 ? ['board'] : [])], [['rival', '? ?', n >= 2 ? 'KH* 9C*' : 'KH* ?'], ...(L >= 3 ? [['board', 'AH 7D 2C', 'AH 7D 2C 9S* 3C*']] : [])]),
      r: e('table', ['showdown', 'ether:+n'], [['board', 'AH 7D 2C', 'AH 7D 2C 9S 3C', ['showdown', 'win', 'ether:+n']]]),
    },
  },
};

// Presagio: reglas globales de la mano (OMEN_BJ / OMEN_H en los motores).
export const OMEN_VISUAL = {
  fool: { bj: ['rule:Figuras = 9'], holdem: ['rule:Ciegas invertidas'] },
  magician: { bj: ['rule:21 con 3+ cartas: +50%'], holdem: ['rule:Flop: su carta más baja cambia'] },
  high_priestess: { bj: ['peek:próxima carta (todos)'], holdem: ['peek:carta de tu izquierda'] },
  empress: { bj: ['rule:Blackjack paga 2 a 1'], holdem: ['sb:+1 de ante (todos)'] },
  emperor: { bj: ['dstand:16'], holdem: ['lock:subir más de 4 ciegas grandes'] },
  hierophant: { bj: ['rule:Doblar con cualquier nº de cartas'], holdem: ['ether:+1 con pareja'] },
  lovers: { bj: ['rule:Pareja inicial: +50%'], holdem: ['ether:+1 con mismo palo'] },
  chariot: { bj: ['dhit:18'], holdem: ['rule:Ciegas ×2'] },
  strength: { bj: ['bonus:+25%'], holdem: ['refund:25% al retirarte'] },
  hermit: { bj: ['refund:25% si pierdes'], holdem: ['peek:1.ª carta del flop'] },
  wheel: { bj: ['rule:Te pasas con más de 22'], holdem: ['rule:River doble, bote partido'] },
  justice: { bj: ['tie:ganan los jugadores'], holdem: ['bb:el más rico paga ciega p.'] },
  hanged_man: { bj: ['rule:Banca pide con 17 blando'], holdem: ['sb:+1 del botón (ante)'] },
  death: { bj: ['rule:Pasarte por 1–2: media apuesta'], holdem: ['burn:carta del flop en el turn'] },
  temperance: { bj: ['rule:5 cartas sin pasarte ganan'], holdem: ['ether:arcanos −1'] },
  devil: { bj: ['rule:Doblar y ganar: +50%'], holdem: ['bb:+1 de ante (todos)'] },
  tower: { bj: ['destroy:carta visible de la banca'], holdem: ['destroy:carta alta del flop'] },
  star: { bj: ['ether:+1 (todos)'], holdem: ['ether:+1 (todos)'] },
  moon: { bj: ['rule:Sin 2 ni 3 en el mazo'], holdem: ['rule:3.ª carta del flop oculta'] },
  sun: { bj: ['expose:banca con ambas visibles'], holdem: ['expose:todos su carta alta'] },
  judgement: { bj: ['protect:1.ª vez que te pasas'], holdem: ['ether:+2 al ganador'] },
  world: { bj: ['ether:+2 (todos)'], holdem: ['ether:+2 (todos)'] },
};

/* ───────────── API ───────────── */
const modeKey = (m) => (m === 'holdem' ? 'holdem' : 'bj');
const orientKey = (o) => (o === 'reversed' || o === 'r' ? 'reversed' : 'upright');
const clampL = (l) => Math.max(1, Math.min(3, Number(l) || 1));

function lane(raw, n) {
  const [who, before = '', after = '', fx = [], opts = {}] = raw;
  return { who, before: before.split(/\s+/).filter(Boolean), after: after.split(/\s+/).filter(Boolean), fx: fx.map((t) => parseTag(t, n)), opts };
}

/** Visual de un arcano: objetivo, requisitos, tags y demo «antes → después». */
export function arcanaVisual(id, mode, orientation, level = 1) {
  const m = modeKey(mode), o = orientKey(orientation), L = clampL(level);
  const raw = ARCANA_VISUAL[id]?.[m]?.[o === 'upright' ? 'u' : 'r'];
  if (!raw) return null;
  const n = arcanaParam(id, m, o, L);
  const def = typeof raw === 'function' ? raw(n, L) : raw;
  const demoRaw = typeof def.demo === 'function' ? def.demo(n, L) : def.demo;
  return {
    id, mode: m, orientation: o, level: L, n,
    target: def.t,
    phase: 'turn',
    req: def.req,
    tags: def.tags.map((t) => parseTag(t, n)),
    demo: demoRaw.map((r) => lane(r, n)),
    text: arcanaText(id, m, o, L),
  };
}

export function omenVisual(id, mode) {
  const m = modeKey(mode);
  const tags = (OMEN_VISUAL[id]?.[m] || []).map((t) => parseTag(t, 0));
  return { id, mode: m, tags, text: omenText(id, m) };
}

export function costLevels(id) {
  return [1, 2, 3].map((l) => arcanaCost(id, l));
}

export function rarityOf(id) {
  return BY_ID[id]?.rarity || 'comun';
}
