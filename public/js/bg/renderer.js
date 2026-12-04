// Renderer WebGL del fondo: un solo quad, sin texturas. Se encarga de contexto, programa, uniforms y redimensionado.
import { VERT, FRAG } from './shader.js';

const UNIFORMS = ['uRes', 'uTime', 'uSpinT', 'uFlowT', 'uPix', 'uC0', 'uC1', 'uC2', 'uGold', 'uPulseC', 'uGoldAmt', 'uContrast', 'uIntensity', 'uZoom',
  'uSigil', 'uStars', 'uCenter', 'uSwirl', 'uPulse', 'uPulseR', 'uCrt', 'uFocus'];

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error('shader: ' + log);
  }
  return sh;
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ strict?: boolean, onLost?: () => void, onRestored?: () => void }} [opts]
 *   preserve: conserva el buffer (solo para capturas de pantalla en tests).
 *   strict: rechaza GL por software (failIfMajorPerformanceCaveat), para caer al fallback CSS en máquinas sin GPU.
 * @returns {null | { resize(w: number, h: number): void, draw(s: object): void, destroy(): void, readonly width: number, readonly height: number }}
 */
export function createRenderer(canvas, { strict = true, preserve = false, onLost, onRestored } = {}) {
  const attrs = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!preserve, failIfMajorPerformanceCaveat: strict };
  let gl = null;
  try { gl = canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs); } catch { gl = null; }
  if (!gl) return null;

  let prog = null, buf = null, loc = {}, dead = false;

  function build() {
    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, 'aPos');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(prog));
    gl.deleteShader(vs); gl.deleteShader(fs);
    gl.useProgram(prog);
    loc = {};
    for (const n of UNIFORMS) loc[n] = gl.getUniformLocation(prog, n);
    buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); // un triángulo que cubre la pantalla
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.DITHER);
  }
  try { build(); } catch (e) { console.warn('[bg] WebGL no disponible:', e.message); return null; }

  const onCtxLost = (e) => { e.preventDefault(); dead = true; onLost?.(); };
  const onCtxBack = () => {
    try { build(); dead = false; gl.viewport(0, 0, canvas.width, canvas.height); onRestored?.(); } catch (e) { console.warn('[bg]', e.message); onLost?.(); }
  };
  canvas.addEventListener('webglcontextlost', onCtxLost);
  canvas.addEventListener('webglcontextrestored', onCtxBack);

  return {
    get width() { return canvas.width; },
    get height() { return canvas.height; },
    resize(w, h) {
      w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      if (!dead) gl.viewport(0, 0, w, h);
    },
    /** s: { time, spinT, flowT, pix, crt, p (parámetros de escena), focus:[x,y], pulse, pulseR, pulseC } */
    draw(s) {
      if (dead || gl.isContextLost()) return;
      const p = s.p;
      gl.uniform2f(loc.uRes, canvas.width, canvas.height);
      gl.uniform1f(loc.uTime, s.time); gl.uniform1f(loc.uSpinT, s.spinT); gl.uniform1f(loc.uFlowT, s.flowT);
      gl.uniform1f(loc.uPix, s.pix); gl.uniform1f(loc.uCrt, s.crt);
      gl.uniform3fv(loc.uC0, p.c0); gl.uniform3fv(loc.uC1, p.c1); gl.uniform3fv(loc.uC2, p.c2); gl.uniform3fv(loc.uGold, p.gold);
      gl.uniform3fv(loc.uPulseC, s.pulseC);
      gl.uniform1f(loc.uGoldAmt, p.goldAmt); gl.uniform1f(loc.uContrast, p.contrast); gl.uniform1f(loc.uIntensity, p.intensity);
      gl.uniform1f(loc.uZoom, p.zoom); gl.uniform1f(loc.uSigil, p.sigil); gl.uniform1f(loc.uStars, p.stars);
      gl.uniform1f(loc.uCenter, p.center); gl.uniform1f(loc.uSwirl, p.swirl);
      gl.uniform1f(loc.uPulse, s.pulse); gl.uniform1f(loc.uPulseR, s.pulseR);
      gl.uniform2f(loc.uFocus, s.focus[0], s.focus[1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy() {
      canvas.removeEventListener('webglcontextlost', onCtxLost);
      canvas.removeEventListener('webglcontextrestored', onCtxBack);
      try { if (!gl.isContextLost()) { gl.deleteBuffer(buf); gl.deleteProgram(prog); gl.getExtension('WEBGL_lose_context')?.loseContext(); } } catch { /* ya perdido */ }
      dead = true;
    },
  };
}
