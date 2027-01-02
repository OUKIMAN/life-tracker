// Pure rules: dates, weeks, streaks. No screen, no network.
export const TYPES = ['Push', 'Pull', 'Legs', 'Cardio'], MAIN = TYPES.slice(0, 3);
export const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = n => String(n).padStart(2, '0');

export const keyOf = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
export const parse = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (k, n) => { const d = parse(k); d.setDate(d.getDate() + n); return keyOf(d); };
export const dow = k => (parse(k).getDay() + 6) % 7;
export const monday = k => addDays(k, -dow(k));
export const nice = k => { const d = parse(k); return DOW[dow(k)] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; };
/** One greeting for every screen. */
export const greeting = h => h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
export const emptyDay = () => ({ well: false, top: [0, 1, 2].map(() => ({ t: '', done: false })) });
/** A planner day the way the API sends last night, today and tomorrow. w: the numbers of the glasses it has counted. */
export const nearDay = o => ({ well: !!o.ateWell, top: (o.top || []).slice(0, 3).map(x => ({ t: String(x?.t || ''), done: !!x?.done })), ...(o.closed > 0 ? { closed: +o.closed } : {}),
  water: +o.water || 0, sleep: o.sleep == null || o.sleep === '' ? null : +o.sleep, mood: +o.mood || 0, energy: +o.energy || 0, line: String(o.line || ''), wTick: !!o.wTick,
  todos: (o.todos || []).filter(Boolean).map(x => ({ id: String(x.id || ''), t: String(x.t || ''), done: !!x.done })), w: o._w || [] });
/** Sleep is kept in hours with two decimals, which is exact to the minute: 10h 54 is 10.9. hmOf: what stands in the two boxes. hrs: in words. */
export const hmOf = v => { if (v == null) return ['', '']; const t = Math.round(v * 60); return [String(Math.floor(t / 60)), String(t % 60 || '')]; };
export const hrs = v => { const [h, m] = hmOf(v); return h + 'h' + (m && ' ' + m.padStart(2, '0')); };
/** The two boxes read back. "10h54", "10:54" and "7.5" in the first one count too. null: both are empty. undefined: not a time. */
export function slept(h, m) {
  h = String(h ?? '').trim().toLowerCase().replace(',', '.'); m = String(m ?? '').trim(); if (!h && !m) return null;
  const all = /^(\d{1,2})\s*[h:]\s*(\d{1,2})?\s*(m|min)?$/.exec(h); if (all) { h = all[1]; m = all[2] || m; } else if (h.includes('.')) m = '';
  return /^\d{0,2}(\.\d+)?$/.test(h) && /^\d{0,3}$/.test(m) ? Math.min(24, Math.round((+h + m / 60) * 100) / 100) : undefined;
}
/** Two tasks are the same one when their words are. Same rule as carry_ in the API. */
const words = t => String(t ?? '').trim().toLowerCase().slice(0, 300);
export const sameTask = (a, b) => !!words(a) && words(a) === words(b);

/** What one change does to a day. The API follows the same rules in change_ and carry_. */
const CHANGE = {
  well: (d, o) => { d.well = o.v; }, top: (d, o) => { d.top[o.i][o.f] = o.v; }, set: (d, o) => { d[o.f] = o.v; },
  cup: (d, o) => { if (d.w?.includes(o.g)) return; d.w = [...(d.w || []), o.g]; d.water = Math.min(40, Math.max(0, (d.water || 0) + o.n)); },
  todo: (d, o) => { const x = d.todos?.find(y => y.id === o.x); if (x) x.done = o.v; },
  carry: (d, o) => {
    const todos = d.todos = d.todos || [], same = x => sameTask(x.t, o.t), open = x => same(x) && !x.done, t = o.t.trim().slice(0, 300);
    if (o.on) {
      if (d.top.some(same) || todos.some(same)) return;
      const i = o.todo ? -1 : d.top.findIndex(x => !words(x.t)); if (i < 0) todos.push({ id: o.g, t, done: false }); else d.top[i] = { t, done: false };
    } else { const i = d.top.findIndex(open), j = todos.findIndex(open); if (i >= 0) d.top[i] = { t: '', done: false }; else if (j >= 0) todos.splice(j, 1); }
  }
};

/** The saved copy with every waiting change on top: what the screen shows. */
export function applyOps(snap, ops) {
  const v = { ...snap, sessions: snap.sessions.map(s => s.slice()), days: structuredClone(snap.days || {}) };
  v.home = [...(snap.home || [])];
  if (snap.clean) v.clean = { ...snap.clean, days: [...snap.clean.days] };
  if (snap.habits) v.habits = snap.habits.map(h => ({ ...h, t: [...h.t] }));
  for (const o of ops) {
    if (o.type === 'log') { if (!v.sessions.some(s => s[1] === o.t && (s[2] === o.ts || s[0] === o.k))) v.sessions.push([o.k, o.t, o.ts]); }
    else if (o.type === 'unlog') v.sessions = v.sessions.filter(s => !(s[1] === o.t && Math.abs(s[2] - o.ts) < 5));
    else if (o.type === 'home') v.home = v.home.filter(k => k !== o.k).concat(o.v ? o.k : []);
    else if (o.type === 'tick') {
      const put = a => a.filter(k => k !== o.k).concat(o.on ? o.k : []), h = v.habits?.find(h => h.h === o.h);
      if (h) h.t = put(h.t); if (v.clean?.opt === o.h && (o.on || !h?.f.includes(o.k))) v.clean.days = put(v.clean.days);   // sent with the form: a tick taken back does not undo that
    } else if (CHANGE[o.type]) {
      const e = emptyDay(), d = v.days[o.k] = v.days[o.k] || e;
      d.top = e.top.map((x, i) => ({ ...x, ...(d.top || [])[i] }));
      CHANGE[o.type](d, o);
    }
  }
  return v;
}

export function byDay(sessions) { const m = {}; for (const [k, t] of sessions) (m[k] = m[k] || []).push(t); return m; }
export function weekCounts(sessions) { const m = {}; for (const [k] of sessions) { const w = monday(k); m[w] = (m[w] || 0) + 1; } return m; }

/** Weeks in a row that reached the goal. A week still under way never breaks the current streak. */
export function streaks(sessions, goal, today) {
  const w = weekCounts(sessions), now = monday(today), hit = k => (w[k] || 0) >= goal;
  let current = hit(now) ? 1 : 0;
  for (let k = addDays(now, -7); hit(k); k = addDays(k, -7)) current++;
  let best = current;
  for (const s of Object.keys(w)) if (hit(s) && !hit(addDays(s, -7))) { let n = 0; for (let k = s; hit(k); k = addDays(k, 7)) n++; best = Math.max(best, n); }
  return { current, best };
}

/** The week so far against the whole week before. clean is null until the Sheet has sent those days. */
export function recap(v, today) {
  const wk = monday(today), last = addDays(wk, -7), w = weekCounts(v.sessions), c = v.clean && (from => v.clean.days.filter(k => monday(k) === from && k <= today).length);
  return { home: (v.home || []).filter(k => monday(k) === wk && k <= today).length, n: w[wk] || 0, before: w[last] || 0, goal: v.goal, streak: streaks(v.sessions, v.goal, today).current, clean: c ? c(wk) : null, cleanBefore: c ? c(last) : null, todayOpen: !!c && !v.clean.days.includes(today) };
}

export function motivation(done, goal, streak, today) {
  const left = goal - done, daysLeft = 7 - dow(today);
  if (left <= 0) return done > goal ? `Goal hit, plus ${done - goal} extra. Strong week.` : 'Goal hit this week. Everything now is a bonus.';
  if (left > daysLeft) return 'This week got away. One session still counts.';
  if (left === 1) return streak ? `One more keeps your ${streak}-week streak alive.` : 'One more session and the week is yours.';
  if (!done) return streak ? `New week. Keep the ${streak}-week streak going.` : 'New week. One session gets it moving.';
  return `${done} down, ${left} to go. Keep the chain going.`;
}
