// Marcado ligero de los textos de arcanos (estilo Balatro). Sin DOM: lo usan navegador, servidor y tests.
//   [25%] [2] [21]      -> número o valor clave (dorado)
//   {rival} {banca} {tú} {mesa}   -> chip de objetivo
//   *roba* *destruye* *ves* *cambia* *protege* *éter* ... -> palabra clave con color según su familia
// parseMarkup() devuelve fichas {t:'text'|'num'|'kw'|'tg', v, k?}; plainText() quita el marcado.

export const TARGETS = { rival: 'rival', banca: 'banca', tú: 'tú', tu: 'tú', mesa: 'mesa' };

// familia de color de una palabra clave (por su raíz)
const KW_FAMILY = [
  [/^(rob|tom)/i, 'draw'],
  [/^(destru|quem)/i, 'kill'],
  [/^(ve[sr]?$|reve|expon|mir)/i, 'see'],
  [/^(cambi|intercambi|sustitu|copi)/i, 'swap'],
  [/^(prote|salv|recup)/i, 'guard'],
  [/^[ée]ter/i, 'ether'],
];
export const kwFamily = (w) => (KW_FAMILY.find(([re]) => re.test(w)) || [, 'x'])[1];

const RE = /\*([^*]+)\*|\[([^\]]+)\]|\{(rival|banca|tú|tu|mesa)\}/g;

export function parseMarkup(str) {
  const s = String(str ?? '');
  const out = [];
  let last = 0, m;
  RE.lastIndex = 0;
  while ((m = RE.exec(s))) {
    if (m.index > last) out.push({ t: 'text', v: s.slice(last, m.index) });
    if (m[1] != null) out.push({ t: 'kw', v: m[1], k: kwFamily(m[1]) });
    else if (m[2] != null) out.push({ t: 'num', v: m[2] });
    else out.push({ t: 'tg', v: TARGETS[m[3]], k: TARGETS[m[3]] });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ t: 'text', v: s.slice(last) });
  return out;
}

/** Texto plano (para registros del motor, lectores de pantalla y heurísticas). */
export function plainText(str) {
  let out = '';
  for (const x of parseMarkup(str)) {
    let v = x.v;
    if (x.t === 'tg' && (out === '' || /[.:;¡¿]\s*$/.test(out))) v = v[0].toUpperCase() + v.slice(1);
    out += v;
  }
  return out;
}
