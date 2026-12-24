import { TYPES, DOW, MONTHS, keyOf, parse, addDays, dow, monday, nice, emptyDay, applyOps, byDay, weekCounts, streaks, MAIN, motivation, recap, greeting } from './logic.js';
import { ICONS } from './icons.js';
import { api, read, write, Q, queue, take, settle, bare, autoUpdate, planQueue, asOps, leftovers, onLeave, Failed, asFault, refused, waitingSince, sendAgain, forget } from './net.js';
import { buzz, native, weekWin, pill, statusPanel, panelNow } from './ui.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const put = (el, h) => { if (el._h !== h) { el._h = h; el.innerHTML = h; } };

/* ---------- saved on this device ----------
 * lt.conf   connection code         lt.snap   last copy of the Sheet
 * lt.last   what Undo takes back    lt.q.*    changes not confirmed by the Sheet yet, one key each,
 *                                             so two open tabs can never overwrite each other's
 *                                   lt.bad.*  changes the Sheet refused, with the reason */
let conf = read('lt.conf'), snap = read('lt.snap');
let sel = '', more = false, picked = '', confirmDel = '', shown = null, seq = 0;
const today = () => keyOf(new Date());
const view = () => applyOps(snap, [...asOps(planQueue()), ...queue()]);
const unsent = () => queue().length + (+localStorage.getItem('lt.pwait') || 0);

function add(op) {
  const at = Date.now();
  op.id = String(at).padStart(14, '0') + '-' + String(++seq).padStart(5, '0') + '-' + Math.random().toString(36).slice(2, 8);
  if (op.type === 'top' || op.type === 'well' || op.type === 'home') {
    op.at = at;   // still typing: only the newest value of a field needs sending
    for (const o of queue()) if (!o.tried && o.type === op.type && o.k === op.k && o.i === op.i && o.f === op.f) localStorage.removeItem(Q + o.id);
  }
  try { write(Q + op.id, op); } catch { toast('This device is out of storage. That was not saved.'); }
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
  if (waiting && !waiting.tried) localStorage.removeItem(Q + waiting.id);
  else add({ type: 'unlog', t: s.t, k: s.k, ts: s.ts });
  const l = read('lt.last');
  if (l && l.ts === s.ts && l.t === s.t) localStorage.removeItem('lt.last');
  buzz(); render(); toast(`Removed: ${s.t}, ${when(s.k)}`); sync();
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
let took = '';
const turn = async () => {
  await exchange(); if (state === 'bad') return;
  try { await leftovers(conf); planFault = null; } catch (e) { planFault = asFault(e); throw e; }
  if (state === 'ok') { snap = read('lt.snap') || snap; render(); status(); }   // what was just sent is in the saved copy already
};
async function exchange() {
  if (!fault) status('busy');                        // after a failure its reason stays up until the Sheet answers, instead of a flash of "Saved"
  const ops = take(), t0 = Date.now(), ctrl = new AbortController();
  flight = { check: !ops.length, at: t0, ctrl };
  const r = await api(conf, ops.length ? { action: 'sync', ops: bare(ops) } : { action: 'load' }, ops.length ? 25000 : 12000, ctrl);
  took = ((Date.now() - t0) / 1000).toFixed(1);
  if (r.error === 'key') { status('bad'); return; }
  if (!r.ok) throw new Failed('sheet', r.why);
  answered = Date.now(); fault = null;
  const { results = [], ...fresh } = r;
  if (!snap || fresh.now >= snap.now) { snap = fresh; write('lt.snap', snap); }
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
  $('testTag').hidden = !v.test;
  $('date').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  $('hello').textContent = greeting(new Date().getHours()) + (v.name ? ', ' + v.name : '');
  $('moti').textContent = motivation(done, goal, st.current, T);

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
  if (!$('topRows').children.length) $('topRows').innerHTML = top.map((_, i) => `<div class="row"><input type="checkbox" class="chk" data-i="${i}" data-f="done" aria-label="Priority ${i + 1} done"><input type="text" data-i="${i}" data-f="t" maxlength="120" placeholder="Priority ${i + 1}" aria-label="Priority ${i + 1}" enterkeyhint="done"></div>`).join('');
  top.forEach((x, i) => { const r = $('topRows').children[i], [c, t] = r.children; r.classList.toggle('done', x.done); c.checked = x.done; if (document.activeElement !== t && t.value !== x.t) t.value = x.t; });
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
  if (shown && shown.wk === wk && done > shown.done) { pop($('cnt')); if (days[T]) pop($('strip').children[dow(T)]); if (nowS.cur > shown.cur) pop($('stNow')); weekWin(wk, shown.done, done, goal, st.current); }
  shown = nowS;
  status();
}
const toEnd = () => { $('scroll').scrollLeft = 1e5; };

/* ---------- taps ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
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
  else if (t.dataset.f === 'done') add({ type: 'top', k: today(), i: +t.dataset.i, f: 'done', v: t.checked });
  else return;
  buzz(); render(); if (t.checked) pop(t); sync();
});
let typing = 0, typedDay = '';
document.addEventListener('focusin', e => { if (e.target.dataset?.f === 't') typedDay = today(); });
document.addEventListener('input', e => {
  const t = e.target; if (t.dataset.f !== 't') return;
  add({ type: 'top', k: typedDay || today(), i: +t.dataset.i, f: 't', v: t.value });   // kept on the device at every key press
  clearTimeout(typing); typing = setTimeout(() => { render(); sync(); }, 800);
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset?.f === 't') e.target.blur(); });
document.addEventListener('focusout', e => { if (e.target.dataset?.f === 't') setTimeout(render); });
$('connect').addEventListener('submit', async e => {
  e.preventDefault();
  const m = /^([\w-]{20,})\.([\w-]{32,})$/.exec($('code').value.trim()), err = $('connectErr'), btn = $('connectBtn');
  if (!m) { err.textContent = 'That code is incomplete. Copy the whole line.'; return; }
  btn.disabled = true; btn.textContent = 'Connecting'; err.textContent = '';
  const c = { id: m[1], key: m[2] };
  try {
    const r = await api(c, { action: 'load' });
    if (!r.ok) err.textContent = r.error === 'key' ? 'That code was not accepted.' : 'The Sheet did not answer. Try again.';
    else { conf = c; write('lt.conf', c); snap = r; write('lt.snap', r); $('code').value = ''; status('ok'); navigator.storage?.persist?.(); $('code').blur(); render(); scrollTo(0, 0); setTimeout(() => scrollTo(0, 0), 400); sync(); }   // the keyboard had scrolled the page
  } catch { err.textContent = 'Could not reach your Sheet. Check the connection and try again.'; }
  btn.disabled = false; btn.textContent = 'Connect';
});

/* ---------- staying current ---------- */
addEventListener('storage', e => {   // another tab changed something
  if (e.key === 'lt.snap') snap = read('lt.snap') || snap;
  if (e.key === 'lt.conf') conf = read('lt.conf');
  render(); if (e.key?.startsWith(Q) && e.newValue) sync();
});
let dayShown = today(), left = 0;
/** A new day, or back after a while: forget the picked day, so a tap never lands on the wrong date. */
function settleDay() { if (dayShown !== today() || (left && Date.now() - left > 900000)) { dayShown = today(); sel = picked = confirmDel = ''; more = false; } left = 0; }
const wake = () => { const again = Date.now() - awake < 700 && answered; if (answered && Date.now() - answered > 60000) answered = 0; fails = 0; awake = Date.now(); settleDay(); render(); if (!again) sync(); };   // coming back fires several events at once: one check is enough
addEventListener('online', () => { awake = 0; wake(); }); addEventListener('focus', wake); addEventListener('offline', () => { fault = new Failed('net'); status('off'); });
addEventListener('pageshow', e => { if (e.persisted) { snap = read('lt.snap') || snap; conf = read('lt.conf'); awake = 0; wake(); } });   // Safari brings back a frozen page: what it remembers may be old
onLeave(() => snap && state !== 'bad' ? conf : null, () => { const ops = bare(take()); return ops.length ? [{ action: 'sync', ops }] : []; });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); else { left = Date.now(); clearTimeout(timer); } });
setInterval(() => { if (dayShown !== today()) { settleDay(); render(); sync(); } }, 15000);

document.querySelectorAll('[data-ic]').forEach(el => { if (el.dataset.ic) el.insertAdjacentHTML('afterbegin', ic(el.dataset.ic)); });
$('legend').innerHTML = TYPES.map(t => `<span><i class="${t}"></i>${t}</span>`).join('');
native(); render(); sync();
autoUpdate();
