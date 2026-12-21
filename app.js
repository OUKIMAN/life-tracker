import { TYPES, DOW, MONTHS, keyOf, parse, addDays, dow, monday, nice, emptyDay, applyOps, byDay, weekCounts, streaks, suggest, motivation } from './logic.js';
import { ICONS } from './icons.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const put = (el, h) => { if (el._h !== h) { el._h = h; el.innerHTML = h; } };

/* ---------- saved on this device ----------
 * lt.conf   connection code         lt.snap   last copy of the Sheet
 * lt.last   what Undo takes back    lt.q.*    changes not confirmed by the Sheet yet, one key each,
 *                                             so two open tabs can never overwrite each other's */
const Q = 'lt.q.';
let conf = read('lt.conf'), snap = read('lt.snap');
let sel = '', more = false, picked = '', confirmDel = '', shown = null, seq = 0;
const queue = () => Object.keys(localStorage).filter(k => k.startsWith(Q)).sort().map(read).filter(Boolean);
const today = () => keyOf(new Date());
const view = () => applyOps(snap, queue());

function add(op) {
  const at = Date.now();
  op.id = String(at).padStart(14, '0') + '-' + String(++seq).padStart(5, '0') + '-' + Math.random().toString(36).slice(2, 8);
  if (op.type === 'top' || op.type === 'well') {
    op.at = at;   // still typing: only the newest value of a field needs sending
    for (const o of queue()) if (!o.tried && o.type === op.type && o.k === op.k && o.i === op.i && o.f === op.f) localStorage.removeItem(Q + o.id);
  }
  try { write(Q + op.id, op); } catch { toast('This device is out of storage. That was not saved.'); }
}

/* ---------- actions ---------- */
let lastTs = 0;
function log(t) {
  const k = sel || today();
  if ((byDay(view().sessions)[k] || []).includes(t)) { toast(`${t} is already logged for ${when(k)}.`); return; }
  const ts = lastTs = Math.max(Date.now(), lastTs + 1);
  add({ type: 'log', t, k, ts });
  write('lt.last', { t, k, ts });
  sel = ''; more = false; buzz(); render(); sync();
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
let running = false, again = false, fails = 0, timer = 0, state = 'busy';
function status(s) {
  state = s; const n = queue().length;
  $('sync').className = { ok: '', busy: 'busy', off: 'off', bad: 'bad' }[s];
  $('syncT').textContent = s === 'bad' ? 'Code not accepted. Reconnect' : s === 'off' ? (n ? `${n} waiting to send` : 'Offline copy') : s === 'busy' ? (n ? 'Saving' : 'Checking') : 'Up to date';
}
async function call(c, body) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 45000);
  try {
    const r = await fetch(`https://script.google.com/macros/s/${c.id}/exec`, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: c.key, ...body }), signal: stop.signal, credentials: 'omit' });
    return await r.json();
  } finally { clearTimeout(t); }
}
/** Only one tab talks to the Sheet at a time. */
async function sync() {
  if (!conf || !snap) return;
  if (running) { again = true; return; }
  running = true; again = false; clearTimeout(timer);
  try {
    if (navigator.locks) await navigator.locks.request('lt-sync', { ifAvailable: true }, async l => { if (l) await exchange(); else again = true; });
    else await exchange();
    fails = 0;
  } catch { fails++; status('off'); }
  running = false;
  if (state === 'bad') return;
  if (again && !fails) timer = setTimeout(sync, 400);
  else if (fails) timer = setTimeout(sync, Math.min(60000, 2000 * 2 ** Math.min(fails, 5)));   // never gives up
  else if (document.visibilityState === 'visible') timer = setTimeout(sync, 30000);
}
async function exchange() {
  status('busy');
  const ops = queue().slice(0, 100);
  for (const o of ops) if (!o.tried) { o.tried = 1; write(Q + o.id, o); }
  const r = await call(conf, ops.length ? { action: 'sync', ops: ops.map(({ tried, ...o }) => o) } : { action: 'load' });
  if (r.error === 'key') { status('bad'); return; }
  if (!r.ok) throw new Error(r.error);
  const { results = [], ...fresh } = r;
  if (!snap || fresh.now >= snap.now) { snap = fresh; write('lt.snap', snap); }
  for (const x of results) {
    const op = ops.find(o => o.id === x.id);
    if (!op) continue;
    if (x.st === 'bad') { write('lt.bad.' + op.id, op); toast('One change could not be saved: ' + x.why); }
    const l = read('lt.last');
    if (x.st === 'dup' && l && l.ts === op.ts) write('lt.last', { ...l, ts: x.ts });
    localStorage.removeItem(Q + op.id);
  }
  if (queue().length) again = true;
  render(); status(again ? 'busy' : 'ok');
}

/* ---------- screen ---------- */
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
function buzz() { try { navigator.vibrate?.(8); } catch {} }
function pop(el) { if (!el) return; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }

function render() {
  $('connect').hidden = !!(conf && snap); $('app').hidden = !(conf && snap);
  if (!conf || !snap) { $('syncT').textContent = 'Not connected'; $('sync').className = 'off'; return; }
  const v = view(), T = today(), days = byDay(v.sessions), goal = v.goal, wk = monday(T);
  const weeks = weekCounts(v.sessions), done = weeks[wk] || 0, st = streaks(v.sessions, goal, T), h = new Date().getHours();
  $('testTag').hidden = !v.test;
  $('hello').textContent = (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + (v.name ? ', ' + v.name : '');
  $('moti').textContent = motivation(done, goal, st.current, T);

  // today
  const y = addDays(T, -1), k = sel || T, had = days[k] || [], s = suggest(v.sessions, T), isT = k === T;
  put($('seg'), [[T, 'Today'], [y, 'Yesterday'], ...(sel && sel !== y ? [[sel, nice(sel)]] : [])].map(([d, n]) => `<button data-day="${d}" class="${d === k ? 'on' : ''}" aria-pressed="${d === k}">${n}</button>`).join(''));
  $('sugT').textContent = isT ? (s.kind === 'rest' ? 'Rest day' : s.kind === 'done' ? s.type + ' done' : s.type + ' day') : had.length ? had.join(' + ') : 'What did you train?';
  $('sugW').textContent = isT ? s.why : had.length ? `Logged for ${when(k)}.` : `Adds a session to ${when(k)}.`;
  const main = isT && s.kind === 'train' ? s.type : '', open = !had.length || more;
  $('goBtn').hidden = !main; $('goBtn').textContent = 'Log ' + main; $('goBtn').dataset.t = main;
  $('types').hidden = !open; $('moreBtn').hidden = open;
  put($('types'), TYPES.filter(t => t !== main).map(t => `<button class="t" data-t="${t}" ${had.includes(t) ? 'disabled' : ''}>${t}</button>`).join(''));
  const l = read('lt.last'), canUndo = l && v.sessions.some(x => x[1] === l.t && Math.abs(x[2] - l.ts) < 5);
  $('undoRow').hidden = !canUndo; if (canUndo) $('undoT').textContent = `Saved: ${l.t}, ${when(l.k)}`;

  // week
  $('arc').style.strokeDashoffset = 251.33 * (1 - Math.min(done / goal, 1)); $('arc').style.opacity = done ? 1 : 0;
  put($('cnt'), `${done}<small>/${goal}</small>`);
  const df = done - (weeks[addDays(wk, -7)] || 0);
  $('chip').textContent = df > 0 ? `+${df} vs last week` : df < 0 ? `${-df} behind last week` : 'Same as last week'; $('chip').className = 'chip' + (df > 0 ? ' up' : '');
  const wks = n => n + (n === 1 ? ' week' : ' weeks');
  $('stNow').textContent = wks(st.current); $('stTxt').textContent = st.current ? 'in a row at your goal' : `Reach ${goal} this week to start a streak`;
  put($('strip'), DOW.map((n, i) => { const d = addDays(wk, i), t = days[d] || []; return `<button class="d ${t.length ? 'on' : ''} ${d === T ? 'now' : ''}" data-day="${d}" ${d > T ? 'disabled' : ''} aria-label="${nice(d)}: ${t.join(' and ') || 'no session'}">${n}<b>${t.join('<br>')}</b></button>`; }).join(''));

  // ate clean, priorities
  const day = v.days[T] || emptyDay(), top = emptyDay().top.map((x, i) => ({ ...x, ...(day.top || [])[i] }));
  $('well').checked = day.well;
  if (!$('topRows').children.length) $('topRows').innerHTML = top.map((_, i) => `<div class="row"><input type="checkbox" class="chk" data-i="${i}" data-f="done" aria-label="Priority ${i + 1} done"><input type="text" data-i="${i}" data-f="t" maxlength="120" placeholder="Priority ${i + 1}" aria-label="Priority ${i + 1}" enterkeyhint="done"></div>`).join('');
  top.forEach((x, i) => { const r = $('topRows').children[i], [c, t] = r.children; r.classList.toggle('done', x.done); c.checked = x.done; if (document.activeElement !== t && t.value !== x.t) t.value = x.t; });
  const set = top.filter(x => x.t.trim()), ok = set.filter(x => x.done).length;
  $('topN').textContent = set.length ? `${ok} of ${set.length}` : '';
  const trained = (days[T] || []).length > 0, rest = s.kind === 'rest';
  $('pct').textContent = Math.round(((day.well ? 1 : 0) + ok + (trained || rest ? 1 : 0)) / (2 + set.length) * 100) + '%';

  // year
  const from = addDays(wk, -52 * 7); let cells = '', months = '', m = -1, n = 0;
  for (let i = 0; i < 53 * 7; i++) {
    const d = addDays(from, i), t = days[d] || [];
    if (i % 7 === 0) { const mm = parse(d).getMonth(); months += `<span>${mm !== m && i < 51 * 7 ? MONTHS[mm] : ''}</span>`; m = mm; }
    if (t.length) n++;
    cells += `<button tabindex="-1" class="q ${d > T ? 'off' : ''} ${t.length ? 'on ' + t[0] : ''} ${t[1] ? 'two b-' + t[1] : ''} ${d === T ? 'now' : ''} ${d === picked ? 'sel' : ''}" data-d="${d}" aria-label="${nice(d)}: ${t.join(' and ') || 'no session'}"></button>`;
  }
  const firstMap = !$('map')._h; put($('months'), months); put($('map'), cells);
  if (firstMap) $('scroll').scrollLeft = 1e5;
  $('yearN').textContent = n + (n === 1 ? ' day' : ' days') + ' trained';
  const pd = picked && picked <= T ? picked : T, pt = days[pd] || [];
  $('dayT').textContent = `${nice(pd)}: ${pt.join(' + ') || 'no session'}`;
  put($('dayB'), pt.length ? pt.map(t => `<button data-del="${t}" data-ic>${ic('trash-2')}${confirmDel === pd + t ? 'Tap again' : pt.length > 1 ? t : 'Remove'}</button>`).join('') : `<button data-addday="${pd}">Add session</button>`);
  $('sCur').textContent = wks(st.current); $('sBest').textContent = wks(st.best);

  // movement, only when something really changed
  const nowS = { done, cur: st.current, T, clean: day.well };
  if (shown && shown.T === T) {
    if (nowS.done > shown.done) { pop($('cnt')); if (days[T]) pop($('strip').children[dow(T)]); }
    if (nowS.cur > shown.cur) { pop($('stNow')); toast(`Goal reached. ${wks(st.current)} in a row.`); }
  }
  shown = nowS;
}

/* ---------- taps ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (b.id === 'undoBtn') { const l = read('lt.last'); if (l) unlog(l); }
  else if (b.id === 'moreBtn') { more = true; render(); }
  else if (b.id === 'sync') { if (state === 'bad') { conf = null; render(); } else sync(); }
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
    const r = await call(c, { action: 'load' });
    if (!r.ok) err.textContent = r.error === 'key' ? 'That code was not accepted.' : 'The Sheet did not answer. Try again.';
    else { conf = c; write('lt.conf', c); snap = r; write('lt.snap', r); $('code').value = ''; status('ok'); navigator.storage?.persist?.(); render(); sync(); }
  } catch { err.textContent = 'Could not reach your Sheet. Check the connection and try again.'; }
  btn.disabled = false; btn.textContent = 'Connect';
});

/* ---------- staying current ---------- */
addEventListener('storage', e => {   // another tab changed something
  if (e.key === 'lt.snap') snap = read('lt.snap') || snap;
  if (e.key === 'lt.conf') conf = read('lt.conf');
  render(); if (e.key?.startsWith(Q) && e.newValue) sync();
});
const wake = () => { fails = 0; render(); sync(); };
addEventListener('online', wake); addEventListener('focus', wake); addEventListener('offline', () => status('off'));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); else clearTimeout(timer); });
let dayShown = today(); setInterval(() => { if (dayShown !== today()) { dayShown = today(); sel = ''; picked = ''; render(); sync(); } }, 15000);

document.querySelectorAll('[data-ic]').forEach(el => { if (el.dataset.ic) el.insertAdjacentHTML('afterbegin', ic(el.dataset.ic)); });
$('legend').innerHTML = TYPES.map(t => `<span><i class="${t}"></i>${t}</span>`).join('');
render(); sync();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
