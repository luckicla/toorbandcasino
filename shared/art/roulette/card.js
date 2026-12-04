// Ilustración de la tarjeta «Ruleta» de la pantalla Jugar: una rueda inclinada con la bola y un par de montones de fichas.
// Sin <text>: se puede usar como <img> (svgImageUrl) y queda cacheada. SVG determinista.
import { memoArt } from '../cache.js';
import { WHEEL_ORDER, colorOf } from '../../roulette.js';

const N = WHEEL_ORDER.length;
const f = (v) => Math.round(v * 100) / 100;

function wedge(cx, cy, r0, r1, a0, a1) {
  const p = (r, a) => [f(cx + r * Math.sin(a)), f(cy - r * Math.cos(a))];
  const [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
  return `M${x0} ${y0}A${r1} ${r1} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 0 0 ${x3} ${y3}Z`;
}
const FILL = { red: '#a8283b', black: '#1a1224', green: '#17805a' };

function chipSVG(x, y, c1, c2, n = 1) {
  let out = '';
  for (let i = 0; i < n; i++) {
    const yy = y - i * 5;
    out += `<g transform="translate(${x} ${yy})"><ellipse cx="0" cy="3" rx="19" ry="8" fill="#000" opacity=".4"/><path d="M-19 0v4a19 8 0 0 0 38 0V0z" fill="${c2}"/><ellipse cx="0" cy="0" rx="19" ry="8" fill="${c1}"/><ellipse cx="0" cy="0" rx="19" ry="8" fill="none" stroke="#f3e6c4" stroke-width="3" stroke-dasharray="5 6"/><ellipse cx="0" cy="0" rx="11" ry="4.6" fill="${c2}" stroke="#e8c56d" stroke-width="1" opacity=".95"/></g>`;
  }
  return out;
}

export const rouletteCardSVG = memoArt(() => {
  const cx = 110, cy = 76, R = 72, tilt = 0.56;
  let wedges = '';
  for (let i = 0; i < N; i++) {
    const a0 = ((i - 0.5) / N) * Math.PI * 2, a1 = ((i + 0.5) / N) * Math.PI * 2;
    wedges += `<path d="${wedge(0, 0, R * 0.52, R * 0.76, a0, a1)}" fill="${FILL[colorOf(WHEEL_ORDER[i])]}" stroke="#e8c56d" stroke-width=".7"/>`;
  }
  const dots = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return `<circle cx="${f(R * 0.88 * Math.sin(a))}" cy="${f(-R * 0.88 * Math.cos(a))}" r="1.3" fill="#e8c56d" opacity=".5"/>`; }).join('');
  const ball = { x: f(R * 0.64 * Math.sin(2.3)), y: f(-R * 0.64 * Math.cos(2.3)) };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 170" width="220" height="170" role="img" aria-label="Ruleta">
<defs>
<radialGradient id="rcBowl" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#4a2552"/><stop offset=".6" stop-color="#25122c"/><stop offset="1" stop-color="#0c0610"/></radialGradient>
<radialGradient id="rcCone" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#6a3d78"/><stop offset="1" stop-color="#150a1a"/></radialGradient>
<radialGradient id="rcHub" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#fff3c0"/><stop offset=".5" stop-color="#e8c56d"/><stop offset="1" stop-color="#8a6a2a"/></radialGradient>
<radialGradient id="rcBall" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#e9dfc6"/><stop offset="1" stop-color="#8d826c"/></radialGradient>
</defs>
<ellipse cx="${cx}" cy="${cy + 18}" rx="${R + 4}" ry="${R * tilt + 4}" fill="#000" opacity=".45"/>
<path d="M${cx - R} ${cy}v14a${R} ${R * tilt} 0 0 0 ${R * 2} 0v-14z" fill="#2b1431"/>
<g transform="translate(${cx} ${cy}) scale(1 ${tilt})">
<circle r="${R}" fill="url(#rcBowl)" stroke="#e8c56d" stroke-width="1.6"/>
<circle r="${f(R * 0.93)}" fill="none" stroke="#b8913f" stroke-width=".8"/>
${dots}
<circle r="${f(R * 0.78)}" fill="#05030a" stroke="#b8913f" stroke-width="1"/>
${wedges}
<circle r="${f(R * 0.52)}" fill="url(#rcCone)" stroke="#e8c56d" stroke-width="1.2"/>
<circle r="${f(R * 0.34)}" fill="none" stroke="#b8913f" stroke-width=".8"/>
<g stroke="#e8c56d" stroke-width="2.2" stroke-linecap="round"><path d="M0 0L${f(R * 0.3)} ${f(-R * 0.1)}M0 0L${f(-R * 0.1)} ${f(R * 0.3)}M0 0L${f(-R * 0.3)} ${f(R * 0.1)}M0 0L${f(R * 0.1)} ${f(-R * 0.3)}"/></g>
<circle r="${f(R * 0.11)}" fill="url(#rcHub)" stroke="#3b2a0a" stroke-width=".8"/>
</g>
<ellipse cx="${f(cx + ball.x)}" cy="${f(cy + ball.y * tilt + 2)}" rx="6" ry="3" fill="#000" opacity=".4"/>
<circle cx="${f(cx + ball.x)}" cy="${f(cy + ball.y * tilt - 3)}" r="5" fill="url(#rcBall)"/>
${chipSVG(30, 148, '#7a3fc0', '#3a1c66', 3)}
${chipSVG(186, 150, '#c42b38', '#5c0f1a', 2)}
${chipSVG(166, 160, '#1f9a6b', '#0b3d2b', 1)}
</svg>`;
}, { key: () => 'card' });
