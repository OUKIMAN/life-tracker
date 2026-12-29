// The Money screen: adds up the entries of the Money Tracker and draws them. Rules and pictures only. What a tap does is in app.js.
import { parse, addDays, nice } from './logic.js';
import { ICONS } from './icons.js';
import { oasis } from './scene.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const cent = n => Math.round(n * 100) / 100, sum = a => cent(a.reduce((n, x) => n + x, 0));
/** 1 130 for totals, 15,5 for a single entry. The same way of writing as in the Sheet. */
export const mad = (n, exact) => (exact ? cent(n) : Math.round(n)).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
/** What was typed as an amount, or 0. Both 12,5 and 12.5 are fine; 1.200 could mean two things, so it is not taken. */
export const amount = t => { const s = String(t).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'); return /^(\d{1,7})(\.\d{0,2})?$|^\.\d{1,2}$/.test(s) ? cent(+s) : 0; };
const alike = (x, e) => ['k', 'w', 'c', 'n', 'm'].every((f, i) => x[f].trim() === String(e[[0, 1, 3, 4, 5][i]] ?? '').trim()) && Math.abs(x.a - e[2]) < .005;
/** An entry the way the Sheet's row reads. */
export const cells = x => [x.k, x.w, x.a, x.c, x.n, x.m];

/** The saved copy with every waiting expense on top. r: its row. id: not confirmed yet. */
export function entries(m, ops) {
  const list = (m?.rows || []).map(([r, k, w, a, c, n, x]) => ({ r, k, w, a, c, n, m: x }));
  for (const o of ops) {
    if (o.type === 'spend') list.push({ id: o.id, k: o.k, w: o.w || o.c, a: o.a, c: o.c, n: o.n, m: o.m });
    else if (o.type === 'unspend') {
      let i = o.of ? list.findIndex(x => x.id === o.of) : list.findIndex(x => x.r === o.r && alike(x, o.e));
      if (i < 0 && o.of) i = list.findLastIndex(x => alike(x, o.e));      // confirmed meanwhile: it has a row now
      if (i >= 0) list.splice(i, 1);
    }
  }
  return list;
}
/** Month T is in. Big purchases (the Setup tab says from how much) stand apart, as they do on the Dashboard. */
export function month(m, list, T) {
  const mine = list.filter(x => x.k.slice(0, 7) === T.slice(0, 7) && x.a && !m.inc.includes(x.c.trim())), of = (c, big) => sum(mine.filter(x => x.c.trim() === c && x.a >= m.big === big).map(x => x.a));
  const names = m.cats.map(c => c[0]), other = [...new Set(mine.map(x => x.c.trim()))].filter(c => !names.includes(c)).map(c => [c, 0]);
  const cats = [...m.cats, ...other].map(([c, b]) => { const s = of(c, false); return { c, b, s, big: of(c, true), p: b ? s / b : 0, look: !b ? '' : s > b ? 'over' : s >= b * .8 ? 'near' : '' }; }).filter(x => x.b || x.s || x.big);
  const budget = sum(m.cats.map(c => c[1])), spent = sum(cats.map(x => x.s)), d = parse(T), days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate();
  return { cats, budget, spent, left: cent(budget - spent), big: sum(cats.map(x => x.big)), days };
}
/** The categories used most come first to hand, in the order of the Sheet so they keep their place. The rest is behind More. */
export function handy(m, open, chosen, n = 8) {
  const top = new Set([...m.cats].sort((a, b) => b[2] - a[2]).slice(0, n).map(c => c[0]));
  return m.cats.map(c => c[0]).filter(c => open || top.has(c) || c === chosen);
}

/* ---------- pictures ---------- */
/** The picture of a category, found by the words in its name, English or French. The names themselves are the Sheet's. */
const KINDS = [[/insur|assur|vehic|véhic/, 'shield-check', 2], [/hous|rent|loyer|maison/, 'house', 6], [/grocer|supermarch|épicerie/, 'shopping-basket', 7], [/eat|caf[eé]|restau|food|meal/, 'coffee', 6], [/transport|fuel|taxi|essence/, 'fuel', 2], [/phone|internet|mobile/, 'smartphone', 1], [/subscri|software|abonn/, 'repeat', 5], [/health|pharm|sant[eé]/, 'heart-pulse', 4], [/care|beaut|coiff/, 'scissors', 3], [/cloth|shoe|v[eê]tement/, 'shirt', 5], [/gym|sport/, 'dumbbell', 1], [/going out|friend|leisure|sortie|loisir/, 'popcorn', 4], [/tech|gadget/, 'headphones', 2], [/educ|licen|formation/, 'graduation-cap', 3], [/famil|gift|cadeau/, 'gift', 4], [/travel|trip|voyage/, 'plane', 1]];
export const pic = (c, inn) => { const [, n, t] = inn ? [0, 'banknote', 7] : KINDS.find(([w]) => w.test(String(c).toLowerCase())) || [0, 'shapes', 5]; return `<i class="pic t${t}"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg></i>`; };
const bar = (p, look) => `<div class="bar ${look}"><i data-p="${Math.min(100, Math.round(p * 1000) / 10)}"></i></div>`;
/** The distance to the budget as the rounded numbers beside it show it, unless that would say 0. */
const apart = x => { const n = Math.abs(Math.round(x.s) - x.b); return n ? mad(n) : mad(Math.abs(x.s - x.b), true); };
/** Widths are set from here: the page allows no styles inside its text. */
export const fill = el => el.querySelectorAll('[data-p]').forEach(i => { i.style.width = i.dataset.p + '%'; });
export function numbers(s, m, T) {
  const name = parse(T).toLocaleDateString('en-GB', { month: 'long' }), over = s.left < 0, p = s.budget ? s.spent / s.budget : 0, left = apart({ s: s.spent, b: s.budget });   // spent and left always make the budget
  const d = parse(T).getDate();
  return `${oasis({ left: s.budget ? s.left / s.budget : null, look: over ? 'over' : p >= .8 ? 'near' : '', day: d, days: d + s.days })}<div class="lbl over"><span>Money in ${name}</span><span>${s.days ? `${s.days} day${s.days === 1 ? '' : 's'} to go` : 'last day'}</span></div>
    <div class="two-n"><div><b>${mad(s.spent)}</b><span>spent${s.budget ? ` of ${mad(s.budget)}` : ''} MAD</span></div>${s.budget ? `<div class="${over ? 'red' : ''}"><b>${left}</b><span>${over ? 'over budget' : s.days ? `left, ${mad(s.left / s.days)} a day` : 'left'}</span></div>` : ''}</div>
    ${s.budget ? bar(p, over ? 'over' : p >= .8 ? 'near' : '') : ''}${s.big ? `<p class="bigs"><span>Big purchases, from ${mad(m.big)} MAD</span><b>${mad(s.big)}</b></p>` : ''}${m.why ? `<p class="why">${esc(m.why)} You see the last copy.</p>` : ''}`;
}
export function bars(s) {
  return `<div class="lbl"><span>By category</span><span>spent / budget</span></div>` + (s.cats.length ? s.cats.map(x => `<div class="cat ${x.look}">${pic(x.c)}<div class="cat-t"><span>${esc(x.c || 'No category')}</span><b>${mad(x.s)}${x.b ? `<small> / ${mad(x.b)}</small>` : ''}</b></div>${x.b ? bar(x.p, x.look) : ''}${
    x.look || x.big ? `<small>${[x.look === 'over' ? `${apart(x)} over` : x.look === 'near' ? x.b - x.s ? `${apart(x)} left` : 'Budget used up' : '', x.big ? `plus ${mad(x.big)} in big purchases` : ''].filter(Boolean).join(', ')}</small>` : ''}</div>`).join('') : '<p>Your categories and budgets are in the Setup tab of your Money Tracker.</p>');
}
/** gone: the entry that was just taken back. It stays in its place, so nothing slides under the finger and it can return. */
export function latest(list, m, gone, T) {
  const five = list.slice(-5).reverse(), day = k => !k ? 'no date' : k === T ? 'today' : k === addDays(T, -1) ? 'yesterday' : nice(k), inn = x => m.inc.includes(x.c.trim());
  const row = (x, btn, off) => `<div class="ent${off ? ' off' : ''}">${pic(x.c, inn(x))}<div><b>${esc(x.w || x.c || 'No name')}</b><small>${off ? 'Removed' : [x.w && x.c !== x.w ? esc(x.c) : '', day(x.k)].filter(Boolean).join(', ')}</small></div><span class="${inn(x) ? 'in' : ''}">${inn(x) ? '+' : ''}${mad(x.a, true)}</span>${btn}</div>`;
  return `<div class="lbl"><span>Last entries</span></div>` + (gone ? row(gone, '<button data-back>Put back</button>', true) : '') + (five.length || gone ? five.slice(0, gone ? 4 : 5).map((x, i) => row(x, i || gone || !x.k || !(x.a > 0) ? '' : '<button data-un>Undo</button>')).join('') : '<p>Nothing yet. Your first expense shows up here.</p>') +
    `<p class="links">${m.url ? `<a href="${esc(m.url)}" target="_blank" rel="noopener">Money Tracker</a>` : ''}${m.form ? `<a href="${esc(m.form)}" target="_blank" rel="noopener">Salary or other date: form</a>` : ''}</p>`;
}
