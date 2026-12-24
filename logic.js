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

/** The saved copy with every waiting change on top: what the screen shows. */
export function applyOps(snap, ops) {
  const v = { ...snap, sessions: snap.sessions.map(s => s.slice()), days: structuredClone(snap.days || {}) };
  v.home = [...(snap.home || [])];
  if (snap.clean) v.clean = { ...snap.clean, days: [...snap.clean.days] };
  for (const o of ops) {
    if (o.type === 'log') { if (!v.sessions.some(s => s[1] === o.t && (s[2] === o.ts || s[0] === o.k))) v.sessions.push([o.k, o.t, o.ts]); }
    else if (o.type === 'unlog') v.sessions = v.sessions.filter(s => !(s[1] === o.t && Math.abs(s[2] - o.ts) < 5));
    else if (o.type === 'home') v.home = v.home.filter(k => k !== o.k).concat(o.v ? o.k : []);
    else if (o.type === 'tick') { if (v.clean?.opt === o.h) v.clean.days = v.clean.days.filter(k => k !== o.k).concat(o.on ? o.k : []); }
    else {
      const e = emptyDay(), d = v.days[o.k] = v.days[o.k] || e;
      d.top = e.top.map((x, i) => ({ ...x, ...(d.top || [])[i] }));
      if (o.type === 'well') d.well = o.v; else d.top[o.i][o.f] = o.v;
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
