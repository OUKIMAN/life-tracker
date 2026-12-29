// The pictures the app lives in: an oasis for Money, a mountain for Gym, and one sky for all, with the light of the real hour. Drawings only, no data is kept here.
import { keyOf } from './logic.js';
import { moon } from './evening.js';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const r1 = n => Math.round(n * 10) / 10;

/** The light at d: which sky, and how far the sun is on its way (0 rise, 1 set). Days are as long as in the north of Africa: 10 hours in December, 14 in June. */
export function light(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60, n = (d - new Date(d.getFullYear(), 0, 0)) / 864e5, half = 6.08 + 1.08 * Math.cos(2 * Math.PI * (n - 172) / 365), rise = 12.6 - half, set = 12.6 + half;
  return { sky: h < rise - .8 || h > set + .8 ? 'night' : h < rise + 1 ? 'dawn' : h < set - 1.2 ? 'day' : 'dusk', t: (h - rise) / (set - rise), k: keyOf(d) };
}

/* ---------- parts ---------- */
const STARS = Array.from({ length: 34 }, (_, i) => { const f = n => Math.abs(Math.sin(i * n + 1.3) * 43758.5) % 1; return `<circle cx="${r1(f(12.9) * 400)}" cy="${r1(f(78.2) * 78 + 3)}" r="${r1(.5 + f(3.7) * .7)}"/>`; }).join('');
const heaven = (L, mx, my) => L.sky === 'night' ? `<g class="sts">${STARS}</g><g transform="translate(${mx} ${my})">${moon(L.k, 11)}</g>`
  : `<g class="sun" transform="translate(${r1(400 * (.1 + .8 * Math.min(1, Math.max(0, L.t))))} ${r1(76 - 38 * Math.sin(Math.PI * Math.min(1, Math.max(0, L.t))))})"><circle class="h2" r="26"/><circle class="h1" r="17"/><circle class="s" r="10.5"/></g>`;
const cloud = (x, y, s, c) => `<g class="cl ${c}"><path transform="translate(${x} ${y}) scale(${s})" d="M4 14a6 6 0 0 1 1-12 9 9 0 0 1 16-1 7 7 0 0 1 11 3 5.500 5.500 0 0 1 1 10z"/></g>`;
const ATLAS = '<path class="atlas" d="M0 92V66L22 54 40 64 74 36 98 56 116 46 150 72 176 58 196 68 232 40 262 62 280 52 316 74 344 56 372 68 400 50V92z"/><path class="snow" d="M74 36l-13 11 6 2 5-3 5 5 5-3 6 1zM232 40l-12 9 6 2 5-3 5 4 5-2 4 1zM22 54l-7 4 5 2 4-2 5 2zM400 50l-9 6 4 1 5-2z"/>';
const ridge = x => 87 + 4.500 * Math.sin(x / 58 + 1) + 2 * Math.sin(x / 21), DUNE = 'M0 160V' + r1(ridge(0)) + Array.from({ length: 40 }, (_, i) => `L${i * 10 + 10} ${r1(ridge(i * 10 + 10))}`).join('') + 'V160z';
const frond = 'M0 0C7-11 21-13 32-1 21-6 10-5 0 0z';
const palm = (x, y, s, lean) => `<g transform="translate(${x} ${y}) scale(${s})"><path class="trunk" d="M-1.800 1Q${lean * .25} -22 ${lean - 1} -44L${lean + 1} -44Q${lean * .25 + 4} -22 2.600 1z"/><g transform="translate(${lean} -44)"><g class="sway">${[[1, 34], [-1, 34], [1, 6], [-1, 6], [1, -26], [-1, -26], [1, -58]].map(([f, a], i) => `<path class="leaf${i % 2 ? ' d' : ''}" transform="scale(${f} 1) rotate(${a}) scale(${i > 3 ? .86 : 1})" d="${frond}"/>`).join('')}<circle class="nut" cx="-2" cy="2" r="2"/><circle class="nut" cx="2" cy="2.500" r="2"/></g></g></g>`;
const KASBAH = '<g transform="translate(28 91)"><path class="wall" d="M0 0v-25h2v-3h2v3h2v-3h2v3h2v9h2v-3h3v3h3v-3h3v3h3v-3h3v3h3v-9h2v-3h2v3h2v-3h2v3h2V0z"/><path class="shade" d="M34 0v-25h2v-3h2v3h2V0z"/><path class="door" d="M17 0v-6a3 3 0 0 1 6 0v6z"/><g class="wi"><rect x="4" y="-20" width="2" height="4"/><rect x="34" y="-20" width="2" height="4"/><rect x="13" y="-11" width="2" height="3"/><rect x="25" y="-11" width="2" height="3"/></g></g>';
const CAMEL = 'M3 15V9.500Q2 7 4 6 7 5.500 9.500 2.500 12 5.500 14 6.200 15.500 6.500 16.300 5L18 1.200Q18.800 .3 20.300 .8L22.400 2 22 3 19.800 2.900 18.300 7.500Q17.500 9.800 15.800 10.200L15.600 15H14.600L14 10.600Q9 11.500 5.600 10.400L5 15H4z';
const camel = (x, s) => `<path class="camel" transform="translate(${r1(x)} ${r1(ridge(x + 9) - 14.500 * s)}) scale(${s})" d="${CAMEL}"/>`;

const frame = (cls, L, body) => `<svg class="sc ${cls}" data-sky="${L.sky}" viewBox="0 14 400 136" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${body}</svg>`;

/* ---------- Money: the water is what is left ---------- */
/** left: 0 to 1, or null without a budget. look: near, over. day of days: how far the caravan is through the month. */
export function oasis({ left, look, day, days }, L = light()) {
  const x = 12 + (day - 1) / Math.max(1, days - 1) * 318;
  return frame('oasis ' + look, L, `${heaven(L, 246, 46)}${cloud(150, 58, .7, 'a1')}${cloud(232, 50, .85, 'a2')}${ATLAS}<path class="dune" d="${DUNE}"/>${KASBAH}<g class="way">${camel(x, .8)}${camel(x + 21, .92)}</g>
    <defs><clipPath id="pool"><path d="M112 107C130 107 134 143 166 144L246 144C280 143 284 107 304 107z"/></clipPath></defs>
    <path class="ground" d="M0 160V108Q50 101 112 106C130 107 134 143 166 144L246 144C280 143 284 107 304 106Q350 99 400 107V160z"/>
    <path class="bed" d="M112 106C130 107 134 143 166 144L246 144C280 143 284 107 304 106z"/><path class="crack" d="M176 143l5-6-3-5 6-4M204 143l-3-7 5-4-2-6M232 143l3-6-5-4 3-5M190 136l8-1M212 135l9 1"/>
    <g clip-path="url(#pool)"><g class="water" data-lv="${left == null ? .7 : r1(Math.max(0, Math.min(1, left)) * 100) / 100}"><path class="w1" d="M60 111q12-4 24 0t24 0 24 0 24 0 24 0 24 0 24 0 24 0 24 0 24 0 24 0 24 0V160H60z"/><path class="w2" d="M36 114q12 4 24 0t24 0 24 0 24 0 24 0 24 0 24 0 24 0 24 0 24 0 24 0 24 0 24 0V160H36z"/><path class="glint" d="M176 121h22M206 127h30M168 132h14"/></g></g>
    <path class="rim" d="M0 108Q50 101 112 106C130 107 134 143 166 144L246 144C280 143 284 107 304 106Q350 99 400 107"/>
    ${palm(96, 107, 1, -9)}${palm(116, 109, .72, 9)}${palm(318, 107, 1.05, 10)}<g class="reed"><path d="M128 113q-2-8-6-11M130 114q0-8 1-13M132 117q3-7 6-9M286 113q2-8 6-11M289 111q0-7-2-12"/></g>`);
}

/* ---------- Gym: every session is a camp higher ---------- */
const TRAIL = [[52, 138], [118, 126], [150, 112], [196, 104], [178, 88], [222, 76], [208, 62], [236, 48], [232, 38]].map(([x, y]) => [x, r1(150 - (150 - y) * .87)]);
const legs = TRAIL.slice(1).map((p, i) => Math.hypot(p[0] - TRAIL[i][0], p[1] - TRAIL[i][1])), whole = legs.reduce((a, b) => a + b, 0);
/** The place on the trail after the share f of it. */
export function along(f) { let d = Math.max(0, Math.min(1, f)) * whole; for (let i = 0; i < legs.length; i++) { if (d <= legs[i] || i === legs.length - 1) { const q = Math.min(1, d / legs[i]), [a, b] = [TRAIL[i], TRAIL[i + 1]]; return [r1(a[0] + (b[0] - a[0]) * q), r1(a[1] + (b[1] - a[1]) * q)]; } d -= legs[i]; } }
export function peak({ done, goal }, L = light()) {
  const [x, y] = along(done / goal), top = done >= goal, tent = (i) => { const [a, b] = along(i / goal); return i === goal ? '' : `<g class="tent${i <= done ? ' on' : ''}" transform="translate(${a} ${b})"><circle class="glow" r="11" cy="-3"/><path d="M-7 1L0-9 7 1z"/><path class="slit" d="M-2 1L0-5 2 1z"/></g>`; };
  const step = TRAIL.map((p, i) => (i ? 'L' : 'M') + p.join(' ')).join('');
  return frame('peak' + (top ? ' won' : ''), L, `${heaven(L, 118, 48)}${cloud(318, 54, .8, 'a1')}${cloud(28, 58, .7, 'a2')}<path class="atlas" d="M0 118L46 74 84 104 128 66 170 108 290 104 330 62 372 96 400 78V160H0z"/>
    <g transform="translate(0 19.5) scale(1 .87)"><path class="mt" d="M70 160L150 92 176 84 206 50 232 36 256 58 278 84 306 100 352 160z"/><path class="mtd" d="M232 36L256 58 278 84 306 100 352 150H262L250 118 262 96 240 76 246 56z"/><path class="snow" d="M232 36L206 50 194 64 206 62 214 70 224 60 234 72 243 64 252 72 262 66 256 58z"/></g>
    <path class="ground" d="M0 160V140Q60 128 130 137T270 138 400 132V160z"/><path class="trail" d="${step}"/><path class="trail done" pathLength="100" data-tr="${r1(Math.min(1, done / goal) * 100)}" d="${step}"/>
    ${Array.from({ length: Math.min(goal, 9) }, (_, i) => tent(i + 1)).join('')}
    <g class="flag" transform="translate(232 ${TRAIL.at(-1)[1]})"><path class="pole" d="M0 0V-22"/><path class="cloth" d="M0-22Q7-26 13-21T24-20Q18-15 13-14T0-12z"/></g>
    <g class="hiker" data-x="${x}" data-y="${y}"><g class="body"><g class="hop"><circle cx="0" cy="-15" r="3"/><path class="pack" d="M-5.500-11.500h3.500v7h-3.500z"/><path class="bd" d="M0-12V-5.500L-3 0M0-5.500L3.200 0M0-10.500L4.500-7.500"/><path class="stick" d="M4.800-10L6 0"/></g></g></g>
    ${done > goal ? Array.from({ length: Math.min(4, done - goal) }, (_, i) => `<path class="extra" transform="translate(${276 + i * 15} ${34 - i % 2 * 8})" d="M0-5L1.300-1.300 5 0 1.300 1.300 0 5-1.300 1.300-5 0-1.300-1.300z"/>`).join('') : ''}`);
}
/** Places and levels are set from here: the page allows no styles inside its text. Then everything glides to its new place. */
export function pose(el) {
  for (const w of el.querySelectorAll('[data-lv]')) w.style.transform = `translateY(${r1((1 - w.dataset.lv) * 34)}px)`;
  for (const w of el.querySelectorAll('[data-x]')) w.style.transform = `translate(${w.dataset.x}px,${w.dataset.y}px)`;
  for (const w of el.querySelectorAll('[data-tr]')) w.style.strokeDashoffset = 100 - w.dataset.tr;
}

/** A strip of the same sky for the top of a card. at: another hour, for tomorrow. */
export function band(L = light()) {
  const w = Math.min(1, Math.max(0, L.t));
  return `<svg class="sc band" data-sky="${L.sky}" aria-hidden="true">${L.sky === 'night' ? `<svg viewBox="0 0 400 90" preserveAspectRatio="xMidYMin slice"><g class="sts">${STARS}</g></svg><svg x="86%" y="38%">${moon(L.k, 11)}</svg>` : `<svg x="${r1(12 + 76 * w)}%" y="${r1(68 - 34 * Math.sin(Math.PI * w))}%"><g class="sun"><circle class="h2" r="24"/><circle class="h1" r="16"/><circle class="s" r="10"/></g></svg>`}<svg viewBox="0 40 400 60" preserveAspectRatio="none" y="38%" height="63%">${ATLAS.replace(/<path class="snow".*$/, '')}<path class="dune" d="M0 100V84Q60 74 130 82T280 80 400 74V100z"/><path class="ground" d="M0 100V93Q90 82 190 91T400 86V100z"/></svg></svg>`;
}
export const dawn = () => { const d = new Date(); d.setHours(7, 45, 0, 0); return { ...light(d), sky: 'dawn', t: .06 }; };

/* ---------- movement ---------- */
const mid = (el, q) => { const r = (q && el.querySelector(q) || el).getBoundingClientRect(); return r.width ? [r.left + r.width / 2, Math.max(-10, Math.min(innerHeight + 10, r.top + r.height / 2))] : null; };
function dot(cls, x, y, frames, o) { const i = document.createElement('i'); i.className = cls; i.setAttribute('aria-hidden', 'true'); i.style.left = x + 'px'; i.style.top = y + 'px'; document.body.appendChild(i); const a = i.animate(frames, { fill: 'both', ...o }); a.onfinish = a.oncancel = () => i.remove(); return a; }
/** A drop of water from one place to another, with a splash where it lands. */
export function drop(from, to) {
  if (still() || !from || !to) return; const a = mid(...from), b = mid(...to); if (!a || !b) return;
  const [x, y] = [b[0] - a[0], b[1] - a[1]], top = Math.min(0, y) - 46;
  dot('fx-drop', a[0], a[1], [{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: `translate(-50%,-50%) translate(${x * .35}px,${top}px) scale(1.15)`, opacity: 1, offset: .38, easing: 'cubic-bezier(.5,0,.9,.5)' }, { transform: `translate(-50%,-50%) translate(${x}px,${y}px) scale(.7)`, opacity: 1 }], { duration: 620, easing: 'cubic-bezier(.1,.6,.4,1)' })
    .finished.then(() => { splash(b[0], b[1]); }, () => {});
}
export function splash(x, y) {
  if (still()) return;
  for (const [d, s] of [[0, 1], [110, 1.7]]) dot('fx-ring', x, y, [{ transform: 'translate(-50%,-50%) scale(.2)', opacity: .9 }, { transform: `translate(-50%,-50%) scale(${s})`, opacity: 0 }], { duration: 620, delay: d, easing: 'ease-out' });
  for (let i = 0; i < 5; i++) { const w = (i - 2) * 9, h = 16 + (i % 2) * 9; dot('fx-bit', x, y, [{ transform: 'translate(-50%,-50%)', opacity: 1 }, { transform: `translate(${w * .6}px,${-h}px)`, offset: .45, easing: 'ease-in' }, { transform: `translate(${w}px,4px) scale(.5)`, opacity: 0 }], { duration: 480, easing: 'ease-out' }); }
}
/** Small sparks around what was just done. */
export function burst(el, q) {
  if (still() || !el) return; const p = mid(el, q); if (!p) return;
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + .3, r = 20 + (i % 2) * 9; dot('fx-star s' + i % 3, p[0], p[1], [{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(-50%,-50%) translate(${r1(Math.cos(a) * r)}px,${r1(Math.sin(a) * r)}px) scale(.2)`, opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.1,.7,.3,1)' }); }
}
/** A number that changed slides in: from below when it grew, from above when it shrank. The text itself is right at once. */
export function rolled(el, up) { if (!still()) el.animate([{ transform: `translateY(${up ? 42 : -42}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.9,.2,1)' }); }
