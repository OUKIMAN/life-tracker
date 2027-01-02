import { hmOf, slept, TYPES, DOW, MONTHS, keyOf, parse, addDays, dow, monday, nice, emptyDay, byDay, weekCounts, streaks, MAIN, motivation, recap, greeting } from './logic.js';
import { ICONS } from './icons.js';
import { api, read, write, slot, isChange, queue, take, settle, bare, autoUpdate, withWaiting, leftovers, onLeave, Failed, asFault, refused, waitingSince, sendAgain, forget, later, keepMoney } from './net.js';
import { fit, morph, buzz, native, weekWin, pill, statusPanel, panelNow } from './ui.js';
import { eveningOf, night, card, chip, spark, finish } from './evening.js';
import { amount, mad, cells, entries, month, handy, numbers, bars, latest, fill, pic } from './money.js';
import { light, peak, pose, drop, burst, rolled } from './scene.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const put = (el, h) => { if (el._h !== h) { el._h = h; el.innerHTML = h; } };

/* ---------- saved on this device ----------
 * lt.conf   connection code         lt.snap   last copy of the Sheet
 * lt.last   what Undo takes back    lt.q.*    changes not confirmed by the Sheet yet, one key each,
 *                                   lt.e.*    so two open tabs can never overwrite each other's (e: the evening card's)
 *                                   lt.bad.*  changes the Sheet refused, with the reason */
let conf = read('lt.conf'), snap = read('lt.snap');
let sel = '', more = false, picked = '', confirmDel = '', shown = null, seq = 0;
const today = () => keyOf(new Date());
const view = () => withWaiting(snap, queue());
const unsent = () => queue().length + (+localStorage.getItem('lt.pwait') || 0);

function add(op) {
  const at = Date.now();
  op.id = String(at).padStart(14, '0') + '-' + String(++seq).padStart(5, '0') + '-' + Math.random().toString(36).slice(2, 8);
  if (op.type !== 'log' && op.type !== 'unlog') {
    op.at = at;   // still typing: only the newest value of a field needs sending
    if (!/^(cup|spend|unspend)$/.test(op.type)) for (const o of queue()) if (!o.tried && ['type', 'k', 'i', 'f', 'h', 'x', 't'].every(n => o[n] === op[n])) localStorage.removeItem(slot(o));   // each glass and each expense counts, of the rest only the last word
  }
  try { write(slot(op), op); return true; } catch { toast('This device is out of storage. That was not saved.'); return false; }
}

/* ---------- actions ---------- */
let lastTs = 0;
function log(t) {
  if (Date.now() - lastTs < 600) return;            // the second half of a double tap
  const k = sel || today();
  if ((byDay(view().sessions)[k] || []).includes(t)) { toast(`${t} is already logged for ${when(k)}.`); return; }
  const ts = lastTs = Math.max(Date.now(), lastTs + 1);
  add({ type: 'log', t, k, ts });
  write('lt.last', { t, k, ts });
  sel = ''; more = false; buzz(); render(); sync();
}
/** A workout at home, once a day. It is shown on its day but never counts towards the gym goal or the streak. */
function home(k, on) {
  if (Date.now() - lastTs < 600) return;
  lastTs = Date.now(); add({ type: 'home', k, v: on });
  if (on) write('lt.last', { home: true, k }); else if (read('lt.last')?.home) localStorage.removeItem('lt.last');
  sel = ''; more = false; buzz(); render(); toast(`${on ? 'Saved' : 'Removed'}: Home workout, ${when(k)}`); sync();
}
function unlog(s) {
  const waiting = queue().find(o => o.type === 'log' && o.ts === s.ts && o.t === s.t);
  if (waiting && !waiting.tried) localStorage.removeItem(slot(waiting));
  else add({ type: 'unlog', t: s.t, k: s.k, ts: s.ts });
  const l = read('lt.last');
  if (l && l.ts === s.ts && l.t === s.t) localStorage.removeItem('lt.last');
  buzz(); render(); toast(`Removed: ${s.t}, ${when(s.k)}`); sync();
}

/* ---------- money ---------- */
let cat = '', need = '', allCats = false, gone = null, lastM = 0;   // what is chosen for the next expense. gone: the entry just taken back
const DRAFT = 'lt.draft', keepDraft = () => { try { sessionStorage.setItem(DRAFT, JSON.stringify({ a: $('amt').value, w: $('what').value, cat, need })); } catch {} };
const twice = () => { if (Date.now() - lastM < 600) return true; lastM = Date.now(); return false; };   // the second half of a double tap
function addLabel() { const a = amount($('amt').value); $('addBtn').textContent = a ? `Add ${mad(a, true)} MAD` : 'Add'; $('addBtn').classList.toggle('dim', !a || !cat); }
function purse(T) {
  const m = snap.money, ok = !!m?.cats; for (const id of ['add', 'last', 'bars']) $(id).hidden = !ok;
  if (!ok) { morph($('money'), `<div class="lbl"><span>Money</span></div><p>${esc(m?.why || (fault ? 'Your Money Tracker shows up here once there is a connection.' : 'Reading your Money Tracker'))}</p>`); return; }
  const list = entries(m, queue()), s = month(m, list, T);
  morph($('money'), numbers(s, m, T)); morph($('bars'), bars(s)); fill($('money')); fill($('bars')); pose($('money')); roll(s, T); morph($('last'), latest(list, m, gone, T));
  morph($('cats'), handy(m, allCats, cat).map(c => `<button type="button" data-cat="${esc(c)}" class="${c === cat ? 'on' : ''}" aria-pressed="${c === cat}">${pic(c)}${esc(c)}</button>`).join('') + (m.cats.length > 8 ? `<button type="button" class="more" data-more aria-expanded="${allCats}">${allCats ? 'Fewer' : 'More'}</button>` : ''));
  morph($('nw'), ['Need', 'Want'].map(n => `<button type="button" data-nw="${n}" class="${n === need ? 'on' : ''}" aria-pressed="${n === need}">${n}</button>`).join(''));
  addLabel();
}
/** The two big numbers slide when they change, never when the app opens. */
let lastS = null;
function roll(s, T) { const [a, b] = $('money').querySelectorAll('.two-n b'), was = lastS; lastS = { a: a.textContent, n: s.spent, T: T.slice(0, 7) }; if (was && was.T === lastS.T && was.a !== lastS.a) { rolled(a, s.spent > was.n); if (b) rolled(b, s.spent < was.n); } }
const POOL = [$('money'), '.bed'], ENTRY = [$('last'), '.ent .pic'];
/** Where the money went: the new entry, or the message when the list is out of sight below. */
const paid = () => { const r = $('last').querySelector('.ent .pic')?.getBoundingClientRect(), bar = $('tabbar').getBoundingClientRect().top; return r && r.top >= 0 && r.bottom <= (bar > innerHeight / 2 ? bar : innerHeight) ? ENTRY : [$('toast')]; };
function spend() {
  if (Date.now() - lastM < 600) return;
  const a = amount($('amt').value), c = cat;
  if (!a) { toast($('amt').value.trim() ? 'That amount is not clear. Type it like 12,50.' : 'Type an amount first.'); $('amt').focus(); return; }
  if (!c) { toast('Pick a category first.'); return; }
  lastM = Date.now(); if (!add({ type: 'spend', k: today(), a, c, w: $('what').value.replace(/\s+/g, ' ').trim(), n: need, m: '' })) return;
  $('amt').value = $('what').value = cat = need = ''; allCats = false; gone = null; keepDraft(); document.activeElement?.blur?.();
  buzz(); render(); toast(`Added: ${mad(a, true)} MAD, ${c}`); drop(POOL, paid()); pop($('last').querySelector('.ent')); sync();
}
function takeBack() {
  const x = entries(snap.money, queue()).at(-1); if (!x || twice()) return;
  const waiting = x.id && queue().find(o => o.id === x.id);
  if (waiting && !waiting.tried) localStorage.removeItem(slot(waiting));
  else if (!add({ type: 'unspend', k: today(), e: cells(x), ...(x.id ? { of: x.id } : { r: x.r }) })) return;
  gone = x; buzz(); render(); drop(ENTRY, POOL); sync();
}
function putBack() {
  const x = gone; if (!x || twice()) return;
  if (!add({ type: 'spend', k: x.k, a: x.a, c: x.c, w: x.w, n: /^(Need|Want)$/.test(x.n) ? x.n : '', m: x.m })) return;
  gone = null; buzz(); render(); drop(POOL, paid()); sync();
}

/* ---------- habits, for today ---------- */
const glasses = () => full = full || read('lt.plan')?.settings?.waterTarget || 8;
function habits(v, T) {
  const hs = v.habits ? night(v, T, glasses()).habits.filter(h => h.is !== 'quit') : [], el = $('habits'); el.hidden = !hs.length;
  if (hs.length) morph(el, `<div class="lbl"><span>Habits</span><span>${hs.filter(h => h.done).length} of ${hs.length}</span></div><div class="e-chips" role="group" aria-label="Habits">${hs.map(h => chip(h.n, h.done, `data-hb="${esc(h.h)}"`, 'a', h.prev ? 'last night' : '', h.form)).join('')}</div>`);
}
function tickHabit(h) {
  const m = night(view(), today(), glasses()), x = m.habits.find(x => x.h === h); if (!x || x.form) return;
  if (x.is === 'water' && !x.prev && m.d.wTick) add({ type: 'set', k: m.E, f: 'wTick', v: false });   // from here on the hand decides, as on the evening card
  const on = !x.done; mark(x, on); buzz(); render(); if (on) burst([...$('habits').querySelectorAll('[data-hb]')].find(b => b.dataset.hb === h), 'svg'); sync();
}

/* ---------- Money and Gym: two screens in this page ---------- */
const place = () => location.hash === '#gym' ? 'gym' : 'home';
function show(to) { document.body.dataset.view = to; for (const a of document.querySelectorAll('#tabbar [data-view]')) a.dataset.view === to ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }
function go(to) { if (place() !== to) history.replaceState(null, '', to === 'gym' ? './#gym' : './'); show(to); scrollTo(0, 0); if (to === 'gym' && !$('year').hidden) toEnd(); }
addEventListener('hashchange', () => show(place()));
document.addEventListener('click', e => { const a = e.target.closest('#tabbar [data-view]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(a.dataset.view); });

/* ---------- the evening card ---------- */
let eve = { e: '', ids: new Set(), open: false }, full = 0, firstWas = '', from = null;   // e: the day it is for. ids: rows that were asked, so an answer never makes the next row jump under the finger. lit: the stars that were on. from: what was tapped
const tonight = () => night(view(), eve.e, full), uid = () => Math.random().toString(36).slice(2, 11), inText = () => /^(text|password|textarea)$/.test(document.activeElement?.type);
function evening(v) {
  const E = v.habits ? eveningOf() : '', el = $('eve'); evening.seen = eveningOf();
  if (E && el.hidden && inText()) return;             // it appears above what is being typed: not now
  el.hidden = !E; if (!E) { $('toEve').hidden = true; return; }
  if (eve.e !== E) eve = { e: E, ids: new Set(), open: false };
  const m = night(v, E, glasses()); $('toEve').hidden = !!m.closed; if (answered || fault) m.need.forEach(id => eve.ids.add(id));   // before the first answer the saved copy may be hours old
  el.classList.toggle('shut', !!m.closed && !eve.open); morph(el, card(m, eve));
  if (from && eve.lit) m.stars.forEach((s, i) => { if (s.lit && !eve.lit.includes(s.id)) spark(from, el.querySelectorAll('.e-sky .st')[i]); });
  eve.lit = m.stars.filter(s => s.lit).map(s => s.id); from = null;
}
const mark = (x, on) => add({ type: 'tick', h: x.h, k: x.at, on }), part = (f, v) => add({ type: 'set', k: eve.e, f, v }), carry = (x, on) => add({ type: 'carry', k: addDays(eve.e, 1), t: x.t, todo: x.x != null, on, g: uid() });
/** Tomorrow's first task was empty and is written now: that is what a habit of planning tomorrow asks for. */
function planned() { const m = tonight(), x = m.habits.find(x => x.is === 'plan' && !x.done); if (!firstWas && m.first && x) { eve.ids.add(x.id); mark(x, true); } firstWas = m.first; }
function eveTap(b) {
  if (inText()) document.activeElement.blur();        // an iPhone leaves the field open when a button is tapped. What was typed counts first
  const { e, v, h, id } = b.dataset, m = tonight(), { d } = m, water = m.habits.find(x => x.is === 'water' && !x.prev); from = b;
  if (e === 'open' || e === 'fold') { eve.open = e === 'open'; render(); if (!eve.open) $('eve').scrollIntoView({ block: 'nearest' }); return; }
  if (e === 'close') { part('closed', m.chain); buzz([12, 60, 12, 60, 24]); render(); finish(tonight()); scrollTo(0, 0); sync(); return; }
  if (e === 'tick') { const x = m.habits.find(x => x.h === h); if (x === water && d.wTick) part('wTick', false); mark(x, !x.done); eve.ids.add(x.id); }   // from here on the hand decides
  else if (e === 'well') add({ type: 'well', k: m.E, v: !d.well });
  else if (e === 'water') {
    const to = d.water === +v ? v - 1 : +v; add({ type: 'cup', k: m.E, n: to - d.water, g: uid() });
    if (water && d.water < full && to >= full && !water.done) { part('wTick', true); mark(water, true); eve.ids.add(water.id); }   // the last glass ticks the habit, and only such a tick goes away with a glass. The same as on Plan
    else if (d.water >= full && to < full && d.wTick) { part('wTick', false); if (!water?.form) mark(water, false); }
  }
  else if (e === 'sleep') part('sleep', Math.min(24, Math.max(0, Math.round((m.slept + +v) * 100) / 100)));
  else if (e === 'mood' || e === 'energy') part(e, d[e] === +v ? 0 : +v);
  else if (e === 'move') { const x = m.tasks.find(x => x.id === id); firstWas = m.first; carry(x, !x.moved); if (!x.moved) planned(); }
  eve.ids.add(id || e); buzz(); render(); sync();
}
const when = k => k === today() ? 'today' : k === addDays(today(), -1) ? 'yesterday' : nice(k);

/* ---------- sync ---------- */
let running = false, again = false, fails = 0, timer = 0, state = 'busy', flight = null, awake = Date.now();
let answered = 0;                                    // when the Sheet last replied: before that, "Saved" would be a guess
let fault = null, planFault = null;                   // why the last try failed: ours, and the planner changes we send for it
const KEY = new Failed('key'), trouble = () => state === 'off' ? fault : state === 'bad' ? KEY : planFault;
function status(s = state) {
  state = s; const f = trouble(), [word, dot] = pill(s === 'bad' ? s : f ? 'off' : s === 'busy' && answered ? 'ok' : s, unsent(), f, refused().length);
  $('sync').className = dot; $('syncT').textContent = word + (s === 'bad' ? '. Reconnect' : ''); panelNow();
}
const panel = () => statusPanel(() => ({ n: unsent(), since: waitingSince(), fault: trouble(), bad: refused() }), {
  now: async () => { fails = 0; await sync(); while (running) await new Promise(r => setTimeout(r, 100)); },
  again: async x => { const done = await sendAgain(x); render(); sync(); return done; },
  forget: async x => { const done = await forget(x); render(); return done; }
});
/** Only one tab talks to the Sheet at a time. */
async function sync() {
  if (!conf || !snap) return;
  if (running) {   // a mere check gives way to a change; a stuck request gives way after a few seconds
    again = true;
    if (flight && ((flight.check && queue().length) || Date.now() - flight.at > 8000)) { flight.yielded = true; flight.ctrl.abort(); }
    return;
  }
  running = true; again = false; clearTimeout(timer);
  try {
    if (navigator.locks) await navigator.locks.request('lt-sync', { ifAvailable: true }, async l => { if (l) await turn(); else again = true; });
    else await turn();
    fails = 0;
  } catch (e) { if (flight?.yielded) again = true; else { fails++; fault = asFault(e); status('off'); } }
  flight = null;
  running = false;
  if (state === 'bad') return;
  if (again && !fails) timer = setTimeout(sync, 150);
  else if (fails) timer = setTimeout(sync, Math.min(60000, 2000 * 2 ** Math.min(fails, 5)));   // never gives up
  else if (document.visibilityState === 'visible') timer = setTimeout(sync, Date.now() - awake < 180000 ? 10000 : 30000);
}
let took = '', purseShut = '';
const turn = async () => {
  await exchange(); if (state === 'bad') return;
  try { await leftovers(conf); planFault = null; } catch (e) { planFault = asFault(e); throw e; }
  if (purseShut) throw new Failed('sheet', purseShut);   // everything else is saved; the expense is tried again
  if (state === 'ok') { snap = read('lt.snap') || snap; render(); status(); }   // what was just sent is in the saved copy already
};
async function exchange() {
  if (!fault) status('busy');                        // after a failure its reason stays up until the Sheet answers, instead of a flash of "Saved"
  const ops = take(), t0 = Date.now(), ctrl = new AbortController();
  flight = { check: !ops.length, at: t0, ctrl };
  const r = await api(conf, ops.length ? { action: 'sync', ops: bare(ops) } : { action: 'load', money: 1 }, ops.length ? 25000 : 12000, ctrl);
  took = ((Date.now() - t0) / 1000).toFixed(1);
  if (r.error === 'key') { status('bad'); return; }
  if (!r.ok) throw new Failed('sheet', r.why);
  answered = Date.now(); fault = null;
  const { results = [], ...fresh } = r;
  if (!snap || fresh.now >= snap.now) { snap = keepMoney(fresh, snap); write('lt.snap', snap); }
  purseShut = later(results) || '';
  for (const why of settle(ops, results)) toast('One change could not be saved: ' + why);
  if (queue().some(o => !ops.some(x => x.id === o.id))) again = true;   // made meanwhile. One this request could not place waits for the next regular check, or the app would ask without pause
  render(); status(again ? 'busy' : 'ok');
}

/* ---------- screen ---------- */
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
function pop(el) { if (!el) return; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }

function render() {
  $('connect').hidden = !!(conf && snap); $('app').hidden = !(conf && snap);
  if (!conf || !snap) { $('syncT').textContent = 'Not connected'; $('sync').className = 'off'; return; }
  const v = view(), T = today(), days = byDay(v.sessions), goal = v.goal, wk = monday(T);
  const weeks = weekCounts(v.sessions), done = weeks[wk] || 0, st = streaks(v.sessions, goal, T);
  document.documentElement.dataset.sky = light().sky; $('testTag').hidden = !v.test;
  $('date').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  $('hello').textContent = greeting(new Date().getHours()) + (v.name ? ', ' + v.name : '');
  $('moti').textContent = motivation(done, goal, st.current, T);
  evening(v); purse(T); habits(v, T);

  // today's session: the choice is always yours
  const y = addDays(T, -1), k = sel || T, had = days[k] || [], atHome = v.home.includes(k), isT = k === T, prev = v.sessions.reduce((a, x) => x[0] < k && (!a || x[0] > a[0]) ? x : a, null);
  put($('seg'), [[T, 'Today'], [y, 'Yesterday'], ...(sel && sel !== y ? [[sel, nice(sel)]] : [])].map(([d, n]) => `<button data-day="${d}" class="${d === k ? 'on' : ''}" aria-pressed="${d === k}">${n}</button>`).join(''));
  $('sugT').textContent = had.length ? had.join(' + ') + (isT && had.length === 1 ? ' day' : '') : isT ? 'Pick your workout' : 'What did you train?';
  $('sugW').textContent = had.length ? (isT ? 'Done for today. Well trained.' : `Logged for ${when(k)}.`) : atHome ? `Home workout done ${when(k)}.` : !isT ? `Adds a session to ${when(k)}.` : prev ? `Last time: ${days[prev[0]].join(' + ')}, ${when(prev[0])}.` : 'Your first session starts here.';
  put($('pick'), MAIN.map(t => `<button class="go ${t}" data-t="${t}" aria-label="Log ${t}">${t}</button>`).join('')); $('pick').hidden = !!had.length;
  $('goBtn').hidden = !had.length; $('goBtn').textContent = had.join(' + ') + ' logged ✓';   // takes the place of the choices, so nothing jumps under the finger
  $('types').hidden = !more; $('moreBtn').textContent = more ? 'Show less' : had.length ? 'Add another session' : 'Something else';
  put($('types'), TYPES.filter(t => had.length || !MAIN.includes(t)).map(t => `<button class="t" data-t="${t}" ${had.includes(t) ? 'disabled' : ''}>${t}</button>`).join('') + `<button class="t hw ${atHome ? 'on' : ''}" data-home="${k}" aria-pressed="${atHome}">Home workout${atHome ? ' ✓' : ''}</button>`);
  const l = read('lt.last'), canUndo = l && (l.home ? v.home.includes(l.k) : v.sessions.some(x => x[1] === l.t && Math.abs(x[2] - l.ts) < 5));
  $('undoRow').hidden = !canUndo; if (canUndo) $('undoBtn').setAttribute('aria-label', `Undo ${l.home ? 'Home workout' : l.t}, ${when(l.k)}`);

  morph($('peak'), peak({ done, goal })); pose($('peak'));

  // last week, closed at the goal: a badge until it is put away
  const lw = addDays(wk, -7), won = (weeks[lw] || 0) >= goal && localStorage.getItem('lt.closed') !== lw; $('closed').hidden = !won;
  if (won) { $('closedN').textContent = st.current; $('closedT').textContent = st.current === 1 ? 'Streak started' : `${st.current}-week streak`; $('closedS').textContent = `Last week closed at ${weeks[lw]}\u00a0of\u00a0${goal}.`; }

  // Sunday: the week at a glance
  const sun = dow(T) === 6; $('recap').hidden = !sun;
  if (sun) {
    const c = recap(v, T), df = (a, b) => a > b ? [`${a - b} more than last week`, 'up'] : a < b ? [`${b - a} fewer than last week`, ''] : ['same as last week', ''];
    const box = (n, of, name, [t, up]) => `<div><b>${n}${of}</b><span>${esc(name)}</span><i class="${up}">${t}</i></div>`;
    put($('recapB'), box(c.n, `<small>/${goal}</small>`, 'sessions', df(c.n, c.before)) + (c.clean == null ? '' : box(c.clean, '<small>/7</small>', v.clean.label, df(c.clean, c.cleanBefore))) + box(c.streak, '', 'week streak', [c.streak ? 'at your goal' : 'starts at ' + goal, '']));
    $('recapD').textContent = `${nice(wk).slice(4)} to ${nice(T).slice(4)}`;
    $('recapS').textContent = (c.n >= goal ? 'Goal reached. ' : c.n + 1 === goal ? 'One session short, and today still counts. ' : 'New week tomorrow. ') + (c.home ? `+${c.home} home workout${c.home === 1 ? '' : 's'}. ` : '') + (c.todayOpen ? 'Today is not ticked yet, so your count can still go up.' : '');
  }

  // week
  $('arc').style.strokeDashoffset = 251.33 * (1 - Math.min(done / goal, 1)); $('arc').style.opacity = done ? 1 : 0;
  put($('cnt'), `${done}<small>/${goal}</small>`);
  const df = done - (weeks[addDays(wk, -7)] || 0);
  $('chip').textContent = df > 0 ? `+${df} vs last week` : df < 0 ? `${-df} behind last week` : 'Same as last week'; $('chip').className = 'chip' + (df > 0 ? ' up' : '');
  const wks = n => n + (n === 1 ? ' week' : ' weeks');
  $('stNow').textContent = st.current ? `${st.current}-week streak` : 'No streak yet';
  put($('strip'), DOW.map((n, i) => { const d = addDays(wk, i), t = days[d] || [], hm = v.home.includes(d); return `<button class="d ${t.length ? 'on' : ''} ${d === T ? 'now' : ''} ${hm ? 'hm' : ''}" data-day="${d}" ${d > T ? 'disabled' : ''} aria-label="${nice(d)}: ${t.join(' and ') || 'no session'}${hm ? ', home workout' : ''}">${n}<b>${t.join('<br>')}</b></button>`; }).join(''));

  // ate clean, priorities
  const day = v.days[T] || emptyDay(), top = emptyDay().top.map((x, i) => ({ ...x, ...(day.top || [])[i] }));
  $('well').checked = day.well;
  if (!$('topRows').children.length) $('topRows').innerHTML = top.map((_, i) => `<div class="row"><input type="checkbox" class="chk" data-i="${i}" data-f="done" aria-label="Priority ${i + 1} done"><span class="fit"><textarea rows="1" data-i="${i}" data-f="t" maxlength="120" placeholder="Priority ${i + 1}" aria-label="Priority ${i + 1}" enterkeyhint="done"></textarea></span></div>`).join('');
  top.forEach((x, i) => { const r = $('topRows').children[i], c = r.querySelector('.chk'), t = r.querySelector('textarea'); r.classList.toggle('done', x.done); c.checked = x.done; if (document.activeElement !== t && t.value !== x.t) fit(t, x.t); });
  const set = top.filter(x => x.t.trim()), ok = set.filter(x => x.done).length;
  $('topN').textContent = set.length ? `${ok} of ${set.length}` : '';
  const trained = days[T] || v.home.includes(T) ? 1 : 0;   // a day without training is never held against you
  $('pct').textContent = Math.round(((day.well ? 1 : 0) + ok + trained) / (1 + trained + Math.max(set.length, 1)) * 100) + '%';   // no priorities yet: choosing one is still open

  // year
  const from = addDays(wk, -52 * 7); let cells = '', months = '', m = -1, n = 0;
  for (let i = 0; i < 53 * 7; i++) {
    const d = addDays(from, i), t = days[d] || [];
    if (i % 7 === 0) { const mm = parse(d).getMonth(); months += `<span>${mm !== m && i < 51 * 7 ? MONTHS[mm] : ''}</span>`; m = mm; }
    if (t.length) n++;
    cells += `<button tabindex="-1" class="q ${d > T ? 'off' : ''} ${t.length ? 'on ' + t[0] : ''} ${t[1] ? 'two b-' + t[1] : ''} ${d === T ? 'now' : ''} ${d === picked ? 'sel' : ''}" data-d="${d}" aria-label="${nice(d)}: ${t.join(' and ') || 'no session'}"></button>`;
  }
  const firstMap = !$('map')._h; put($('months'), months); put($('map'), cells);
  if (firstMap) toEnd();
  $('yearN').textContent = n + (n === 1 ? ' day' : ' days') + ' trained';
  const pd = picked && picked <= T ? picked : T, pt = days[pd] || [];
  $('dayT').textContent = `${nice(pd)}: ${pt.join(' + ') || 'no session'}`;
  put($('dayB'), pt.length ? pt.map(t => `<button data-del="${t}" data-ic>${ic('trash-2')}${confirmDel === pd + t ? 'Tap again' : pt.length > 1 ? t : 'Remove'}</button>`).join('') : `<button data-addday="${pd}">Add session</button>`);
  $('sCur').textContent = wks(st.current); $('sBest').textContent = wks(st.best);

  // movement, only when something really changed
  const nowS = { done, cur: st.current, wk };
  if (shown && shown.wk === wk && done !== shown.done) { const h = $('peak').querySelector('.hiker'); h.classList.remove('hike'); void h.getBoundingClientRect(); h.classList.add('hike'); }
  if (shown && shown.wk === wk && done > shown.done) { pop($('cnt')); if (days[T]) pop($('strip').children[dow(T)]); if (nowS.cur > shown.cur) pop($('stNow')); weekWin(wk, shown.done, done, goal, st.current); }
  shown = nowS;
  status();
}
const toEnd = () => { $('scroll').scrollLeft = 1e5; };

/* ---------- taps ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
  if (d.e) return eveTap(b);
  if (d.cat != null) { cat = cat === d.cat ? '' : d.cat; keepDraft(); buzz(); purse(today()); if (cat && amount($('amt').value)) document.activeElement?.blur?.(); return; }   // the keyboard would cover Add
  if (d.nw) { need = need === d.nw ? '' : d.nw; keepDraft(); buzz(); purse(today()); return; }
  if (d.more != null) { allCats = !allCats; purse(today()); return; }
  if (d.un != null) return takeBack();
  if (d.back != null) return putBack();
  if (d.hb != null) return tickHabit(d.hb);
  if (b.id === 'toEve') { $('eve').scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
  if (b.id === 'undoBtn') { const l = read('lt.last'); if (l?.home) home(l.k, false); else if (l) unlog(l); }
  else if (b.id === 'moreBtn') { more = !more; render(); }
  else if (b.id === 'closedX') { localStorage.setItem('lt.closed', addDays(monday(today()), -7)); render(); }
  else if (b.id === 'fold') { const open = $('year').hidden; $('year').hidden = !open; b.setAttribute('aria-expanded', open); if (open) { toEnd(); $('year').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }
  else if (b.id === 'sync') { if (state === 'bad') { conf = null; render(); } else if (trouble() || unsent() || refused().length) panel(); else { if (took) toast(`Last answer from Google took ${took} s`); sync(); } }
  else if (d.home) home(d.home, b.getAttribute('aria-pressed') !== 'true');
  else if (d.t) log(d.t);
  else if (d.day) { sel = d.day === today() ? '' : d.day; more = false; render(); if (b.closest('#strip')) $('today').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  else if (d.d) { picked = d.d; confirmDel = ''; render(); }
  else if (d.addday) { sel = d.addday === today() ? '' : d.addday; more = false; render(); $('today').scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  else if (d.del) {
    const k = picked && picked <= today() ? picked : today();
    if (confirmDel !== k + d.del) { confirmDel = k + d.del; render(); return; }
    confirmDel = ''; const s = view().sessions.find(x => x[0] === k && x[1] === d.del); if (s) unlog({ k, t: s[1], ts: s[2] });
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'well') add({ type: 'well', k: today(), v: t.checked });
  else if (t.dataset.e === 'done') { const x = tonight().tasks.find(x => x.id === t.dataset.id); from = t; eve.ids.add(x.id); add(x.x != null ? { type: 'todo', k: eve.e, x: x.x, v: t.checked } : { type: 'top', k: eve.e, i: x.i, f: 'done', v: t.checked }); if (x.moved) carry(x, false); }   // done after all: tomorrow need not ask for it
  else if (t.dataset.f === 'done') add({ type: 'top', k: today(), i: +t.dataset.i, f: 'done', v: t.checked });
  else return;
  buzz(); render(); if (t.checked) pop(t); sync();
});
let typing = 0, typedDay = '';
document.addEventListener('focusin', e => { if (e.target.dataset?.f === 't') typedDay = today(); if (e.target.dataset?.e === 'first') firstWas = tonight().first; });
document.addEventListener('input', e => {
  const t = e.target, { f, e: row } = t.dataset; if (t.id === 'amt' || t.id === 'what') { addLabel(); keepDraft(); return; }   // kept on the device at every key press
  if (f === 't') add({ type: 'top', k: typedDay || today(), i: +t.dataset.i, f: 't', v: t.value });
  else if (row === 'first') { from = t; eve.ids.add(row); add({ type: 'top', k: addDays(eve.e, 1), i: 0, f: 't', v: t.value }); }
  else if (row === 'sleep') { const v = slept(...[...$('eve').querySelectorAll('.hm input')].map(x => x.value)); if (v === undefined || v === (tonight().d.sleep ?? null)) return; from = t; eve.ids.add(row); part('sleep', v); }
  else if (row === 'line') { from = t; eve.ids.add(row); part('line', t.value); }
  else return;
  clearTimeout(typing); typing = setTimeout(() => { render(); sync(); }, 800);
});
const field = e => e.target.dataset?.f === 't' || /^(first|line|sleep)$/.test(e.target.dataset?.e) && e.target.nodeName !== 'BUTTON';
document.addEventListener('keydown', e => { if (e.key === 'Enter' && field(e)) e.target.blur(); });
document.addEventListener('focusout', e => { if (!field(e)) return; if (e.target.dataset.e === 'first') planned(); if (e.target.dataset.e === 'sleep') { const v = hmOf(tonight().d.sleep); $('eve').querySelectorAll('.hm input').forEach((x, i) => { x.value = v[i]; }); } setTimeout(render); });
$('add').addEventListener('submit', e => { e.preventDefault(); spend(); });
$('connect').addEventListener('submit', async e => {
  e.preventDefault();
  const m = /^([\w-]{20,})\.([\w-]{32,})$/.exec($('code').value.trim()), err = $('connectErr'), btn = $('connectBtn');
  if (!m) { err.textContent = 'That code is incomplete. Copy the whole line.'; return; }
  btn.disabled = true; btn.textContent = 'Connecting'; err.textContent = '';
  const c = { id: m[1], key: m[2] };
  try {
    const r = await api(c, { action: 'load', money: 1 });
    if (!r.ok) err.textContent = r.error === 'key' ? 'That code was not accepted.' : 'The Sheet did not answer. Try again.';
    else { conf = c; write('lt.conf', c); snap = r; write('lt.snap', r); $('code').value = ''; status('ok'); navigator.storage?.persist?.(); $('code').blur(); render(); scrollTo(0, 0); setTimeout(() => scrollTo(0, 0), 400); sync(); }   // the keyboard had scrolled the page
  } catch { err.textContent = 'Could not reach your Sheet. Check the connection and try again.'; }
  btn.disabled = false; btn.textContent = 'Connect';
});

/* ---------- staying current ---------- */
addEventListener('storage', e => {   // another tab changed something
  if (e.key === 'lt.snap') snap = read('lt.snap') || snap;
  if (e.key === 'lt.conf') conf = read('lt.conf');
  render(); if (isChange(e.key) && e.newValue) sync();
});
let dayShown = today(), left = 0;
/** A new day, or back after a while: forget the picked day, so a tap never lands on the wrong date. */
function settleDay() { if (dayShown !== today() || (left && Date.now() - left > 900000)) { dayShown = today(); sel = picked = confirmDel = ''; more = false; if (place() !== 'home') go('home'); } left = 0; }
const wake = () => { const again = Date.now() - awake < 700 && answered; if (answered && Date.now() - answered > 60000) answered = 0; fails = 0; awake = Date.now(); settleDay(); render(); if (!again) sync(); };   // coming back fires several events at once: one check is enough
addEventListener('online', () => { awake = 0; wake(); }); addEventListener('focus', wake); addEventListener('offline', () => { fault = new Failed('net'); status('off'); });
addEventListener('pageshow', e => { if (e.persisted) { snap = read('lt.snap') || snap; conf = read('lt.conf'); awake = 0; wake(); } });   // Safari brings back a frozen page: what it remembers may be old
onLeave(() => snap && state !== 'bad' ? conf : null, () => { const ops = bare(take()); return ops.length ? [{ action: 'sync', ops }] : []; });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); else { left = Date.now(); gone = null; clearTimeout(timer); } });
setInterval(() => { if (dayShown !== today()) { settleDay(); render(); sync(); } else if (evening.seen !== eveningOf()) render(); }, 15000);   // a new day, or the evening begins or ends

document.querySelectorAll('[data-ic]').forEach(el => { if (el.dataset.ic) el.insertAdjacentHTML('afterbegin', ic(el.dataset.ic)); });
$('legend').innerHTML = TYPES.map(t => `<span><i class="${t}"></i>${t}</span>`).join('');
show(place()); { const d = (() => { try { return JSON.parse(sessionStorage.getItem(DRAFT)); } catch { return null; } })(); if (d) { $('amt').value = d.a || ''; $('what').value = d.w || ''; cat = d.cat || ''; need = d.need || ''; } }
native(); render(); sync();
autoUpdate();
