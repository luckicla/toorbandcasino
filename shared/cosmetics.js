// Toorband Casino — catálogo de cosméticos de perfil (marcos, retratos, fondos y títulos).
// Módulo isomórfico (servidor y navegador). El arte vive en shared/art/cosmetics.js (+ shared/art/cosmetics/*.js).
//
// Ids únicos entre tipos: `frame_*`, `portrait_*`, `banner_*`, `title_*`.
// price = Óbolos; 0 = SOLO en el Sobre del Espejo (todos los míticos lo son).
// animated = el arte tiene animación propia (si es false, el arte se dibuja siempre estático).

export const COSMETIC_KINDS = ['frame', 'portrait', 'banner', 'title'];
export const COSMETIC_KIND_NAMES = { frame: 'Marco', portrait: 'Retrato', banner: 'Fondo', title: 'Título' };
export const COSMETIC_RARITIES = ['comun', 'raro', 'epico', 'mitico'];
export const COSMETIC_RARITY_NAMES = { comun: 'Común', raro: 'Raro', epico: 'Épico', mitico: 'Mítico' };

const F = (id, name, rarity, price, animated, desc) => ({ id: 'frame_' + id, kind: 'frame', name, desc, rarity, price, animated });
const Q = (id, name, rarity, price, animated, desc) => ({ id: 'portrait_' + id, kind: 'portrait', name, desc, rarity, price, animated });
const B = (id, name, rarity, price, animated, desc) => ({ id: 'banner_' + id, kind: 'banner', name, desc, rarity, price, animated });
const T = (id, name, rarity, price, desc) => ({ id: 'title_' + id, kind: 'title', name, desc, rarity, price, animated: rarity === 'mitico' });

export const COSMETICS = [
  // ───── Marcos de avatar (15)
  F('filo', 'Filo de Oro Viejo', 'comun', 200, false, 'Un aro de oro gastado con festón carmesí. Discreto, pero tiene clase.'),
  F('cadenas', 'Cadenas de Oro', 'comun', 300, false, 'Eslabones de oro y un candado al pie: quien lo lleva no se deja soltar.'),
  F('espinas', 'Corona de Espinas y Rosas', 'comun', 450, false, 'Zarzas trenzadas y rosas de sangre alrededor de tu rostro.'),
  F('velas', 'Anillo de Velas', 'raro', 700, true, 'Cera derretida, una calavera y nueve llamas que titilan sin descanso.'),
  F('fatuas', 'Llamas Fatuas', 'raro', 800, true, 'Fuegos azules de camposanto que bailan alrededor del avatar.'),
  F('engranaje', 'Engranaje Alquímico', 'raro', 950, true, 'Latón, remaches y piñones que engranan de verdad.'),
  F('vitral', 'Rosetón de Vitral', 'raro', 1100, true, 'Cristales de catedral entre plomos negros; la luz los recorre.'),
  F('calaveras', 'Danza de Calaveras', 'raro', 1200, true, 'Ocho calaveras con rosa que no paran de bailar.'),
  F('uroboros', 'Uróboros', 'epico', 1800, true, 'La serpiente que se muerde la cola gira eternamente.'),
  F('runas', 'Círculo de Runas', 'epico', 2000, true, 'Dos anillos de runas que orbitan en sentidos opuestos.'),
  F('polilla', 'Alas de Polilla', 'epico', 2300, true, 'Alas de esfinge que aletean tras tu retrato, con antenas plumosas.'),
  F('constelacion', 'Constelaciones', 'epico', 2600, true, 'Un cielo nocturno donde las estrellas se encienden una a una.'),
  F('ojo', 'El Ojo Vigilante', 'epico', 0, true, 'Un ojo dorado que parpadea y mira a todas partes. Solo en el Sobre del Espejo.'),
  F('eclipse', 'Eclipse Total', 'mitico', 0, true, 'Luna negra y corona solar viva. Solo en el Sobre del Espejo.'),
  F('aura', 'Aura Mítica', 'mitico', 0, true, 'Rayos de oro y carmesí que giran en torno al elegido. Solo en el Sobre del Espejo.'),

  // ───── Retratos exclusivos (16)
  Q('gato', 'Gato de Medianoche', 'comun', 300, false, 'Ojos de fósforo, luna en la frente y collar de seda roja.'),
  Q('buho', 'Búho Lunar', 'comun', 400, false, 'Vigía de las noches claras, con ojos como dos soles pequeños.'),
  Q('azucar', 'Calavera de Azúcar', 'comun', 500, false, 'Flores, caléndulas y una sonrisa cosida: la fiesta de los que ya se fueron.'),
  Q('bufon', 'El Bufón Encadenado', 'raro', 700, false, 'Mitad risa, mitad llanto, con grilletes de oro al cuello.'),
  Q('dama', 'La Dama Velada', 'raro', 800, false, 'Encaje negro, rosa marchita y una lágrima que no cae.'),
  Q('cuervo', 'El Cuervo Coronado', 'raro', 900, true, 'Rey de las ruinas, de ojo carmesí, bajo una luna enorme.'),
  Q('alquimista', 'El Alquimista', 'raro', 1000, true, 'Gafas de latón, barba de nieve y un matraz que no deja de burbujear.'),
  Q('ciervo', 'Ciervo Astado', 'raro', 1200, true, 'Sus astas llevan luces de estrella en cada punta.'),
  Q('vidente', 'La Vidente', 'epico', 1600, true, 'Tercer ojo abierto y una bola de cristal que respira.'),
  Q('barquero', 'El Barquero', 'epico', 1900, true, 'Cruza la laguna negra con su linterna y una moneda por pasaje.'),
  Q('serpiente', 'Serpiente Áurea', 'epico', 2200, true, 'Cobra de oro batido que se alza ante un sol de desierto.'),
  Q('medusa', 'Medusa de Mármol', 'epico', 2500, true, 'Piedra fría remendada con oro: sus ojos aún brillan.'),
  Q('automata', 'Autómata', 'epico', 0, true, 'Latón, engranajes y una llave que nunca deja de dar cuerda. Solo en el Sobre del Espejo.'),
  Q('polilla', 'Polilla Esfinge', 'mitico', 0, true, 'Una calavera en el tórax y alas de ceniza. Solo en el Sobre del Espejo.'),
  Q('espectro', 'Espectro', 'mitico', 0, true, 'Una corona rota, cadenas y un lamento azul. Solo en el Sobre del Espejo.'),
  Q('ojo', 'El Ojo', 'mitico', 0, true, 'Lo ve todo; ahora te ve a ti. Solo en el Sobre del Espejo.'),

  // ───── Fondos de cabecera (12)
  B('tapiz', 'Tapiz de Tarot', 'comun', 300, false, 'Hilo de oro sobre carmesí: soles, lunas, ojos y cartas.'),
  B('grimorio', 'Papel de Grimorio', 'comun', 450, true, 'Un viejo libro de hechizos cuya escritura aparece sola.'),
  B('cielo', 'Cielo Estrellado', 'raro', 700, true, 'Una noche inmensa que gira muy despacio sobre un campanario.'),
  B('niebla', 'Niebla de Cementerio', 'raro', 800, true, 'Lápidas, cruces y una niebla que se arrastra entre ellas.'),
  B('mar', 'Mar Negro', 'raro', 900, true, 'Olas de tinta y la luna temblando en el agua; un barco fantasma al fondo.'),
  B('pergamino', 'Pergamino Quemado', 'raro', 1100, true, 'Los bordes aún brillan como brasas bajo un sello alquímico.'),
  B('rosas', 'Jardín de Rosas Negras', 'raro', 1200, true, 'Zarzas, rosas de sombra y pétalos que caen sin hacer ruido.'),
  B('vitral', 'Vitral Gótico', 'epico', 1700, true, 'Cinco ventanales de catedral con la luz cambiando entre los cristales.'),
  B('mapa', 'Mapa Celeste Alquímico', 'epico', 2000, true, 'Un astrolabio de oro cuyos anillos giran en sentidos contrarios.'),
  B('velas', 'Bosque de Velas', 'epico', 2400, true, 'Cientos de llamas en tres filas, y cera derretida a sus pies.'),
  B('aurora', 'Aurora Carmesí', 'epico', 2800, true, 'Cortinas rojas de luz ondulando sobre montañas dormidas.'),
  B('nebulosa', 'Nebulosa Dorada', 'mitico', 0, true, 'Polvo de oro y brasas a la deriva alrededor de una estrella naciente. Solo en el Sobre del Espejo.'),

  // ───── Títulos (12)
  T('aprendiz', 'Aprendiz de Arcanos', 'comun', 200, 'Todos empezamos barajando sin saber qué cartas salen.'),
  T('vidente', 'Vidente', 'comun', 300, 'Ves lo que viene… a veces.'),
  T('tahur', 'Tahúr del Abismo', 'raro', 700, 'Juega donde nadie más se atreve.'),
  T('hijoluna', 'Hijo de la Luna', 'raro', 800, 'La suerte te alumbra de noche.'),
  T('cartomante', 'Cartomante de Medianoche', 'raro', 900, 'Lee el futuro en cada mano repartida.'),
  T('alma', 'Alma en Prenda', 'raro', 1000, 'Lo apostó todo; la casa aún lo guarda.'),
  T('senor', 'Señor de los Arcanos', 'epico', 1800, 'Los veintidós arcanos te obedecen.'),
  T('destino', 'Portador del Destino', 'epico', 2200, 'Lleva la rueda en el bolsillo.'),
  T('conde', 'Conde de Ceniza', 'epico', 2600, 'Reina sobre lo que otros perdieron.'),
  T('nigromante', 'Nigromante del Tapete', 'epico', 0, 'Resucita manos muertas. Solo en el Sobre del Espejo.'),
  T('espejo', 'Reflejo sin Rostro', 'mitico', 0, 'En el espejo, nadie te devuelve la mirada. Solo en el Sobre del Espejo.'),
  T('ojo', 'El Ojo que Todo lo Ve', 'mitico', 0, 'Nada se le escapa a la mesa. Solo en el Sobre del Espejo.'),
];

export const COSMETICS_BY_ID = Object.fromEntries(COSMETICS.map((c) => [c.id, c]));
export const cosmeticsOfKind = (kind) => COSMETICS.filter((c) => c.kind === kind);

/** Sobre del Espejo: 3 objetos al azar de cualquier tipo; es la única fuente de los míticos y de los `price:0`. */
export const COSMETIC_PACK = {
  id: 'mirror', name: 'Sobre del Espejo', price: 600, slots: 3,
  odds: { comun: 0.6, raro: 0.29, epico: 0.09, mitico: 0.02 },
  desc: 'Tres reflejos del otro lado: marcos, retratos, fondos y títulos. Aquí, y solo aquí, viven los míticos.',
};

/** Polvo que se obtiene al repetir un cosmético que ya tienes. */
export const COSMETIC_DUPE_DUST = { comun: 20, raro: 50, epico: 120, mitico: 300 };
