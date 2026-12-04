// Toorband Casino — catálogo de barajas (skins de cartas de póker).
// Propiedad: {id, exotic:boolean}. La normal se compra en la tienda; la exótica SOLO sale de sobres.
// El arte vive en shared/art/decks.js (+ shared/art/decks/*.js).
export const DEFAULT_DECK = 'grabado';

// probabilidad por sobre de que salga una baraja exótica al azar
export const EXOTIC_ODDS = { moon: 0.003, star: 0.008, sun: 0.015, world: 0.03 };

// price en Óbolos (300–3000 según lo trabajada); exoticName = nombre de la variante rara (extra al contrato).
export const DECKS = [
  { id: 'grabado', name: 'Grabado', desc: 'Xilografía sobre pergamino: la baraja de la casa, con calaveras, rayos y ojos que todo lo ven.', price: 0, theme: 'xilografía', exoticName: 'Grabado' },
  { id: 'talavera', name: 'Azulejo de Talavera', desc: 'Cerámica esmaltada en azul cobalto y ocre, con cenefas de azulejo sevillano.', price: 300, theme: 'cerámica', exoticName: 'Lustre Real' },
  { id: 'marselles', name: 'Xilografía de Marsella', desc: 'Tintas planas, trazo grueso y reyes de otro siglo: el tarot de siempre, hecho baraja.', price: 450, theme: 'tarot', exoticName: 'Marsella de Oro Batido' },
  { id: 'minimal', name: 'Monolito', desc: 'Blanco, negro y geometría pura. Ni un trazo de más.', price: 500, theme: 'minimalista', exoticName: 'Monolito Prismático' },
  { id: 'pixel', name: 'Bit de Medianoche', desc: 'Píxeles gordos, paleta de 8 bits y héroes de cartucho.', price: 800, theme: 'retro 8-bit', exoticName: 'Arcade CRT' },
  { id: 'herbolario', name: 'Herbario del Alba', desc: 'Hojas prensadas, flores y notas del herbolario sobre papel de algodón.', price: 900, theme: 'botánica', exoticName: 'Jardín Lunar' },
  { id: 'nordica', name: 'Runas del Norte', desc: 'Piedra tallada, nudos nórdicos y runas que susurran destino.', price: 1000, theme: 'nórdico', exoticName: 'Aurora Rúnica' },
  { id: 'cartografia', name: 'Atlas del Navegante', desc: 'Cartas náuticas, rosas de los vientos y rutas hacia lo desconocido.', price: 1100, theme: 'mapas antiguos', exoticName: 'Mapa del Tesoro' },
  { id: 'ouija', name: 'Tablero de las Ánimas', desc: 'Madera quemada, alfabeto espiritista y una plancheta que no deja de moverse.', price: 1200, theme: 'espiritismo', exoticName: 'Médium Ectoplásmico' },
  { id: 'alquimia', name: 'Opus Magnum', desc: 'Tinta sepia, símbolos alquímicos y el eterno intento de convertir plomo en oro.', price: 1300, theme: 'alquimia', exoticName: 'Piedra Filosofal' },
  { id: 'sakura', name: 'Sumi de Sakura', desc: 'Tinta sumi-e, washi y pétalos de cerezo. Silencio entre pinceladas.', price: 1400, theme: 'japonés', exoticName: 'Sakura Nocturna' },
  { id: 'vitral', name: 'Vitral del Réquiem', desc: 'Cristales de colores entre plomos negros, como un rosetón de catedral.', price: 1500, theme: 'gótico', exoticName: 'Vitral Solar' },
  { id: 'muertos', name: 'Catrina de Cempasúchil', desc: 'Calaveras floridas, papel picado y la fiesta de los que ya se fueron.', price: 1600, theme: 'día de muertos', exoticName: 'Noche de Ánimas' },
  { id: 'nouveau', name: 'Lirio Nouveau', desc: 'Líneas de látigo, lirios y damas de cabellos infinitos, a lo modernista.', price: 1700, theme: 'art nouveau', exoticName: 'Pavo Real Iridiscente' },
  { id: 'steampunk', name: 'Autómata de Latón', desc: 'Engranajes, remaches y aviadores con gafas de cobre.', price: 1900, theme: 'steampunk', exoticName: 'Autómata de Vapor' },
  { id: 'hielo', name: 'Cristal de Escarcha', desc: 'Facetas de hielo, copos fractales y reyes de nieve eterna.', price: 2000, theme: 'hielo', exoticName: 'Cristal Eterno' },
  { id: 'egipcia', name: 'Sarcófago de Lapislázuli', desc: 'Oro, turquesa y jeroglíficos del reino de las dos tierras.', price: 2200, theme: 'egipcio', exoticName: 'Tumba de Oro Vivo' },
  { id: 'carmesi', name: 'Espinas Carmesí', desc: 'Rosas con espinas, sangre sobre negro y reyes que nunca duermen.', price: 2400, theme: 'gótico carmesí', exoticName: 'Obsidiana y Brasas' },
  { id: 'synthwave', name: 'Medianoche Synthwave', desc: 'Neón, rejilla y sol poniente en una autopista de 1986.', price: 2600, theme: 'neón', exoticName: 'Neón Cromado' },
  { id: 'cosmica', name: 'Firmamento Errante', desc: 'Constelaciones que dibujan los palos y reyes hechos de estrellas.', price: 2800, theme: 'cósmico', exoticName: 'Nebulosa Viva' },
  { id: 'deco', name: 'Oro Déco', desc: 'Abanicos dorados, simetría y lujo de salón de los años veinte.', price: 3000, theme: 'art déco', exoticName: 'Oro Líquido' },
];

/** Probabilidad de que al abrir la caja de una baraja comprada venga también su versión exótica. */
export const DECK_BOX_EXOTIC_ODDS = 0.02;
