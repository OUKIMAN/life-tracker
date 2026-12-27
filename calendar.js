// Google Calendar in the planner. Plans go to a calendar of their own, "Life Tracker"; the API keeps both the same. This file asks for that and draws what the other calendars have.
import { read, write } from './net.js';
const KEY = 'lt.cal', two = n => String(n).padStart(2, '0');
let C = read(KEY), far = null, D = null, busy = null, next = null, last = 0, bad = false, old = false, timer = 0;   // far: a week outside the usual range. old: the API does not know calendars yet
const has = (c, k) => !!(c && c.on && c.list && k >= c.from && k <= c.to), src = k => has(C, k) ? C : has(far, k) ? far : null;
const color = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#8b86a8', clock = t => { const d = new Date(t); return two(d.getHours()) + ':' + two(d.getMinutes()); };

/** d: what the planner lends: ask(body), apply(rows), draw(), week() and usual() as [first day, last day], toast, esc, open and close a sheet, sure(text, yes). */
export const calInit = d => { D = d; };
export const calOn = () => !!(C && C.on);
/** Asks the API to bring both sides together. more: {start} or {stop}. A failure stays in the calendar's own line, it never disturbs saving. */
export function calCheck(more) {
  if (busy) { next = more || next || {}; return busy; }        // asked again meanwhile: once more after this one, and the answer comes after that
  if (old && !more) return Promise.resolve();
  return busy = (async () => { for (let m = more || {}; m; m = next) { next = null; await once(m); } busy = null; D.draw(); })();
}
async function once(more) {
  last = Date.now(); clearTimeout(timer);
  try {
    const go = async (w, m) => { const r = await D.ask({ action: 'plan.cal', from: w[0], to: w[1], ...m }); if (!r.ok) throw r; D.apply(r.store); return r.cal; }, w = D.week();
    C = await go(D.usual(), more); C.seen = Date.now(); bad = false; old = false; write(KEY, C);
    if (C.on && !(has(C, w[0]) && has(C, w[1]))) far = await go(w);
  } catch (e) { if (e && e.error === 'bad request') { old = true; C = null; localStorage.removeItem(KEY); } else bad = true; }
}
/** Every two minutes while someone is looking, every five when nothing is touched, sooner after no answer. */
export const calTick = active => { if (Date.now() - last > (bad ? 30000 : active ? 120000 : 300000)) calCheck(); };
export const calAwake = () => { if (bad || Date.now() - last > 30000) calCheck(); };
/** Another week is on screen: only asked for when its events are not here yet. */
export function calWeek() { const w = D.week(); clearTimeout(timer); if (calOn() && !(src(w[0]) && src(w[1]))) timer = setTimeout(() => calCheck(), 350); }

/** What the other calendars have on a day, whole-day events first. */
export const calDay = k => { const c = src(k); return c ? c.list.map((e, i) => ({ ...e, i: k + '|' + i, col: color((c.cals[e.c] || {}).c), from: (c.cals[e.c] || {}).n || '' })).filter(e => e.k === k).sort((a, b) => (b.all || 0) - (a.all || 0) || a.s.localeCompare(b.s)) : []; };
/** Things at the same time stand side by side instead of covering each other. In: {top, h}. Adds col and n. */
export function lanes(a) {
  let g = [], end = 0; const shut = () => { const n = Math.max(0, ...g.map(x => x.at)) + 1; g.forEach(x => { x.n = n; }); g = []; };
  a.sort((x, y) => x.top - y.top || y.h - x.h);
  for (const x of a) { if (x.top > end - .5) { shut(); end = 0; } const used = g.filter(y => y.top + y.h > x.top + .5).map(y => y.at); x.at = 0; while (used.includes(x.at)) x.at++; g.push(x); end = Math.max(end, x.top + x.h); }
  shut(); return a;
}
export const laneCss = x => x.n > 1 ? `left:calc(3px + (100% - 6px)*${x.at}/${x.n});right:auto;width:calc((100% - 6px)/${x.n} - ${x.at < x.n - 1 ? 2 : 0}px);` : '';

/** The line under the week's title. */
export function calLine() {
  if (!C || old) return '';
  const b = (a, t) => `<button class="btn sm" data-a="${a}" ${busy && a === 'calgo' ? 'disabled' : ''}>${t}</button>`;
  if (C.on) return `<button class="calst" data-a="calmenu"><i class="${bad || C.why ? 'off' : ''}"></i>Google Calendar, ${bad || C.why ? 'no answer just now, last checked' : 'checked'} ${clock(C.seen)}${C.left ? `, ${C.left} still to send` : ''}</button>`;
  if (C.no) return `<span>Google has not allowed the calendar for your tracker yet.</span>${b('calgo', 'Try again')}`;
  if (C.gone) return `<span>The calendar "Life Tracker" is no longer in Google Calendar. Your plans are all still here.</span>${b('calgo', 'Make it again')}`;
  return `<span>${C.why ? 'Google Calendar did not answer. Try again in a moment.' : 'See your Google Calendar here, and get a reminder for what you plan.'}</span>${b('calgo', busy ? 'Connecting…' : 'Connect Google Calendar')}`;
}
export async function calConnect() { const p = calCheck({ start: true }); D.draw(); await p; D.toast(calOn() ? 'Connected. Your plans are now in Google Calendar too' : bad ? 'No answer. Check your connection and try again' : 'Not connected yet'); }
export function calMenu() {
  if (!calOn()) return;
  D.open(`<h3>Google Calendar</h3><p class="mut calp">What you plan here goes to the calendar "Life Tracker", and Google reminds you. Change it on either side, the other one follows.</p><p class="mut calp">These calendars only show here. Change their events in Google Calendar.</p><div class="calls">${C.cals.filter(c => c.n !== 'Life Tracker').map(c => `<div><i style="background:${color(c.c)}"></i><span>${D.esc(c.n)}${c.miss ? ' <small class="mut">not readable just now</small>' : ''}</span></div>`).join('') || '<div class="empty">No other calendar is ticked in Google Calendar.</div>'}</div><p class="mut calp">To hide one, untick it at calendar.google.com. For reminders on your phone, the Google Calendar app needs its notifications on.</p><div class="acts"><button class="btn danger" data-a="calstop">Disconnect</button><button class="btn" data-a="calnow">Check now</button><button class="btn pri" data-close>Close</button></div>`);
}
export const calStop = () => D.sure('Plans and Google Calendar stop following each other. Nothing is deleted on either side.', async () => { await calCheck({ stop: true }); D.toast(calOn() ? 'No answer. Try again in a moment' : 'Disconnected'); });
export function calEvent(id) {
  const [k, i] = String(id).split('|'), c = src(k), e = c && c.list[i]; if (!e) return;
  const x = c.cals[e.c] || {}, d = new Date(k + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  D.open(`<h3>${D.esc(e.t)}</h3><p class="calp">${d}, ${e.all ? 'all day' : e.s + '–' + e.z}</p><div class="calls"><div><i style="background:${color(x.c)}"></i><span>${D.esc(x.n)}${e.r ? ', repeats' : ''}</span></div></div><p class="mut calp">Change it in Google Calendar, and it changes here too.</p><div class="acts"><button class="btn" data-close>Close</button>${/^https:\/\/(www|calendar)\.google\.com\//.test(e.l) ? `<a class="btn pri" href="${D.esc(e.l)}" target="_blank" rel="noopener">Open in Google Calendar</a>` : ''}</div>`);
}
const BELLS = [[-1, 'No reminder'], [0, 'When it starts'], [5, '5 minutes before'], [10, '10 minutes before'], [30, '30 minutes before'], [60, '1 hour before'], [120, '2 hours before'], [1440, '1 day before']];
/** The reminder choice in the block window. Without a choice made here, a reminder set in Google Calendar stays as it is there. */
export const calBell = b => { if (!calOn()) return ''; const r = b ? b.rem : 10; return `<label>Reminder<select name="rem">${b && r == null ? '<option value="" selected>As it is in Google Calendar</option>' : ''}${BELLS.map(([m, t]) => `<option value="${m}" ${m === r ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`; };
