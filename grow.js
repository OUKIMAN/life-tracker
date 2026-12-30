// The Grow screen: every habit has a picture that grows with its streak. One miss costs a life, two in a row start it again. Pure drawing and counting, no network.
export const LOOKS = { tree: 'Tree', jar: 'Water jar', moon: 'Moon', tower: 'Tower', stars: 'Star drawing', meadow: 'Meadow', rocket: 'Rocket', mountain: 'Mountain' };
const ORDER = ['moon', 'jar', 'tower', 'stars', 'tree', 'meadow', 'rocket', 'mountain'];
export const lookOf = (h, chosen = {}) => LOOKS[chosen[h.opt]] ? chosen[h.opt] : ORDER[(h.slot - 1) % ORDER.length];

/** The first picture takes 21 days, the next 45, then 66 each. */
export const SIZES = [21, 45, 66], GYM_SIZES = [12, 24, 36];
export function growth(total, sizes = SIZES) {
  let left = Math.max(0, total | 0), full = 0, of = sizes[0];
  while (left >= of) { left -= of; full++; of = sizes[Math.min(full, sizes.length - 1)]; }
  return { n: left, of, full, p: left / of };
}

/**
 * The streak of a habit, by the rule of the Sheet ("Never miss twice"): a missed day keeps the number and costs a life, a second one in a row makes it zero, a day done gives the life back.
 * log: 1 done, 0 missed, - not due. Its last day is still open, so it can only add. known: the Sheet's own number, for a streak longer than the log.
 * n: days in a row. last: one life left. saved: the last day done came right after a miss. lost: how long the streak was that ended with the latest miss. full: pictures finished, in every streak so far.
 */
export function streakOf(log, known = 0) {
  let n = 0, miss = 0, lost = 0, full = 0, saved = false, whole = true;
  for (let i = 0; i < log.length; i++) {
    if (log[i] === '1') { saved = miss === 1 && n > 0; n++; miss = 0; lost = 0; }
    else if (log[i] === '0' && i < log.length - 1) { miss++; saved = false; if (miss === 2) { full += growth(n).full; lost = n; n = 0; whole = false; } else if (miss > 2) lost = 0; }
  }
  if (whole && log.length > 370) n = Math.max(n, known);
  return { n, last: miss === 1 && n > 0, saved: saved && log.endsWith('1'), lost, full: full + growth(n).full };
}
/** What the card says while one life is left: another line every day, and not the same one on every card. */
const LINES = ['Don\'t waste it lol.', 'You tripped, you didn\'t fall. Get up.', 'Win today and the streak is safe.', 'Boss level today. You got this.', 'Yesterday is gone. Today still counts.', 'Future you is watching. Go.', 'All that work. Protect it today.'];
export const lifeLine = i => LINES[i % LINES.length];

const rnd = (i, s = 1) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
const f = x => Math.round(x * 10) / 10, GOLD = 2.399963;
const times = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const last = (i, n) => i === n - 1 ? ' class="gnew"' : '';
const hill = c => `<path d="M0 132Q50 118 104 126T200 122V150H0Z" fill="${c}"/>`;
const night = s => times(22, i => `<circle cx="${f(rnd(i, s) * 200)}" cy="${f(rnd(i, s + 1) * 100)}" r="${f(.4 + rnd(i, s + 2) * .7)}" fill="#fff" opacity="${f(.25 + rnd(i, s + 3) * .5)}"/>`);

const DRAW = {
  tree({ n, of, p }) {
    const h = 10 + 46 * Math.sqrt(p), top = 126 - h, R = 40, w = 2 + 5 * p, at = i => { const a = i * GOLD, r = R * Math.sqrt((i + .5) / of); return [100 + Math.cos(a) * r * 1.25, top - 4 - 12 * p + Math.sin(a) * r * .85]; };
    const g = ['#34d399', '#10b981', '#6ee7b7', '#a3e635', '#22c55e'], size = of > 50 ? 6 : of > 30 ? 6.8 : 8.6;
    const twig = i => { const [x, y] = at(i); return `<path d="M100 ${f(top + 8)}Q${f((x + 100) / 2)} ${f(top - 2)} ${f(x)} ${f(y)}"/>`; };
    return hill('#1c3b34') + `<ellipse cx="100" cy="127" rx="${f(14 + 26 * p)}" ry="4" fill="#0e211d"/>` +
      (n ? `<path d="M${f(100 - w)} 127Q${f(100 - w * .4)} ${f(top + h * .5)} ${f(100 - w * .35)} ${f(top)}H${f(100 + w * .35)}Q${f(100 + w * .4)} ${f(top + h * .5)} ${f(100 + w)} 127Z" fill="#a0744f"/><g fill="none" stroke="#a0744f" stroke-width="1.4" stroke-linecap="round">${times(Math.min(n, 14), i => twig(i * Math.max(1, Math.floor(n / 14))))}</g>`
        : '<path d="M100 126V118M100 120q-7-1-8-7 7 0 8 7M100 119q6-2 7-8-7 1-7 8" fill="#6ee7b7" stroke="#6ee7b7" stroke-width="1.4"/>') +
      `<g>${times(n, i => { const [x, y] = at(i); return `<g transform="translate(${f(x)} ${f(y)}) rotate(${Math.round(rnd(i, 4) * 360)})"><path${last(i, n)} d="M0 ${-size}Q${f(size * .8)} 0 0 ${size}Q${f(-size * .8)} 0 0 ${-size}Z" fill="${g[Math.floor(rnd(i, 7) * 5)]}"/></g>`; })}</g>`;
  },
  jar({ n, of, p }, id) {
    const y = 130 - 98 * p, fish = (x, yy, c, s) => `<g class="gfish" transform="translate(${x} ${yy})"><path d="M-7 0Q0-6 8 0Q0 6-7 0L-12-4V4Z" fill="${c}" transform="scale(${s})"/></g>`;
    return `<defs><clipPath id="${id}c"><path d="M66 24H134V34Q148 40 148 56V122Q148 134 136 134H64Q52 134 52 122V56Q52 40 66 34Z"/></clipPath><linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#67e8f9"/><stop offset="1" stop-color="#3b82f6"/></linearGradient></defs>
      <ellipse cx="100" cy="137" rx="58" ry="5" fill="#0a1524"/><g clip-path="url(#${id}c)"><rect x="50" y="20" width="100" height="116" fill="#ffffff" opacity=".05"/>
      ${n ? `<g class="gwave"><path d="M0 ${f(y)}q12.500-5 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0V140H0Z" fill="url(#${id}w)" opacity=".9"/></g>` : ''}
      ${times(n, i => { const yy = 128 - (rnd(i, 3) * .9 + .02) * (128 - y); return `<circle${last(i, n)} cx="${f(58 + rnd(i, 2) * 84)}" cy="${f(yy)}" r="${f(1 + rnd(i, 5) * 1.8)}" fill="#e0fbff" opacity=".55"/>`; })}
      ${p > .28 ? fish(82, 118, '#fbbf24', 1) : ''}${p > .55 ? fish(122, 98, '#f472b6', .8) : ''}${p > .8 ? fish(88, 72, '#a3e635', .9) : ''}</g>
      <path d="M66 24H134V34Q148 40 148 56V122Q148 134 136 134H64Q52 134 52 122V56Q52 40 66 34Z" fill="none" stroke="#dbeafe" stroke-opacity=".55" stroke-width="2.500"/><path d="M62 58V104" stroke="#fff" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/><rect x="63" y="17" width="74" height="9" rx="4" fill="#c08457"/>`;
  },
  moon({ n, of, p }) {
    const r = 46, x = 100, y = 72, rx = f(Math.abs(1 - 2 * p) * r);
    return night(11) + `<circle cx="${x}" cy="${y}" r="${r}" fill="#2a2850"/>` + (n ? `<path d="M${x} ${y - r}A${r} ${r} 0 0 1 ${x} ${y + r}A${rx} ${r} 0 0 ${p < .5 ? 0 : 1} ${x} ${y - r}Z" fill="#fde68a" class="gglow"/>` : '') +
      `<g fill="#000" opacity=".1"><circle cx="118" cy="56" r="8"/><circle cx="126" cy="82" r="5"/><circle cx="104" cy="94" r="7"/><circle cx="82" cy="62" r="6"/><circle cx="76" cy="86" r="4"/></g>` + hill('#191735') +
      `<g>${times(n, i => { const a = -Math.PI * .98 + i * Math.PI * .96 / (of - 1); return `<circle${last(i, n)} cx="${f(x + Math.cos(a) * 64)}" cy="${f(y + 6 + Math.sin(a) * 62)}" r="1.6" fill="#fde68a"/>`; })}</g>`;
  },
  tower({ n, of }) {
    const cols = of > 50 ? 6 : 5, rows = Math.ceil(of / cols), h = 104 / rows, up = Math.max(1, Math.ceil(n / cols)), w = 62, x0 = 100 - w / 2, base = 130, top = base - up * h, cw = w / cols;
    const back = [[8, 40], [30, 58], [48, 34], [140, 50], [160, 66], [180, 38]].map(([x, t]) => `<rect x="${x}" y="${132 - t}" width="18" height="${t}" fill="#1d1b38"/>`).join('');
    return night(23) + back + `<rect x="0" y="130" width="200" height="20" fill="#12101f"/><rect x="${f(x0 - 3)}" y="${f(top - 4)}" width="${w + 6}" height="${f(base - top + 4)}" rx="3" fill="#4c4687"/><rect x="${f(x0 - 5)}" y="${f(top - 6)}" width="${w + 10}" height="4" rx="2" fill="#7c74c9"/><path d="M100 ${f(top - 6)}V${f(top - 18)}" stroke="#7c74c9" stroke-width="2"/><circle cx="100" cy="${f(top - 19)}" r="2.2" fill="#fb7185" class="gblink"/>` +
      times(up * cols, i => { const on = i < n, r = Math.floor(i / cols); return `<rect${on ? last(i, n) : ''} x="${f(x0 + (i % cols) * cw + cw * .2)}" y="${f(base - (r + 1) * h + h * .22)}" width="${f(cw * .6)}" height="${f(h * .56)}" rx="1.2" fill="${on ? (rnd(i, 2) > .3 ? '#fde047' : '#fdba74') : '#2d2958'}"/>`; });
  },
  stars({ n, of, full }) {
    const shape = [t => [16 * Math.sin(t) ** 3 * 3.3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 3.3], t => { const k = t * 5 / Math.PI, a = Math.floor(k), z = k - a, r = i => i % 2 ? 24 : 56, q = i => [Math.sin(i * Math.PI / 5) * r(i), -Math.cos(i * Math.PI / 5) * r(i)], [A, B] = [q(a), q(a + 1)]; return [A[0] + (B[0] - A[0]) * z, A[1] + (B[1] - A[1]) * z]; }, t => [76 * Math.cos(t) / (1 + Math.sin(t) ** 2), 76 * Math.sin(t) * Math.cos(t) / (1 + Math.sin(t) ** 2)]][full % 3];
    const P = Array.from({ length: of }, (_, i) => { const [x, y] = shape(i / of * 2 * Math.PI); return [f(100 + x), f(74 + y)]; });
    return night(37) + times(of, i => i < n ? '' : `<circle cx="${P[i][0]}" cy="${P[i][1]}" r="1.1" fill="#fff" opacity=".16"/>`) + (n > 1 ? `<path d="M${P.slice(0, n).map(q => q.join(' ')).join('L')}" fill="none" stroke="#c4b5fd" stroke-width="1.300" stroke-linejoin="round" opacity=".8"/>` : '') +
      times(n, i => `<circle${last(i, n)} cx="${P[i][0]}" cy="${P[i][1]}" r="${i === n - 1 ? 3.4 : 2.3}" fill="${i === n - 1 ? '#fff' : '#ddd6fe'}"/>`) + hill('#191735');
  },
  meadow({ n, of }) {
    const C = ['#f472b6', '#fbbf24', '#a78bfa', '#fb7185', '#f5f3ff', '#60a5fa'], list = Array.from({ length: n }, (_, i) => ({ i, x: 12 + ((i * .618034) % 1) * 176, y: 100 + rnd(i, 9) * 40 })).sort((a, b) => a.y - b.y), s = of > 50 ? .85 : of > 30 ? 1 : 1.25;
    return '<circle cx="158" cy="34" r="15" fill="#fde68a" class="gglow"/><g fill="#fff" opacity=".12"><ellipse cx="52" cy="36" rx="22" ry="7"/><ellipse cx="66" cy="31" rx="14" ry="7"/></g><path d="M0 88Q46 70 98 84T200 78V150H0Z" fill="#1f5a45"/><path d="M0 104Q60 92 120 102T200 98V150H0Z" fill="#246b50"/>' +
      times(34, i => `<path d="M${f(rnd(i, 3) * 200)} ${f(108 + rnd(i, 4) * 38)}l1-6" stroke="#4ade80" stroke-opacity=".4"/>`) +
      list.map(({ i, x, y }) => { const c = C[Math.floor(rnd(i, 6) * 6)]; return `<g transform="translate(${f(x)} ${f(y)}) scale(${s})"><g${last(i, n)}><path d="M0 0Q1-7 0-13" stroke="#86efac" stroke-width="1.400" fill="none"/><g fill="${c}"><circle cx="0" cy="-17" r="2.900"/><circle cx="3.600" cy="-14.300" r="2.900"/><circle cx="2.300" cy="-10" r="2.900"/><circle cx="-2.300" cy="-10" r="2.900"/><circle cx="-3.600" cy="-14.300" r="2.900"/></g><circle cx="0" cy="-13.200" r="2.200" fill="#fef3c7"/></g></g>`; }).join('');
  },
  rocket({ n, of }) {
    const at = t => [22 + 128 * t + 10 * Math.sin(t * 6), 126 - 100 * t ** .9], [x, y] = at(n / of), [a, b] = at(Math.min(1, n / of + .02)), deg = Math.round(Math.atan2(b - y, a - x) * 180 / Math.PI + 90);
    return night(51) + '<circle cx="168" cy="26" r="17" fill="#f9a8d4"/><ellipse cx="168" cy="26" rx="28" ry="6" fill="none" stroke="#fbcfe8" stroke-width="2" transform="rotate(-18 168 26)"/><path d="M-10 150Q40 108 110 150Z" fill="#2563eb"/><path d="M8 141Q30 122 56 133Q44 146 22 146Z" fill="#22c55e" opacity=".7"/>' +
      times(of, i => { const [u, v] = at((i + 1) / of); return i < n - 1 ? `<circle cx="${f(u)}" cy="${f(v)}" r="1.800" fill="#fdba74"/>` : i >= n ? `<circle cx="${f(u)}" cy="${f(v)}" r="1" fill="#fff" opacity=".18"/>` : ''; }) +
      `<g transform="translate(${f(x)} ${f(y)}) rotate(${n ? deg : 0})"><g${n ? ' class="gnew"' : ''}><path d="M-3 9Q0 20 3 9Z" fill="#fbbf24" class="gblink"/><path d="M-6 4L-9 11L-4 9ZM6 4L9 11L4 9Z" fill="#a78bfa"/><path d="M0-14Q7-5 5 9H-5Q-7-5 0-14Z" fill="#f5f3ff"/><circle cx="0" cy="-3" r="2.600" fill="#38bdf8"/></g></g>`;
  },
  mountain({ n, of }) {
    const L = [[18, 134], [86, 122], [58, 102], [118, 88], [82, 70], [122, 56], [104, 34]], seg = L.slice(1).map((q, i) => Math.hypot(q[0] - L[i][0], q[1] - L[i][1])), all = seg.reduce((a, b) => a + b);
    const at = t => { let d = t * all, i = 0; while (i < seg.length - 1 && d > seg[i]) d -= seg[i++]; const z = Math.min(1, d / seg[i]); return [L[i][0] + (L[i + 1][0] - L[i][0]) * z, L[i][1] + (L[i + 1][1] - L[i][1]) * z]; }, [x, y] = at(n / of);
    return night(67) + '<path d="M96 150L160 58L214 150Z" fill="#2b2850"/><path d="M-12 150L104 30L188 150Z" fill="#4b4585"/><path d="M104 30L84 51L95 57L103 49L112 60L121 54Z" fill="#f5f3ff"/>' +
      times(of, i => { const [u, v] = at((i + 1) / of); return `<circle${i === n - 1 ? ' class="gnew"' : ''} cx="${f(u)}" cy="${f(v)}" r="${i < n ? 2.4 : 1.4}" fill="${i < n ? '#fbbf24' : '#fff'}" opacity="${i < n ? 1 : .28}"/>`; }) +
      `<path d="M104 32V16l13 5-13 5" fill="#fb7185" stroke="#f5f3ff" stroke-width="1.500"/><g transform="translate(${f(x)} ${f(y)})"><path d="M0-3V-10M0-3L-3 3M0-3L3 3M0-8L5-5" stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none"/><circle cx="0" cy="-13.500" r="3" fill="#fff"/></g>`;
  }
};
/** g from growth(). id keeps the colour definitions of two pictures on one page apart. */
export const scene = (look, g, id, label = '') => `<svg class="gscene ${look}" viewBox="0 0 200 150" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${DRAW[look](g, 'gs' + id)}</svg>`;
/** A finished picture, small, for the shelf. */
export const finished = (look, i, id, sizes = SIZES) => { const of = sizes[Math.min(i, sizes.length - 1)]; return scene(look, { n: of, of, p: 1, full: i }, id + 'f' + i); };
export const UNIT = { tree: ['leaf', 'leaves'], jar: ['drop', 'drops'], moon: ['sliver of light', 'slivers of light'], tower: ['window', 'windows'], stars: ['star', 'stars'], meadow: ['flower', 'flowers'], rocket: ['step', 'steps'], mountain: ['step', 'steps'] };

/** Rated days before a real link of one mood point shows in most cases. */
export const CLEAR = 84;
/**
 * What goes with your better days. Mood only: ten days on each side, a gap of 0.4 or more, and that gap over 3.3 times its own uncertainty (Welch's t).
 * On days where nothing is linked this stays quiet, as long as it is asked once a month and not every day: more looks find more luck.
 */
export function insights(days, facts, need = 10) {
  const out = [], sum = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return [m, a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1) / a.length]; };
  for (const x of facts) {
    const on = [], off = [];
    for (const k in days) { const v = days[k].mood, t = x.on(k); if (v && t != null) (t ? on : off).push(v); }
    if (on.length < need || off.length < need) continue;
    const [a, va] = sum(on), [b, vb] = sum(off), gap = Math.abs(a - b);
    if (gap >= .4 && gap > 3.3 * Math.sqrt(va + vb)) out.push({ word: 'Mood', name: x.name, a, b, n: on.length + off.length });
  }
  return out.sort((x, y) => Math.abs(y.a - y.b) - Math.abs(x.a - x.b)).slice(0, 3);
}
