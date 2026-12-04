// Los 22 Arcanos Mayores de Toorband Casino.
// Cada arcano tiene UN SOLO efecto, la misma idea en Blackjack (bj) y Hold'em (holdem):
//   Derecho   = el efecto te beneficia.
//   Invertido = la contraparte mala de ese mismo efecto contra un rival o la banca.
// Como máximo 1 arcano por mano y la carta usada descansa N manos (nivel I: 3, II: 2, III: 1).
// El Presagio (regla global de la mano) es opcional: solo con config.omen.
//
// Textos de UNA línea con marcado ligero (shared/arcana-markup.js): [25%] número, {rival} {banca} objetivo, *roba* verbo.
// Plantillas:
//   {n}           -> parámetro numérico del nivel
//   {n?uno|otros} -> singular si n==1, plural si no
//   {L:a|b|c}     -> variante según el nivel (I|II|III)
// Los parámetros por nivel están en `params[modo][u|r] = [nI, nII, nIII]`.

export const REST_BY_LEVEL = [3, 2, 1];
export const MAX_PER_HAND = 1;

export const RARITY = {
  comun: { label: 'Común', color: '#8d8472' },
  raro: { label: 'Raro', color: '#3f7ea6' },
  epico: { label: 'Épico', color: '#8a3fa6' },
  mitico: { label: 'Mítico', color: '#c9a227' },
};

const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];

// texts = [bj derecho, bj invertido, holdem derecho, holdem invertido]; params en el mismo orden.
const D = (num, id, name, rarity, texts, params, omen, flavor) => ({
  id,
  num,
  roman: ROMAN[num],
  name,
  rarity,
  upright: { bj: texts[0], holdem: texts[2] },
  reversed: { bj: texts[1], holdem: texts[3] },
  params: { bj: { u: params[0], r: params[1] }, holdem: { u: params[2], r: params[3] } },
  omen: { text: omen[0], bj: omen[1], holdem: omen[2] },
  flavor,
});

export const ARCANA = [
  D(0, 'fool', 'El Loco', 'mitico',
    [
      '*Cambia* tu mano por la mejor de [{n}] manos nuevas.',
      '*Cambia* la mano de {banca} por la peor de [{n}] manos nuevas.',
      '*Cambia* tus cartas ocultas por la mejor de [{n}] parejas nuevas.',
      '*Cambia* las cartas ocultas de {rival} por la peor de [{n}] parejas nuevas.',
    ],
    [[2, 3, 4], [2, 3, 4], [2, 3, 4], [2, 3, 4]],
    ['El Loco desordena las reglas.', 'Las figuras (J, Q, K) valen 9.', 'Las ciegas se invierten: la pequeña paga la grande y la grande la pequeña.'],
    'Quien no teme caer descubre que el abismo también reparte cartas.'),

  D(1, 'magician', 'El Mago', 'epico',
    [
      '*Roba* [{n}] cartas y te quedas con la mejor.',
      '{banca} *recibe* la peor de [{n}] cartas.',
      '*Cambia* tu carta oculta más débil por la mejor de [{n}] del mazo.',
      '*Cambia* tu carta más débil por la mejor carta oculta de {rival}.',
    ],
    [[2, 3, 4], [2, 3, 4], [2, 3, 4], [0, 0, 0]],
    ['El Mago prepara su truco.', 'Si sumas exactamente 21 con 3 o más cartas y ganas, cobras un 50% extra.', 'Al repartir el flop, su carta más baja se sustituye por otra del mazo.'],
    'Lo que ves es lo que él quiere que veas; lo que no ves es la mano verdadera.'),

  D(2, 'high_priestess', 'La Sacerdotisa', 'raro',
    [
      '*Ves* la carta tapada de {banca} y {n?la próxima carta|las próximas [{n}] cartas} del mazo.',
      '{banca} *muestra* su carta tapada a toda la mesa.',
      '*Ves* [{n}] {n?carta oculta|cartas ocultas} de {rival}.',
      '*Expone* [{n}] {n?carta oculta|cartas ocultas} de {rival} a toda la mesa.',
    ],
    [[1, 2, 3], [0, 0, 0], [1, 2, 2], [1, 1, 2]],
    ['La Sacerdotisa susurra secretos.', 'Todos los jugadores ven la próxima carta del mazo.', 'Cada jugador ve una carta oculta del jugador a su izquierda.'],
    'Tras el velo las cartas hablan bajo; solo oyen quienes callan.'),

  D(3, 'empress', 'La Emperatriz', 'comun',
    [
      'Si ganas, *cobras* un [{n}%] extra.',
      'Si {rival} gana, *cobra* un [{n}%] menos.',
      'Si pierdes, *recuperas* el [{n}%] de lo que aportaste.',
      'Eliges a {rival}: *aporta* [{n}] {n?ciega pequeña|ciegas pequeñas} al bote.',
    ],
    [[25, 50, 75], [30, 50, 70], [20, 30, 40], [2, 3, 4]],
    ['La Emperatriz abre su mesa.', 'El blackjack natural paga 2 a 1.', 'Banquete: todos ponen una ciega pequeña de ante.'],
    'Toda abundancia es un préstamo de la tierra, y la tierra siempre cobra.'),

  D(4, 'emperor', 'El Emperador', 'raro',
    [
      'Si empatas con {banca}, *cobras* el [{n}%] de tu apuesta.',
      '{banca} se *planta* con [{n}] o más.',
      'Solo tú puedes *subir* durante [{n}] {n?ronda|rondas}.',
      '{rival} te *paga* [{n}] {n?ciega pequeña|ciegas pequeñas}.',
    ],
    [[50, 75, 100], [16, 15, 14], [1, 2, 3], [1, 2, 3]],
    ['El Emperador impone su ley.', 'La banca se planta con 16 o más.', 'Nadie puede subir más de 4 ciegas grandes sobre la apuesta actual.'],
    'El trono es frío, pero es el único asiento desde el que se ve toda la mesa.'),

  D(5, 'hierophant', 'El Hierofante', 'raro',
    [
      'Si te pasas de 21, *descartas* la carta culpable y sigues ([{n}] {n?vez|veces}).',
      '{rival} no puede doblar y pierde un [{n}%] extra si se pasa.',
      'Tu carta oculta más baja *sube* [{n}] puestos de rango.',
      'La carta oculta más alta de {rival} *baja* [{n}] puestos de rango.',
    ],
    [[1, 2, 3], [25, 50, 100], [2, 3, 4], [2, 3, 4]],
    ['El Hierofante bendice la tradición.', 'Se puede doblar con cualquier número de cartas.', 'Quien reciba pareja en las cartas ocultas cobra una ciega pequeña a cada rival.'],
    'La doctrina es un puente; cruzarlo o quemarlo es cosa de fe.'),

  D(6, 'lovers', 'Los Enamorados', 'raro',
    [
      'Eliges a {rival}: si gana, *cobras* el [{n}%] de su ganancia.',
      '*Intercambias* {n?tu última carta|tus últimas [{n}] cartas} con {rival}.',
      'Tu carta oculta más baja *copia* el palo de la más alta y se acerca [{n}] {n?puesto|puestos} a ella.',
      'La carta oculta más baja de {rival} *cambia* de palo y baja [{n}] {n?puesto|puestos}.',
    ],
    [[30, 50, 75], [1, 1, 2], [1, 2, 3], [1, 2, 3]],
    ['Los Enamorados buscan su pareja.', 'Si tus dos primeras cartas son pareja y ganas, cobras un 50% extra.', 'Quien reciba cartas ocultas del mismo palo cobra una ciega pequeña a cada rival.'],
    'Dos mitades, una moneda: solo una puede caer de cara.'),

  D(7, 'chariot', 'El Carro', 'epico',
    [
      '*Roba* hasta [{n}] cartas seguidas sin pasarte; paras en 19 o más.',
      'Obligas a {rival} (con 12 o más) a *pedir* [{n}] {n?carta|cartas}.',
      'La próxima carta comunitaria es la mejor para ti de [{n}].',
      'La próxima carta comunitaria es la peor para {rival} de [{n}].',
    ],
    [[2, 3, 4], [1, 2, 2], [2, 3, 4], [2, 3, 4]],
    ['El Carro arranca sin frenos.', 'La banca debe pedir carta hasta sumar 18.', 'Las ciegas se doblan.'],
    'Dos esfinges tiran en sentidos opuestos; gana quien sostiene las riendas.'),

  D(8, 'strength', 'La Fuerza', 'comun',
    [
      '*Subes* tu apuesta un [{n}%] y sigues pudiendo pedir.',
      '*Cambia* la carta tapada de {banca} por la peor de [{n}].',
      'Si te retiras esta ronda, *recuperas* el [{n}%] de lo que apostaste.',
      '{rival} no puede *pasar* durante [{n}] {n?ronda|rondas}.',
    ],
    [[50, 75, 100], [2, 3, 4], [50, 75, 100], [1, 2, 3]],
    ['La Fuerza contiene al león.', 'Las victorias pagan un 25% extra.', 'Quien se retire recupera el 25% de lo que apostó en esa ronda.'],
    'La bestia no obedece al látigo, sino a la mano que no tiembla.'),

  D(9, 'hermit', 'El Ermitaño', 'comun',
    [
      '{n?Tu próxima carta que te haría pasarte se *cambia*|Tus próximas [{n}] cartas que te harían pasarte se *cambian*} por otra.',
      '{rival} solo puede *pedir* [{n}] {n?carta|cartas} más.',
      '*Ves* {n?la próxima carta comunitaria|las próximas [{n}] cartas comunitarias}.',
      '{rival} *aporta* [{n}] {n?ciega pequeña|ciegas pequeñas} al bote.',
    ],
    [[1, 2, 3], [3, 2, 1], [1, 2, 3], [1, 2, 2]],
    ['El Ermitaño alza su linterna.', 'Quien pierde la mano recupera el 25% de su apuesta.', 'La primera carta del flop se conoce antes de que salga.'],
    'Camina solo quien ya conoce todos los caminos.'),

  D(10, 'wheel', 'La Rueda de la Fortuna', 'raro',
    [
      '*Cambia* {n?tu carta más baja por una nueva|tus [{n}] cartas más bajas por cartas nuevas}.',
      '*Cambia* la última carta de {rival} por la peor de [{n}] nuevas.',
      '*Cambia* la última carta comunitaria por la mejor para ti de [{n}].',
      '*Cambia* la última carta comunitaria por la peor para {rival} de [{n}].',
    ],
    [[1, 2, 3], [2, 3, 4], [2, 3, 4], [2, 3, 4]],
    ['La Rueda gira.', 'Solo te pasas si superas 22 (el blackjack sigue siendo 21).', 'El river se reparte dos veces y el bote se divide entre ambos tableros.'],
    'Lo que sube baja, y lo que baja jamás vuelve igual.'),

  D(11, 'justice', 'La Justicia', 'comun',
    [
      'Si pierdes por [{n}] {n?punto|puntos} o menos, *empatas*.',
      'Si {rival} gana, te *paga* el [{n}%] de su ganancia.',
      '*Ves* si tu mano supera a la de [{n}] {n?rival|rivales}.',
      'Si tu mano supera a la de {rival}, *paga* [{n}] {n?ciega pequeña|ciegas pequeñas} al bote.',
    ],
    [[1, 2, 3], [20, 30, 40], [1, 2, 3], [2, 3, 4]],
    ['La Justicia pesa cada apuesta.', 'Los empates con la banca los ganan los jugadores.', 'El jugador con más fichas añade una ciega pequeña al bote.'],
    'La balanza no tiene ojos; tiene paciencia.'),

  D(12, 'hanged_man', 'El Colgado', 'comun',
    [
      'Te *plantas* ya y, si sumas [{n}] o más, tu mano cuenta como 21.',
      '{rival} se *planta* ya y su mano vale [{n}] {n?punto|puntos} menos.',
      '*Ves* la clase de mano de {rival}.',
      '*Expone* la clase de mano de {rival}{L:|, con una de sus cartas|, con sus dos cartas}.',
    ],
    [[20, 19, 18], [1, 2, 3], [0, 0, 0], [0, 1, 2]],
    ['El Colgado ve el mundo al revés.', 'La banca pide carta con 17 blando.', 'El botón paga una ciega pequeña de ante.'],
    'Pendiente de un hilo, descubrió que el hilo también lo sostenía.'),

  D(13, 'death', 'La Muerte', 'epico',
    [
      'Si pierdes, *recuperas* el [{n}%] de tu apuesta.',
      'La carta visible de {banca} se *destruye*; sale la peor de [{n}].',
      '*Quema* {n?una carta comunitaria que no te ayuda|[{n}] cartas comunitarias que no te ayudan}; {n?sale otra|salen otras}.',
      '*Quema* {n?una carta comunitaria que más ayuda|[{n}] cartas comunitarias que más ayudan} a {rival}; {n?sale otra|salen otras}.',
    ],
    [[25, 40, 50], [2, 3, 4], [1, 1, 2], [1, 1, 2]],
    ['La Muerte no hace excepciones.', 'Pasarte por 1 o 2 puntos solo te cuesta la mitad de la apuesta.', 'Al salir la cuarta carta comunitaria, se quema una del centro y sale otra.'],
    'Nada termina: solo cambia de manos.'),

  D(14, 'temperance', 'La Templanza', 'comun',
    [
      'Tu suma *se acerca* [{n}] {n?punto|puntos} a 21 (sin pasarte).',
      'La suma final de {banca} *baja* [{n}] {n?punto|puntos}.',
      '*Tomas* el [{n}%] de la diferencia de fichas de {rival}, que tiene más que tú.',
      '{rival} *aporta* al bote el [{n}%] de sus fichas.',
    ],
    [[1, 2, 3], [1, 2, 3], [10, 15, 20], [5, 8, 12]],
    ['La Templanza mezcla las aguas.', 'Cinco cartas sin pasarte ganan automáticamente la mano.', 'Los arcanos descansan 1 mano menos.'],
    'Vierte de una copa a otra hasta que nadie recuerde cuál estaba llena.'),

  D(15, 'devil', 'El Diablo', 'epico',
    [
      'Pagas el [25%] de tu apuesta y, si ganas, *cobras* un [{n}%] extra.',
      '{rival} no puede *plantarse* hasta sumar [{n}] o más.',
      'Pagas [{n}] {n?ciega grande|ciegas grandes} y *cambias* tu carta oculta más baja por la mejor del mazo.',
      '{rival} no puede *retirarse* durante [{n}] {n?ronda|rondas}.',
    ],
    [[100, 150, 200], [14, 15, 16], [3, 2, 1], [1, 2, 3]],
    ['El Diablo ofrece un trato.', 'Si doblas y ganas, cobras un 50% extra.', 'Todos ponen una ciega grande de ante.'],
    'No te ata con cadenas: te las vende, y tú las pagas con gusto.'),

  D(16, 'tower', 'La Torre', 'raro',
    [
      '*Destruye* {n?tu peor carta y *roba* otra|tus [{n}] peores cartas y *roba* otras}.',
      '*Destruye* {n?la mejor carta|las [{n}] mejores cartas} de {rival}.',
      '*Destruye* {n?tu peor carta oculta y *roba* otra|tus dos cartas ocultas y *roba* otras}.',
      '*Destruye* {n?la mejor carta oculta|las dos cartas ocultas} de {rival}; recibe otras.',
    ],
    [[1, 2, 3], [1, 2, 2], [1, 2, 2], [1, 1, 2]],
    ['La Torre se estremece.', 'La carta visible de la banca se destruye y sale otra.', 'Al repartir el flop, su carta más alta se destruye y sale otra.'],
    'El rayo no pregunta quién construyó la torre ni a qué dios rezaba.'),

  D(17, 'star', 'La Estrella', 'comun',
    [
      '*Te retiras* y recuperas el [{n}%] de tu apuesta.',
      '{rival} *se retira* y solo recupera el [{n}%] de su apuesta.',
      '*Te retiras* y recuperas el [{n}%] de lo que aportaste.',
      '{rival} *se retira* y solo recupera el [{n}%] de lo que aportó.',
    ],
    [[50, 60, 75], [60, 50, 40], [50, 60, 75], [60, 50, 40]],
    ['La Estrella alumbra la noche.', 'Todos los arcanos están listos: ninguno descansa esta mano.', 'Todos los arcanos están listos: ninguno descansa esta mano.'],
    'Vierte agua sobre la tierra y sobre el estanque; ninguno se agota.'),

  D(18, 'moon', 'La Luna', 'comun',
    [
      '*Roba* [{n}] cartas y te quedas con la más baja.',
      'Los ases de {banca} valen 1 y su próxima carta es la peor de [{n}].',
      'Tu carta oculta más baja *copia* el valor de la carta {L:tercera|segunda|primera} más alta del tablero.',
      '{rival} no puede *subir* durante [{n}] {n?ronda|rondas}.',
    ],
    [[2, 3, 4], [2, 3, 4], [3, 2, 1], [1, 2, 3]],
    ['La Luna miente con elegancia.', 'Los 2 y los 3 desaparecen del mazo.', 'La tercera carta del flop queda oculta hasta el turn.'],
    'Ladra el perro, aúlla el lobo; ninguno sabe a quién le habla la luz.'),

  D(19, 'sun', 'El Sol', 'raro',
    [
      'La carta tapada de {banca} se *revela* y, si ganas, *cobras* un [{n}%] extra.',
      '{banca} pide carta hasta sumar [{n}].',
      'Cada rival que se retire esta mano te *paga* [{n}] {n?ciega pequeña|ciegas pequeñas}.',
      '{rival} *aporta* [{n}] {n?ciega pequeña|ciegas pequeñas} al bote por cada carta del tablero.',
    ],
    [[30, 50, 75], [18, 19, 20], [1, 2, 3], [1, 1, 2]],
    ['El Sol lo ilumina todo.', 'La banca juega con ambas cartas visibles.', 'Todos muestran su carta oculta más alta.'],
    'A mediodía no hay sombra donde esconder una mala mano.'),

  D(20, 'judgement', 'El Juicio', 'epico',
    [
      '*Doblas* tu apuesta, robas la mejor de [{n}] cartas y te plantas.',
      '{rival} *dobla* su apuesta y roba {n?una carta|la peor de [{n}] cartas}.',
      '*Cambia* tus cartas ocultas por la mejor mano de [{n}] candidatas.',
      '*Cambia* la mejor carta oculta de {rival} por la peor de [{n}].',
    ],
    [[2, 3, 4], [1, 2, 3], [2, 3, 4], [2, 3, 4]],
    ['El Juicio llama a los vivos.', 'La primera vez que cada jugador se pasa, descarta la carta culpable.', 'Quien gane el bote cobra una ciega grande a cada rival.'],
    'La trompeta no despierta a los muertos: despierta a los que se hacían los dormidos.'),

  D(21, 'world', 'El Mundo', 'mitico',
    [
      'Tu mano *vale 21* y te plantas; si ganas, *cobras* un [{n}%] extra.',
      '{banca} se planta ya y su suma *baja* [{n}] {n?punto|puntos}.',
      '*Ves* {L:una carta oculta|las dos cartas ocultas|las dos cartas ocultas y 2 comunitarias} de cada rival.',
      '*Enseñar cartas* ya: se reparten de golpe las cartas que faltan.',
    ],
    [[25, 50, 100], [1, 2, 3], [1, 2, 2], [0, 0, 0]],
    ['El Mundo se completa.', 'Puedes invocar hasta 2 arcanos esta mano.', 'Puedes invocar hasta 2 arcanos esta mano.'],
    'Al final del camino no hay meta, sino una rueda que vuelve a empezar.'),
];

export const ARCANA_IDS = ARCANA.map((a) => a.id);
export const BY_ID = Object.fromEntries(ARCANA.map((a) => [a.id, a]));

const ORIENT = { upright: 'u', reversed: 'r', u: 'u', r: 'r' };
const MODE = { bj: 'bj', blackjack: 'bj', holdem: 'holdem' };

function clampLevel(l) {
  return Math.max(1, Math.min(3, Number(l) || 1));
}

/** Parámetro numérico {n} de un efecto para un nivel. */
export function arcanaParam(id, mode, orientation, level = 1) {
  const a = BY_ID[id];
  if (!a) return 0;
  return a.params[MODE[mode]][ORIENT[orientation]][clampLevel(level) - 1];
}

/** Manos que descansa un arcano tras usarlo (nivel I: 3, II: 2, III: 1). */
export function arcanaRest(level = 1) {
  return REST_BY_LEVEL[clampLevel(level) - 1];
}

/** Rellena una plantilla de texto para un nivel. */
export function fillText(tpl, n, level = 1) {
  const L = clampLevel(level);
  return String(tpl)
    .replace(/\{L:([^}]*)\}/g, (_, v) => v.split('|')[L - 1] ?? '')
    .replace(/\{n\}/g, String(n))
    .replace(/\{n\?([^|}]*)\|([^}]*)\}/g, (_, s, p) => (n === 1 ? s : p));
}

/** Texto final (con marcado ligero) del efecto de un arcano para modo/orientación/nivel. */
export function arcanaText(id, mode, orientation, level = 1) {
  const a = BY_ID[id];
  if (!a) return '';
  const m = MODE[mode];
  const o = orientation === 'reversed' || orientation === 'r' ? 'reversed' : 'upright';
  const n = arcanaParam(id, m, o, level);
  return fillText(a[o][m], n, level);
}

/** Texto del Presagio (opcional, global) para el modo dado. */
export function omenText(id, mode) {
  const a = BY_ID[id];
  if (!a) return '';
  const m = MODE[mode];
  return `${a.omen.text} ${a.omen[m]}`;
}
