// Solo desarrollo: socket falso que emula al servidor con el controlador offline (prueba la ruta online).
import { createOfflineController } from './offline.js';

export function makeStubSocket(mode) {
  const handlers = new Map();
  let ctrl = null;
  const emit = (msg) => (handlers.get(msg.t) || new Set()).forEach((f) => f(msg));
  const log = [];
  const sock = {
    on(type, fn) { if (!handlers.has(type)) handlers.set(type, new Set()); handlers.get(type).add(fn); return () => handlers.get(type).delete(fn); },
    send(m) {
      log.push(m);
      if (m.t === 'join') {
        import(`../../shared/engine/${mode}.js`).then((engine) => {
          ctrl = createOfflineController({ mode, engine, botCount: 3, onView: (view) => emit({ t: 'state', view }), onEvents: (events) => emit({ t: 'events', events }) });
          ctrl.start();
        });
      } else if (m.t === 'act') {
        const r = ctrl?.act(m.action);
        if (r?.error) emit({ t: 'error', error: r.error });
      } else if (m.t === 'chat') {
        emit({ t: 'chat', from: 'Lluc', text: m.text, at: Date.now() });
        setTimeout(() => emit({ t: 'chat', from: 'Madame Umbra', text: 'Las cartas hablan…', at: Date.now() }), 700);
      } else if (m.t === 'leave') ctrl?.destroy();
    },
    log,
  };
  window.__sock = sock;
  return sock;
}
