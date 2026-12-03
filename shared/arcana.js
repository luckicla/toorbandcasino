// Los 22 Arcanos Mayores de Toorband Casino.
// Cada arcano tiene efectos propios (derecho = te beneficia; invertido = maldice a un rival o a la banca)
// para Blackjack (bj) y Hold'em (holdem), más un Presagio global.
//
// Plantillas de texto:
//   {n}          -> parámetro numérico del nivel
//   {n?uno|otros}-> singular si n==1, plural si no
//   {L:a|b|c}    -> variante según el nivel (I|II|III)
// Los parámetros por nivel están en `params[modo][u|r] = [nI, nII, nIII]`.

export const MAX_ETHER = 6;

export const RARITY = {
  comun: { label: 'Común', color: '#8d8472' },
  raro: { label: 'Raro', color: '#3f7ea6' },
  epico: { label: 'Épico', color: '#8a3fa6' },
  mitico: { label: 'Mítico', color: '#c9a227' },
};

const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];

const D = (num, id, name, rarity, cost, texts, params, omen, flavor) => ({
  id,
  num,
  roman: ROMAN[num],
  name,
  rarity,
  cost,
  upright: { bj: texts[0], holdem: texts[2] },
  reversed: { bj: texts[1], holdem: texts[3] },
  params: { bj: { u: params[0], r: params[1] }, holdem: { u: params[2], r: params[3] } },
  omen: { text: omen[0], bj: omen[1], holdem: omen[2] },
  flavor,
});

export const ARCANA = [
  D(0, 'fool', 'El Loco', 'mitico', [4, 4, 3],
    [
      'Saltas al vacío: descartas tu mano y robas dos cartas nuevas. Si aun así pierdes, recuperas el {n}% de tu apuesta.',
      'El Loco se burla de la banca: descarta sus cartas y roba dos nuevas; se queda con la peor de {n} manos posibles.',
      'Salto de fe: cambias tus dos cartas ocultas por otras dos del mazo. Si son peores que las que tenías, ganas {n} éter.',
      'Locura contagiosa: las cartas ocultas de un rival se cambian por la peor de {n} manos posibles.',
    ],
    [[25, 40, 50], [2, 3, 4], [1, 2, 2], [2, 3, 4]],
    ['El Loco desordena las reglas.', 'Las figuras (J, Q, K) valen 9.', 'Las ciegas se invierten: la pequeña paga la grande y la grande la pequeña.'],
    'Quien no teme caer descubre que el abismo también reparte cartas.'),

  D(1, 'magician', 'El Mago', 'epico', [3, 3, 2],
    [
      'Prestidigitación: robas {n} cartas del mazo y te quedas con la que mejor te encaje; las otras vuelven al mazo.',
      'Truco sucio: sacas {n} cartas y obligas a la banca a tomar la peor para ella.',
      'Cambias tu carta oculta más débil por la mejor de {n} cartas del mazo.',
      'Hurto: tomas la mejor carta oculta de un rival y le das tu peor, si la suya es mejor. Además le robas {n} éter.',
    ],
    [[2, 3, 4], [2, 3, 4], [2, 3, 4], [1, 1, 2]],
    ['El Mago prepara su truco.', 'Si sumas exactamente 21 con 3 o más cartas y ganas, cobras un 50% extra.', 'Al repartir el flop, su carta más baja se sustituye por otra del mazo.'],
    'Lo que ves es lo que él quiere que veas; lo que no ves es la mano verdadera.'),

  D(2, 'high_priestess', 'La Sacerdotisa', 'raro', [2, 2, 1],
    [
      'Ves la carta tapada de la banca y las próximas {n} {n?carta|cartas} del mazo.',
      'Silencio de la Sacerdotisa: un rival pierde {n} éter y no puede invocar más arcanos esta mano.',
      'Ves {L:una carta oculta|las dos cartas ocultas|las dos cartas ocultas} de un rival a tu elección.',
      'Expones {n} {n?carta oculta|cartas ocultas} de un rival a toda la mesa.',
    ],
    [[1, 2, 3], [1, 1, 2], [1, 2, 2], [1, 1, 2]],
    ['La Sacerdotisa susurra secretos.', 'Todos los jugadores ven la próxima carta del mazo.', 'Cada jugador ve una carta oculta del jugador a su izquierda.'],
    'Tras el velo las cartas hablan bajo; solo oyen quienes callan.'),

  D(3, 'empress', 'La Emperatriz', 'comun', [2, 1, 1],
    [
      'Cosecha: si ganas esta mano, cobras un {n}% extra de tu apuesta.',
      'Hambruna: si un rival gana esta mano, sus ganancias se reducen un {n}%.',
      'Refugio: si pierdes la mano, recuperas el {n}% de lo que aportaste (lo pagan los ganadores).',
      'Ofrenda forzosa: un rival añade {n} {n?ciega pequeña|ciegas pequeñas} al bote.',
    ],
    [[25, 50, 75], [30, 50, 70], [20, 30, 40], [2, 3, 4]],
    ['La Emperatriz abre su mesa.', 'El blackjack natural paga 2 a 1.', 'Banquete: todos ponen una ciega pequeña de ante.'],
    'Toda abundancia es un préstamo de la tierra, y la tierra siempre cobra.'),

  D(4, 'emperor', 'El Emperador', 'raro', [3, 2, 2],
    [
      'Decreto: los empates con la banca te pagan el {n}% de tu apuesta.',
      'Edicto: la banca debe plantarse con {n} o más.',
      'Decreto: durante {n} {n?ronda|rondas} de apuestas solo tú puedes subir.',
      'Tributo imperial: un rival te paga {n} {n?ciega pequeña|ciegas pequeñas} directamente.',
    ],
    [[50, 75, 100], [16, 15, 14], [1, 2, 3], [1, 2, 3]],
    ['El Emperador impone su ley.', 'La banca se planta con 16 o más.', 'Nadie puede subir más de 4 ciegas grandes sobre la apuesta actual.'],
    'El trono es frío, pero es el único asiento desde el que se ve toda la mesa.'),

  D(5, 'hierophant', 'El Hierofante', 'raro', [3, 3, 2],
    [
      'Indulgencia: las próximas {n} {n?vez|veces} que te pases de 21, descartas la carta culpable y sigues en juego.',
      'Anatema: un rival no puede doblar y, si se pasa, pierde además un {n}% extra de su apuesta.',
      'Ascensión: tu carta oculta más baja sube {n} puestos de rango (como máximo hasta el As).',
      'Humillación: la carta oculta más alta de un rival desciende {n} puestos de rango.',
    ],
    [[1, 2, 3], [25, 50, 100], [2, 3, 4], [2, 3, 4]],
    ['El Hierofante bendice la tradición.', 'Se puede doblar con cualquier número de cartas.', 'Quien reciba pareja en las cartas ocultas gana 1 éter.'],
    'La doctrina es un puente; cruzarlo o quemarlo es cosa de fe.'),

  D(6, 'lovers', 'Los Enamorados', 'raro', [3, 2, 2],
    [
      'Pacto: eliges a un rival; si gana la mano, cobras el {n}% de su ganancia (la paga la banca).',
      'Discordia: tú y un rival intercambiáis vuestras últimas {n} {n?carta|cartas}.',
      'Afinidad: tu carta oculta más baja adopta el palo de la más alta y se acerca {n} {n?puesto|puestos} en rango a ella.',
      'Ruptura: la carta oculta más baja de un rival cambia de palo y desciende {n} {n?puesto|puestos} de rango.',
    ],
    [[30, 50, 75], [1, 1, 2], [1, 2, 3], [1, 2, 3]],
    ['Los Enamorados buscan su pareja.', 'Si tus dos primeras cartas son pareja y ganas, cobras un 50% extra.', 'Quien reciba cartas ocultas del mismo palo gana 1 éter.'],
    'Dos mitades, una moneda: solo una puede caer de cara.'),

  D(7, 'chariot', 'El Carro', 'epico', [4, 3, 3],
    [
      'Carga: robas hasta {n} cartas seguidas; el carro frena ante la carta que te haría pasarte y al llegar a 19 o más.',
      'Embestida: obligas a un rival con 12 o más a pedir {n} {n?carta|cartas}.',
      'La próxima carta comunitaria es la mejor para ti de entre {n} candidatas.',
      'La próxima carta comunitaria es la peor para un rival de entre {n} candidatas.',
    ],
    [[2, 3, 4], [1, 2, 2], [2, 3, 4], [2, 3, 4]],
    ['El Carro arranca sin frenos.', 'La banca debe pedir carta hasta sumar 18.', 'Las ciegas se doblan.'],
    'Dos esfinges tiran en sentidos opuestos; gana quien sostiene las riendas.'),

  D(8, 'strength', 'La Fuerza', 'comun', [2, 1, 1],
    [
      'Aguante: subes tu apuesta un {n}% y sigues pudiendo pedir carta.',
      'Doma: la banca cambia su carta tapada por la peor de {n} cartas.',
      'Retirada honrosa: si te retiras esta ronda, recuperas el {n}% de lo que apostaste en ella.',
      'Rugido: un rival no puede pasar (check) durante {n} {n?ronda|rondas}: debe apostar o retirarse.',
    ],
    [[50, 75, 100], [2, 3, 4], [50, 75, 100], [1, 2, 3]],
    ['La Fuerza contiene al león.', 'Las victorias pagan un 25% extra.', 'Quien se retire recupera el 25% de lo que apostó en esa ronda.'],
    'La bestia no obedece al látigo, sino a la mano que no tiembla.'),

  D(9, 'hermit', 'El Ermitaño', 'comun', [1, 1, 1],
    [
      'Linterna: en las próximas {n} {n?carta|cartas} que pidas, si la carta te haría pasarte se descarta y robas otra.',
      'Aislamiento: un rival solo puede pedir {n} {n?carta|cartas} más.',
      'Linterna: ves las próximas {n} {n?carta comunitaria|cartas comunitarias}.',
      'Soledad: un rival pierde {n} éter.',
    ],
    [[1, 2, 3], [3, 2, 1], [1, 2, 3], [1, 1, 2]],
    ['El Ermitaño alza su linterna.', 'Quien pierde la mano recupera el 25% de su apuesta.', 'La primera carta del flop se conoce antes de que salga.'],
    'Camina solo quien ya conoce todos los caminos.'),

  D(10, 'wheel', 'La Rueda de la Fortuna', 'raro', [3, 3, 2],
    [
      'Giro: sustituyes tus {n} {n?carta más baja|cartas más bajas} por cartas nuevas.',
      'Rueda del infortunio: la última carta de un rival se cambia por la peor de {n} nuevas.',
      'Rehaces el river: la última carta comunitaria se vuelve a sacar y te quedas la mejor para ti de entre {n} candidatas (incluida la actual).',
      'Rehaces el river: la última carta comunitaria se vuelve a sacar y se queda la peor para un rival de entre {n} candidatas (incluida la actual).',
    ],
    [[1, 2, 3], [2, 3, 4], [2, 3, 4], [2, 3, 4]],
    ['La Rueda gira.', 'Solo te pasas si superas 22 (el blackjack sigue siendo 21).', 'El river se reparte dos veces y el bote se divide entre ambos tableros.'],
    'Lo que sube baja, y lo que baja jamás vuelve igual.'),

  D(11, 'justice', 'La Justicia', 'comun', [2, 2, 1],
    [
      'Equilibrio: si pierdes la mano por {n} {n?punto|puntos} o menos, es un empate.',
      'Tributo: si un rival gana esta mano, te paga el {n}% de su ganancia.',
      'Balanza: comparas tu mano actual con la de {n} {n?rival|rivales} (el elegido y los de más fichas): sabes si la superas y, desde el nivel II, su clase de mano.',
      'Veredicto: si tu mano supera ahora a la de un rival, este añade {n} {n?ciega pequeña|ciegas pequeñas} al bote.',
    ],
    [[1, 2, 3], [20, 30, 40], [1, 2, 3], [2, 3, 4]],
    ['La Justicia pesa cada apuesta.', 'Los empates con la banca los ganan los jugadores.', 'El jugador con más fichas añade una ciega pequeña al bote.'],
    'La balanza no tiene ojos; tiene paciencia.'),

  D(12, 'hanged_man', 'El Colgado', 'comun', [1, 1, 1],
    [
      'Suspensión: te plantas ahora y, si sumas {n} o más, tu mano cuenta como 21.',
      'Un rival queda suspendido: se planta y su mano vale {n} {n?punto|puntos} menos.',
      'Sacrificio: te retiras de la mano y ganas {n} éter.',
      'Un rival queda colgado: su clase de mano se hace pública{L:|, junto con una de sus cartas|, junto con sus dos cartas}.',
    ],
    [[20, 19, 18], [1, 2, 3], [2, 3, 4], [0, 1, 2]],
    ['El Colgado ve el mundo al revés.', 'La banca pide carta con 17 blando.', 'El botón paga una ciega pequeña de ante.'],
    'Pendiente de un hilo, descubrió que el hilo también lo sostenía.'),

  D(13, 'death', 'La Muerte', 'epico', [3, 3, 2],
    [
      'Cosecha de almas: si ganas esta mano, absorbes {n} éter.',
      'La Muerte se lleva la carta visible de la banca; la reemplaza la peor de {n} cartas.',
      'Quemas {n} {n?carta comunitaria|cartas comunitarias} (las que más ayudan a tus rivales); salen otras en su lugar.',
      'Quemas {n} {n?carta comunitaria|cartas comunitarias} (las que más ayudan a un rival); salen otras en su lugar.',
    ],
    [[1, 2, 3], [2, 3, 4], [1, 1, 2], [1, 1, 2]],
    ['La Muerte no hace excepciones.', 'Pasarte por 1 o 2 puntos solo te cuesta la mitad de la apuesta.', 'Al repartir el turn, una carta del flop se quema y sale otra.'],
    'Nada termina: solo cambia de manos.'),

  D(14, 'temperance', 'La Templanza', 'comun', [2, 2, 1],
    [
      'Alquimia: tu suma se acerca {n} {n?punto|puntos} a 21 (sin pasarte).',
      'La banca pierde {n} {n?punto|puntos} en su suma final.',
      'Equilibrio: tomas el {n}% de la diferencia de fichas de un rival que tenga más que tú.',
      'Diezmo: un rival aporta al bote el {n}% de sus fichas.',
    ],
    [[1, 2, 3], [1, 2, 3], [10, 15, 20], [5, 8, 12]],
    ['La Templanza mezcla las aguas.', 'Cinco cartas sin pasarte ganan automáticamente la mano.', 'Todos los arcanos cuestan 1 éter menos.'],
    'Vierte de una copa a otra hasta que nadie recuerde cuál estaba llena.'),

  D(15, 'devil', 'El Diablo', 'epico', [4, 3, 3],
    [
      'Pacto: pagas por adelantado el 25% de tu apuesta y, si ganas, cobras un {n}% extra.',
      'Cadenas: un rival no puede plantarse hasta sumar {n} o más.',
      'Trato infernal: pagas {n} {n?ciega grande|ciegas grandes} de dinero muerto y cambias tu carta oculta más baja por la mejor carta del mazo para tu mano.',
      'Cadenas: un rival no puede retirarse durante {n} {n?ronda|rondas}.',
    ],
    [[100, 150, 200], [14, 15, 16], [3, 2, 1], [1, 2, 3]],
    ['El Diablo ofrece un trato.', 'Si doblas y ganas, cobras un 50% extra.', 'Todos ponen una ciega grande de ante.'],
    'No te ata con cadenas: te las vende, y tú las pagas con gusto.'),

  D(16, 'tower', 'La Torre', 'raro', [2, 2, 1],
    [
      'Destruyes tus últimas {n} {n?carta|cartas} y robas otras tantas.',
      'Destruyes la mejor carta visible de un rival{L:|, y también la siguiente|, y también la siguiente}.',
      'Destruyes {n} {n?carta oculta|cartas ocultas} tuyas (las más débiles) y robas nuevas.',
      'Destruyes {n} {n?carta oculta|cartas ocultas} de un rival (las más altas); recibe nuevas al azar.',
    ],
    [[1, 2, 3], [1, 2, 2], [1, 1, 2], [1, 1, 2]],
    ['La Torre se estremece.', 'La carta visible de la banca se destruye y sale otra.', 'Al repartir el flop, su carta más alta se destruye y sale otra.'],
    'El rayo no pregunta quién construyó la torre ni a qué dios rezaba.'),

  D(17, 'star', 'La Estrella', 'comun', [1, 1, 1],
    [
      'Retirada estelar: abandonas la mano y recuperas el {n}% de tu apuesta.',
      'Robas {n} éter a un rival.',
      'Esperanza: si ganas el bote, ganas {n} éter.',
      'Robas {n} éter a un rival.',
    ],
    [[50, 60, 75], [1, 1, 2], [1, 2, 3], [1, 1, 2]],
    ['La Estrella alumbra la noche.', 'Todos los jugadores ganan 1 éter.', 'Todos los jugadores ganan 1 éter.'],
    'Vierte agua sobre la tierra y sobre el estanque; ninguno se agota.'),

  D(18, 'moon', 'La Luna', 'comun', [2, 2, 1],
    [
      'Marea cauta: robas {n} cartas y te quedas con la más baja; las otras vuelven al mazo.',
      'Luna menguante: los ases de la banca valen siempre 1 y su próxima carta es la peor de {n}.',
      'Espejismo: tu carta oculta más baja copia el valor de {L:la tercera carta más alta|la segunda carta más alta|la carta más alta} del tablero.',
      'Marea baja: un rival no puede subir durante {n} {n?ronda|rondas}.',
    ],
    [[2, 3, 4], [2, 3, 4], [3, 2, 1], [1, 2, 3]],
    ['La Luna miente con elegancia.', 'Los 2 y los 3 desaparecen del mazo.', 'La tercera carta del flop queda oculta hasta el turn.'],
    'Ladra el perro, aúlla el lobo; ninguno sabe a quién le habla la luz.'),

  D(19, 'sun', 'El Sol', 'raro', [3, 2, 2],
    [
      'Radiante: la carta tapada de la banca se revela a toda la mesa y, si ganas, cobras un {n}% extra.',
      'Sol abrasador: la banca debe pedir carta hasta sumar {n}.',
      'Tributo solar: durante esta mano, cada rival que se retire te paga {n} {n?ciega pequeña|ciegas pequeñas}.',
      'Insolación: un rival añade al bote {n} {n?ciega pequeña|ciegas pequeñas} por cada carta comunitaria visible.',
    ],
    [[30, 50, 75], [18, 19, 20], [1, 2, 3], [1, 1, 2]],
    ['El Sol lo ilumina todo.', 'La banca juega con ambas cartas visibles.', 'Todos muestran su carta oculta más alta.'],
    'A mediodía no hay sombra donde esconder una mala mano.'),

  D(20, 'judgement', 'El Juicio', 'epico', [4, 4, 3],
    [
      'Veredicto: doblas tu apuesta y robas la mejor de {n} cartas; luego te plantas.',
      'Condena: un rival debe doblar su apuesta y roba la peor de {n} cartas.',
      'Resurrección: cambias tus dos cartas ocultas por la mejor mano de {n} candidatas.',
      'Condena: la mejor carta oculta de un rival se sustituye por la peor de {n} cartas.',
    ],
    [[2, 3, 4], [1, 2, 3], [2, 3, 4], [2, 3, 4]],
    ['El Juicio llama a los vivos.', 'La primera vez que cada jugador se pasa, descarta la carta culpable.', 'Quien gane el bote gana 2 éter.'],
    'La trompeta no despierta a los muertos: despierta a los que se hacían los dormidos.'),

  D(21, 'world', 'El Mundo', 'mitico', [5, 5, 4],
    [
      'Totalidad: tu mano vale 21 y te plantas; si ganas, cobras un {n}% extra.',
      'Cierre del mundo: la banca se planta con las cartas que tiene y su suma baja {n} {n?punto|puntos}.',
      'Ves {L:una carta oculta|las dos cartas ocultas|las dos cartas ocultas y las próximas 2 cartas comunitarias} de cada rival.',
      'Cierre del mundo: se reparten ya las cartas que faltan y hay showdown inmediato; si ganas, ganas {n} éter.',
    ],
    [[25, 50, 100], [1, 2, 3], [1, 2, 2], [1, 1, 2]],
    ['El Mundo se completa.', 'Todos los jugadores ganan 2 éter.', 'Todos los jugadores ganan 2 éter.'],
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

export function arcanaCost(id, level = 1) {
  const a = BY_ID[id];
  return a ? a.cost[clampLevel(level) - 1] : 99;
}

/** Rellena una plantilla de texto para un nivel. */
export function fillText(tpl, n, level = 1) {
  const L = clampLevel(level);
  return String(tpl)
    .replace(/\{L:([^}]*)\}/g, (_, v) => v.split('|')[L - 1] ?? '')
    .replace(/\{n\?([^|}]*)\|([^}]*)\}/g, (_, s, p) => (n === 1 ? s : p))
    .replace(/\{n\}/g, String(n));
}

/** Texto final del efecto de un arcano para modo/orientación/nivel. */
export function arcanaText(id, mode, orientation, level = 1) {
  const a = BY_ID[id];
  if (!a) return '';
  const m = MODE[mode];
  const o = orientation === 'reversed' || orientation === 'r' ? 'reversed' : 'upright';
  const n = arcanaParam(id, m, o, level);
  return fillText(a[o][m], n, level);
}

/** Texto del Presagio (global) para el modo dado. */
export function omenText(id, mode) {
  const a = BY_ID[id];
  if (!a) return '';
  const m = MODE[mode];
  return `${a.omen.text} ${a.omen[m]}`;
}
