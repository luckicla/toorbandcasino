// Tipografías (Cinzel, Alegreya, IM Fell). La hoja de Google es de terceros: como <link> en el <head> bloquea el primer pintado
// (≥2 viajes de red). Insertada desde JS no bloquea; con `display=swap` el texto sale ya en la fuente de reserva y se cambia al llegar.
// (La CSP no permite onload en línea, por eso va en un módulo.)
const l = document.createElement('link');
l.rel = 'stylesheet';
l.href = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500;600;700;900&family=Alegreya:ital,wght@0,400;0,500;0,700;1,400;1,500&family=IM+Fell+English:ital@0;1&family=IM+Fell+English+SC&display=swap';
document.head.append(l);
