// The evening card. From 8 PM it shows what is still missing of the day, takes unfinished tasks along, asks for tomorrow's first one, and closes the day. Until 5 AM it still serves the evening before.
// Rules and pictures only. What a tap does is in app.js.
import { hmOf, addDays, dow, keyOf, parse, emptyDay, sameTask } from './logic.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), some = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const dayName = k => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][dow(k)];
/** The day whose evening it is, or '' in between. */
export const eveningOf = (d = new Date()) => d.getHours() >= 20 ? keyOf(d) : d.getHours() < 5 ? addDays(keyOf(d), -1) : '';
const due = (on, k) => on === 'Workdays' ? dow(k) < 5 : on === 'Weekends' ? dow(k) > 4 : true;      // same rule as the Days tab

/** Everything the card says about the evening of day E. v: what Today shows, waiting changes included. full: glasses of water a day. */
export function night(v, E, full = 8) {
  const N = addDays(E, 1), empty = emptyDay(), of = k => { const d = { ...empty, water: 0, sleep: null, mood: 0, energy: 0, line: '', todos: [], ...v.days[k] }; return { ...d, top: empty.top.map((x, i) => ({ ...x, ...d.top[i] })) }; };
  const d = of(E), n = of(N), last = of(addDays(E, -1)), first = n.top[0].t.trim();
  const habits = (v.habits || []).map(h => { const at = h.prev ? addDays(E, -1) : E, form = h.f.includes(at); return { ...h, id: 'h:' + h.h, at, form, done: form || h.t.includes(at) }; }).filter(h => due(h.on, h.at));
  const tasks = [...d.top.map((x, i) => ({ ...x, id: 'top' + i, i })), ...d.todos.filter(x => x.id).map(x => ({ ...x, id: 'todo' + x.id, x: x.id }))].filter(x => x.t.trim()).map(x => ({ ...x, moved: !x.done && [...n.top, ...n.todos].some(y => sameTask(y.t, x.t)) }));
  const open = tasks.filter(x => !x.done && !x.moved), trained = v.sessions.some(s => s[0] === E) || v.home.includes(E);
  // one star each: [its name, its colour, how bright]. The ones a day can do without come last, so they never move the others
  const stars = [...habits.map(h => [h.id, 'a', +h.done]), ['well', 'b', +d.well], ['water', 'b', Math.min(1, d.water / full)], ['sleep', 'b', +(d.sleep != null)], ['mood', 'c', +!!d.mood], ['energy', 'c', +!!d.energy], ['line', 'c', +!!d.line.trim()], ['first', 'y', +!!first],
    ...(trained ? [['gym', 'b', 1]] : []), ...(tasks.length ? [['tasks', 'y', +!open.length]] : [])].map(([id, tint, lit]) => ({ id, tint, lit }));
  const need = new Set([...stars.filter(s => s.lit < 1 && s.id !== 'tasks').map(s => s.id), ...open.map(x => x.id)]);
  return { E, N, d, n, habits, tasks, stars, need, full, first, lit: stars.filter(s => s.lit).length, closed: d.closed || 0, chain: d.closed || (last.closed || 0) + 1, slept: d.sleep ?? last.sleep ?? 7.5 };
}

/* ---------- the sky: the same on every device, another one each day ---------- */
const dice = k => { let s = +k.replace(/-/g, ''); return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
/** Where the first n stars of a day stand, in % of the sky. A star keeps its place when another one is added. The corner of the moon stays free. */
export function places(k, n) {
  const R = dice(k), out = [];
  while (out.length < n) for (let gap = 52; ; gap *= .97) { const x = 5 + R() * 90, y = 11 + R() * 72; if (!(x > 73 && y < 62) && out.every(p => Math.hypot((p[0] - x) * 3.4, p[1] - y) > gap)) { out.push([x, y]); break; } }
  return out;
}
/** The shortest net that ties the stars together, in the order a pen would draw it. */
export function net(P) {
  const inn = P.length ? [P.reduce((a, p, i) => p[0] < P[a][0] ? i : a, 0)] : [], out = [], far = (a, b) => Math.hypot((P[a][0] - P[b][0]) * 3.4, P[a][1] - P[b][1]);
  while (inn.length < P.length) { let best = null; for (const a of inn) P.forEach((_, b) => { if (!inn.includes(b) && (!best || far(a, b) < far(...best))) best = [a, b]; }); inn.push(best[1]); out.push(best); }
  return out;
}
/** The moon on the evening of day k: 0 new, .5 full. Counted with the mean month, so it can be half a day off. */
export const moonAge = k => { const d = parse(k); return ((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 21) - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 / 29.530588853) % 1; };
export function moon(k, r) {
  const p = moonAge(k), f = (1 - Math.cos(2 * Math.PI * p)) / 2, rx = (r * Math.abs(1 - 2 * f)).toFixed(2);   // f: the part that is lit. On the right while it grows, seen from the north
  return `<g class="moon"><circle class="mg" r="${r * 1.9}"/><circle class="md" r="${r}"/><path transform="scale(${p < .5 ? 1 : -1} 1)" d="M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${rx} ${r} 0 0 ${f > .5 ? 1 : 0} 0 ${-r}z"/>${f > .8 ? `<circle class="mc" cx="${-r * .3}" cy="${-r * .25}" r="${r * .2}"/><circle class="mc" cx="${r * .3}" cy="${r * .12}" r="${r * .27}"/><circle class="mc" cx="${-r * .18}" cy="${r * .5}" r="${r * .14}"/>` : ''}</g>`;
}
const STAR = 'M0-7C.7-1.9 1.9-.7 7 0 1.9.7.7 1.9 0 7-.7 1.9-1.9.7-7 0-1.9-.7-.7-1.9 0-7z', pc = n => n.toFixed(1) + '%';
const dust = (R, n) => Array.from({ length: n }, () => `<circle class="du" cx="${pc(R() * 100)}" cy="${pc(R() * 92)}" r="${(.4 + R() * .55).toFixed(2)}"/>`).join('');
/** size: how big a star is drawn. lines: tie the lit ones together. r: the moon. */
export function sky(m, { size = 1, lines = false, r = 11 } = {}) {
  const P = places(m.E, m.stars.length), R = dice(m.E.split('-').reverse().join('')), on = m.stars.map((s, i) => i).filter(i => m.stars[i].lit), tie = lines ? net(on.map(i => P[i])).map(([a, b]) => [on[a], on[b]]) : [], nth = [...new Set([...tie.flat(), ...on])];
  return `<svg class="sky" aria-hidden="true">${dust(R, 34)}<g>${tie.map(([a, b], i) => `<line class="ln n${i}" x1="${pc(P[a][0])}" y1="${pc(P[a][1])}" x2="${pc(P[b][0])}" y2="${pc(P[b][1])}"/>`).join('')}</g>` +
    m.stars.map((s, i) => `<svg class="st ${s.tint}${s.lit ? ' on n' + nth.indexOf(i) : ''}" x="${pc(P[i][0])}" y="${pc(P[i][1])}"><g transform="scale(${(size * (s.lit ? .62 + .38 * s.lit : 1) * (.85 + (i * 7 % 5) * .09)).toFixed(2)})"><g class="g"><circle class="ha" r="9"/><circle class="hb" r="4.5"/><path d="${STAR}"/><circle class="c" r="1.6"/></g></g></svg>`).join('') +
    `<svg x="89%" y="30%">${moon(m.E, r)}</svg></svg>`;
}
const HILLS = '<svg class="hills" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true"><path class="far" d="M0 40V20Q70 4 150 15T300 13 400 5V40z"/><path d="M0 40V31Q90 16 190 27T400 21V40z"/></svg>';

/* ---------- the card ---------- */
const FACES = ['😞', '😕', '😐', '🙂', '😄'], FIVE = [1, 2, 3, 4, 5];
const GLASS = '<svg viewBox="0 0 24 30" aria-hidden="true"><path class="wa" d="M4.7 11h14.6l-1.5 14.3a2 2 0 0 1-2 1.7H8.2a2 2 0 0 1-2-1.7z"/><path class="gl" d="M3 3h18l-2.3 22.3A3 3 0 0 1 15.7 28H8.3a3 3 0 0 1-3-2.7z"/></svg>';
const said = m => [m.lit ? some(m.lit, 'star') : 'A quiet sky', ...(m.closed > 1 ? [`${m.closed} evenings in a row`] : [])];
/** One thing of the day to tap on or off. The habits card uses it too. */
export const chip = (name, done, attr, tint, note = '', lock = false) => `<button class="e-chip ${tint}${done ? ' on' : ''}" ${attr} aria-pressed="${done}" ${lock ? 'disabled' : ''}><svg viewBox="-8 -8 16 16" aria-hidden="true"><path d="${STAR}"/></svg><span>${esc(name)}${note ? `<small>${note}</small>` : ''}</span></button>`;
/** ui: { ids: rows that stay although they are answered, open: the closed card was opened again }. */
export function card(m, ui) {
  const day = dayName(m.E), next = dayName(m.N), all = m.closed && ui.open, show = id => all || m.need.has(id) || ui.ids.has(id), { d } = m;
  if (m.closed && !ui.open) return `<button class="e-fold" data-e="open" aria-expanded="false">${sky(m, { size: .8, lines: true, r: 9 })}${HILLS}<span><b>${day} is closed</b><small>${said(m).join(', ')}</small></span></button>`;
  const chips = [...m.habits.filter(h => show(h.id)).map(h => chip(h.n, h.done, `data-e="tick" data-h="${esc(h.h)}"`, 'a', h.form ? 'sent with the form' : h.prev ? 'last night' : '', h.form)), ...(show('well') ? [chip('Ate clean', d.well, 'data-e="well"', 'b')] : [])];
  const row = (name, note, control) => `<div class="e-row" role="group" aria-label="${name}"><span>${name}<small>${note}</small></span>${control}</div>`;
  const five = (id, name, cell) => !show(id) ? '' : row(name, d[id] ? `${d[id]} of 5` : '', `<div class="e-five ${id}${d[id] ? ' set' : ''}">${FIVE.map(i => `<button class="${d[id] === i ? 'on' : ''}${i <= d[id] ? ' in' : ''}" data-e="${id}" data-v="${i}" aria-label="${name} ${i} of 5" aria-pressed="${d[id] === i}">${cell(i)}</button>`).join('')}</div>`);
  const rows = (show('water') ? row('Water', `${d.water} of ${m.full}`, `<div class="e-cups">${Array.from({ length: Math.max(m.full, d.water) }, (_, i) => `<button class="${i < d.water ? 'on' : ''}" data-e="water" data-v="${i + 1}" aria-label="${i ? i + 1 + ' glasses' : '1 glass'}" aria-pressed="${i < d.water}">${GLASS}</button>`).join('')}</div>`) : '') +
    (show('sleep') ? row('Sleep', 'last night', `<div class="e-step${d.sleep == null ? ' ask' : ''}"><button data-e="sleep" data-v="-0.5" aria-label="Half an hour less">−</button><label class="hm"><input type="text" data-e="sleep" inputmode="numeric" value="${hmOf(d.sleep)[0]}" placeholder="Hours" aria-label="Hours slept" autocomplete="off" enterkeyhint="done"><i>h</i></label><label class="hm"><input type="text" data-e="sleep" inputmode="numeric" value="${hmOf(d.sleep)[1]}" placeholder="Min" aria-label="and minutes" autocomplete="off" enterkeyhint="done"><i>min</i></label><button data-e="sleep" data-v="0.5" aria-label="Half an hour more">+</button></div>`) : '') +
    five('mood', 'Mood', i => FACES[i - 1]) + five('energy', 'Energy', i => `<i class="b${i}"></i>`);
  const line = show('line') ? `<input type="text" class="e-text e-line" data-e="line" maxlength="200" value="${esc(d.line)}" placeholder="One line about ${day}" aria-label="One line about ${day}" enterkeyhint="done" autocomplete="off">` : '';
  const list = m.tasks.filter(x => show(x.id)), seen = list.slice(0, 6);
  return `<div class="e-sky">${sky(m, { lines: all })}${HILLS}</div><div class="e-in"><div class="e-head"><h2>${all ? day + ' is closed' : 'Close your ' + day}</h2><b role="img" aria-label="${m.lit} of ${m.stars.length} stars">${m.lit}<small>/${m.stars.length}</small></b></div><p>${all ? said(m).join(', ') + '. You can still change anything.' : m.lit === m.stars.length ? 'Every star is lit.' : 'Each answer lights a star. Skip what you like.'}</p><div class="e-grid${rows && (line || chips.length) ? ' two' : ''}">` +
    (chips.length ? `<div class="e-chips" role="group" aria-label="Done on ${day}">${chips.join('')}</div>` : '') + (rows ? `<div class="e-rows">${rows}</div>` : '') + line +
    (seen.length ? `<div class="e-tasks" role="group" aria-label="Not finished"><h3>Not finished</h3>${seen.map(x => `<div class="e-task${x.done ? ' done' : ''}"><input type="checkbox" class="chk" data-e="done" data-id="${esc(x.id)}" ${x.done ? 'checked' : ''} aria-label="${esc(x.t)} done"><span>${esc(x.t)}</span><button data-e="move" data-id="${esc(x.id)}" aria-pressed="${x.moved}" ${x.done ? 'disabled' : ''}>${x.moved ? `On ${next} ✓` : `To ${next}`}</button></div>`).join('')}${list.length > seen.length ? `<p>${list.length - seen.length} more on the Plan screen.</p>` : ''}</div>` : '') +
    (show('first') ? `<label class="e-first"><h3>First task for ${next}</h3><span class="fit" data-v="${esc(m.n.top[0].t)}"><textarea rows="1" class="e-text" data-e="first" maxlength="120" placeholder="One thing is enough" enterkeyhint="done" autocomplete="off">${esc(m.n.top[0].t)}</textarea></span></label>` : '') +
    `<button class="go" data-e="${all ? 'fold' : 'close'}">${all ? 'Done' : 'Close the day'}</button></div></div>`;
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** A spark flies from the answer to its star, and the star lights when it arrives. */
export function spark(from, star) {
  const to = star?.querySelector('.hb')?.getBoundingClientRect(), a = from.getBoundingClientRect(); if (still() || !to || !a.width || to.bottom < 0 || !from.animate) return;
  const s = document.createElement('i'), x = a.left + a.width / 2, y = a.top + a.height / 2, X = to.left + to.width / 2, Y = to.top + to.height / 2, at = (x, y, k) => ({ transform: `translate(${x}px,${y}px) scale(${k})` });
  s.className = 'spark ' + star.classList[1]; document.body.appendChild(s); star.querySelector('.g').getAnimations?.()[0]?.effect.updateTiming({ delay: 420 });   // not as a style: the next redraw would wipe it
 
  s.animate([{ ...at(x, y, .4), opacity: 0 }, { ...at(x + (X - x) * .2, y + (Y - y) * .45 - 10, 1.3), opacity: 1, offset: .4 }, at(X, Y, .7)], { duration: 460, easing: 'cubic-bezier(.45,.05,.4,1)' }).onfinish = () => s.remove();
}
/** The finish: night over the whole screen, the day's stars tied together, and what comes first tomorrow. A tap or a key ends it, and so do a few seconds. */
export function finish(m) {
  document.querySelector('.fin')?.remove();
  const w = document.createElement('div'), big = innerWidth > 899, end = () => { if (!w.isConnected || w.classList.contains('out')) return; removeEventListener('keydown', end); w.classList.add('out'); setTimeout(() => w.remove(), 450); };
  w.className = 'fin'; w.setAttribute('role', 'status');
  w.innerHTML = `<div class="fin-sky"><svg class="sky" aria-hidden="true">${dust(dice(m.E), big ? 150 : 70)}</svg><div>${sky(m, { size: big ? 2.4 : 1.6, lines: true, r: big ? 32 : 21 })}</div><i class="shoot"></i><i class="shoot"></i>${HILLS}</div><div class="fin-t"><b>${dayName(m.E)} is closed</b><span>${m.lit === m.stars.length ? 'A full sky' : said(m)[0]}${m.chain > 1 ? `, ${m.chain} evenings in a row` : ''}</span>${m.first ? `<p><small>First on ${dayName(m.N)}</small>${esc(m.first)}</p>` : ''}</div>`;
  w.addEventListener('click', end); addEventListener('keydown', end); document.body.appendChild(w); setTimeout(end, 5500);
}
