// Montaje perezoso: construye una pieza pesada (arte SVG, caja 3D…) cuando se acerca a la pantalla.
// El resultado final es idéntico: solo se retrasa lo que aún no se ve. Un único IntersectionObserver compartido
// y una cola que reparte el trabajo en fotogramas (≈6 ms de presupuesto por fotograma) para no crear tareas largas.
//
//   const off = whenVisible(el, () => el.append(pesado()), { margin: '500px 400px' });   // off() cancela
//
// Sin IntersectionObserver (o en Node) llama a fn al momento. Si el elemento está dentro de un contenedor
// `hidden`/display:none, no se construye hasta que se muestre.

const hasIO = typeof IntersectionObserver !== 'undefined' && typeof window !== 'undefined';
const observers = new Map();     // margin -> { io, jobs: Map<Element, fn> }
const queue = [];
let pumping = false;
const BUDGET_MS = 6;

function pump() {
  pumping = false;
  const t0 = performance.now();
  while (queue.length) {
    const job = queue.shift();
    if (job.dead) continue;
    try { job.fn(); } catch (e) { console.error('[lazy]', e); }
    if (performance.now() - t0 > BUDGET_MS) break;
  }
  if (queue.length) { pumping = true; requestAnimationFrame(pump); }
}
function enqueue(job) {
  queue.push(job);
  if (!pumping) { pumping = true; requestAnimationFrame(pump); }
}

function observerFor(margin) {
  let o = observers.get(margin);
  if (o) return o;
  o = { jobs: new Map(), io: null };
  o.io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      const job = o.jobs.get(en.target);
      if (!job) continue;
      o.jobs.delete(en.target); o.io.unobserve(en.target);
      enqueue(job);
    }
  }, { rootMargin: margin });
  observers.set(margin, o);
  return o;
}

/** Ejecuta fn cuando `el` entra (con margen) en el área visible. Devuelve un cancelador. */
export function whenVisible(el, fn, { margin = '500px 400px' } = {}) {
  if (!hasIO || !el) { fn(); return () => {}; }
  const o = observerFor(margin);
  const job = { fn, dead: false };
  o.jobs.set(el, job);
  o.io.observe(el);
  return () => { job.dead = true; if (o.jobs.get(el) === job) { o.jobs.delete(el); o.io.unobserve(el); } };
}
