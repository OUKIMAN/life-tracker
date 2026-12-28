// Talking to the Sheet, and the waiting list of quick-view changes. Used by both screens.
import { applyOps, nearDay, keyOf, addDays } from './logic.js';
import { changed, ready, land, unsend, drop, pack, unpack, apply, newDay } from './merge.js';
export const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
export const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
/** Where a change waits. The evening card's own kinds have a drawer apart: a version of the app from before does not know them, and then leaves them waiting instead of stumbling over them. */
export const slot = o => (/^(log|unlog|home|well|top)$/.test(o.type) ? 'lt.q.' : 'lt.e.') + o.id;
/** The name of what a change is about, the one the Sheet keeps its time under. '' for a glass or a moved task: those add up. */
export const partOf = o => o.type === 'top' ? o.f + o.i : o.type === 'set' ? o.f : o.type === 'well' ? 'well' : o.type === 'todo' ? 'todos.' + o.x : '';
export const isChange = k => /^lt\.[qe]\./.test(k || '');
export const queue = () => Object.keys(localStorage).filter(isChange).sort((a, b) => a.slice(5) < b.slice(5) ? -1 : 1).map(read).filter(Boolean);

// An answer redraws the screen. While a finger is down it waits, or the tap would land on a button that was just replaced.
let down = 0, touched = 0;
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => { down = touched = Date.now(); }, true);
  for (const e of ['pointerup', 'pointercancel']) document.addEventListener(e, () => setTimeout(() => { down = 0; }, 60), true);
}
const lifted = async () => { while (down && Date.now() - down < 3000) await new Promise(r => setTimeout(r, 30)); };

/** Keeps the app current: looks for a release at every open and return, then reloads once nobody is typing or tapping. Changes are on the device already, so nothing is lost. */
export function autoUpdate() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker, had = !!sw.controller; let reg, asked = Date.now(), due = false;
  const swap = () => { if (!due) return; const a = document.activeElement; if (down || (document.visibilityState === 'visible' && Date.now() - touched < 4000) || document.querySelector('#modal.open,dialog[open]') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox' && document.visibilityState === 'visible')) return void setTimeout(swap, 500); due = false; location.reload(); };
  sw.addEventListener('controllerchange', () => { if (had) { due = true; swap(); } });
  sw.register('sw.js', { updateViaCache: 'none' }).then(r => { reg = r; }).catch(() => {});
  const look = () => { if (reg && document.visibilityState === 'visible' && Date.now() - asked > 20000) { asked = Date.now(); reg.update().catch(() => {}); } };
  addEventListener('focus', look); document.addEventListener('visibilitychange', look); setInterval(look, 600000);
}

/** Why a request did not work. 'net': no connection. 'slow': Google can be reached but gave no usable answer. 'sheet': the script answered, but the Sheet could not take it. 'app': a fault of ours. */
export class Failed extends Error { constructor(kind, why = '') { super(why || kind); this.kind = kind; this.why = why; } }
export const asFault = e => e instanceof Failed ? e : new Failed('app', String(e?.message || e || ''));
/** Google's own error page looks like a lost connection to a web page: the browser hides both. One empty request tells them apart. */
const reachable = () => navigator.onLine === false ? Promise.resolve(false) : fetch('https://script.google.com/generate_204', { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout?.(5000) }).then(() => true, () => false);
/** One request. Every change carries its own id, so giving up and sending again is always safe. */
export async function api(conf, body, ms = 25000, ctrl = new AbortController()) {
  let late = false; const t = setTimeout(() => { late = true; ctrl.abort(); }, ms);
  try {
    const r = await fetch(`https://script.google.com/macros/s/${conf.id}/exec`, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: conf.key, ...body }), signal: ctrl.signal, credentials: 'omit' });
    return await r.json();
  } catch (e) {
    if (late) throw new Failed('slow');
    if (ctrl.signal.aborted) throw e;                // our own doing: a change goes first
    throw e instanceof SyntaxError || await reachable() ? new Failed('slow', 'Google can be reached, but it gave no answer to this request.') : new Failed('net');
  } finally { clearTimeout(t); await lifted(); }
}

/* ---------- changes the Sheet refused: kept on this device, with the reason, until they are sent again or removed by hand ---------- */
const BAD = 'lt.bad.';
/** False when this device has no room left: then the change has to stay on the waiting list. */
export const hold = (id, change, why) => { try { write(BAD + id, { ...change, why, held: Date.now() }); return true; } catch { return false; } };
export const release = id => localStorage.removeItem(BAD + id);
export const refused = () => Object.keys(localStorage).filter(k => k.startsWith(BAD)).sort().map(k => { const o = read(k); return o && typeof o === 'object' ? { ...o, key: k.slice(BAD.length) } : null; }).filter(Boolean);
/** The very change the Sheet refused for this day. It is not sent again by itself, only when the day changes or on request. */
export const isHeld = (k, p) => { const x = read(BAD + k); return !!x && JSON.stringify(x.p) === JSON.stringify(p); };
export const plainChange = ({ key, why, held, ...change }) => change;
/** When the oldest change that still waits was made. 0 when none waits. lt.since holds the planner days. */
export const waitingSince = () => { const t = [...queue().map(o => parseInt(o.id, 10)), ...planQueue().map(o => parseInt(o.n, 10)), ...Object.values(read('lt.since') || {})].filter(x => x > 0); return t.length ? Math.min(...t) : 0; };
/**
 * Closing the app or locking the phone: whatever still waits is sent at once, in requests the browser finishes after the page is gone.
 * No answer is awaited and nothing leaves the waiting list, so the next open sends it again. The Sheet recognises it by its number or by the time it was made, and keeps what is newer.
 * waiting() gives the request bodies. Moving between our own two screens is not leaving: the next screen sends the list itself.
 */
export function onLeave(conf, waiting) {
  let gone = false, link = 0;
  document.addEventListener('click', e => { const a = e.target.closest?.('a[href]'); if (a && a.pathname !== location.pathname) link = Date.now(); }, true);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') gone = false; else leave(); });
  addEventListener('pageshow', () => { gone = false; }); addEventListener('pagehide', leave);
  function leave() {
    const c = conf(); if (gone || !c || Date.now() - link < 1500) return; gone = true;
    let room = 50000;                                // browsers allow 64 KB in all for these
    for (const b of waiting().slice(0, 8)) {
      const body = JSON.stringify({ key: c.key, ...b }); if ((room -= new Blob([body]).size) < 0) break;
      try { fetch(`https://script.google.com/macros/s/${c.id}/exec`, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, credentials: 'omit', keepalive: true }).catch(() => {}); } catch {}
    }
  }
}
/** Marks changes as sent and returns them in the form the Sheet expects. */
export function take() {
  const ops = queue().slice(0, 100);
  for (const o of ops) if (!o.tried) { o.tried = 1; write(slot(o), o); }
  return ops;
}
/** Why the Money Tracker could not take an expense, when that is so. */
export const later = (results = []) => results.find(x => x.st === 'later')?.why;
/** The newest copy. Money is only sent when it was asked for or changed, so the last one known stays. */
export const keepMoney = (fresh, old) => { const n = fresh.money, o = old?.money; return { ...fresh, money: !n ? o : n.why ? { ...o, why: n.why } : n }; };
/** Removes the changes the Sheet confirmed. Returns the reasons for any it can never save. */
export function settle(ops, results = []) {
  const bad = [];
  for (const x of results) {
    const op = ops.find(o => o.id === x.id);
    if (!op || x.st === 'later') continue;           // the Money Tracker was out of reach: it waits for the next try
    if (x.st === 'bad') { if (!hold(op.id, op, x.why)) continue; bad.push(x.why); }
    const l = read('lt.last');
    if (x.st === 'dup' && l && l.ts === op.ts) write('lt.last', { ...l, ts: x.ts });
    localStorage.removeItem(slot(op));
  }
  return bad;
}
export const bare = ops => ops.map(({ tried, ...o }) => o);

/* ---------- what the full planner still has to send ---------- */
const P = 'lt.p.';
export const planQueue = () => Object.keys(localStorage).filter(k => k.startsWith(P)).sort().map(read).filter(o => o && !o.cancel);
/** Planner entries in the quick view's terms, so both screens show the same week at once. */
export const asOps = list => list.map(o => { const a = o.args || {}; return o.kind === 'workout' ? { id: o.n, type: o.undo ? 'unlog' : 'log', t: a.type, k: a.date, ts: a.ts } : o.kind === 'tick' ? { id: o.n, type: 'tick', h: a.habit, k: a.date, on: a.on } : null; }).filter(Boolean);
/** The Sheet confirmed a planner entry: the quick view's saved copy gets it too, instead of waiting for the next check. */
export function intoSnap(o) { const s = read('lt.snap'), ops = asOps([o]); if (s && ops.length) write('lt.snap', applyOps(s, ops)); }
const near = k => { const T = keyOf(new Date()); return k >= addDays(T, -2) && k <= addDays(T, 1); };
/** The same for a planner day, when the Sheet's copy of it is newer than the quick view's. */
export function dayIntoSnap(id, o) { const s = read('lt.snap'), k = id.slice(2); if (s?.days && near(k) && o._t > s.now) { s.days[k] = nearDay(o); try { write('lt.snap', s); } catch {} } }
let plan = null, own = {}, times = {};
/** The saved copy with everything on top that waits on this device: ops, and what the planner changed. Of one thing the later change wins, wherever it was made. */
export function withWaiting(snap, ops) {
  const now = +localStorage.getItem('lt.pwait') ? localStorage.getItem('lt.plan') : null;
  if (now !== plan) { plan = now; own = {}; times = {}; const S = now && read('lt.plan'); if (S?.settings) { unpack(S); for (const k in S.days) { const p = near(k) && changed(S, 'd-' + k); if (p) { own[k] = p; times[k] = S.at['d-' + k] || {}; } } } }
  const days = { ...snap.days };
  for (const k in own) {
    const was = days[k] || {}, had = was.w || [], p = own[k], o = apply({ ...newDay(), ...was, ateWell: was.well, _w: had }, p);
    if (p.add) { const left = p.add.water.filter(x => !had.includes(x[0])); o._w = [...had, ...left.map(x => x[0])]; o.water = left.reduce((n, x) => Math.min(40, Math.max(0, n + x[1])), was.water || 0); }
    days[k] = nearDay(o);
  }
  return applyOps({ ...snap, days }, [...asOps(planQueue()), ...ops].filter(o => !(times[o.k]?.[partOf(o)]?.[0] > o.at)).sort((a, b) => a.id < b.id ? -1 : 1));
}
export const entryBody = o => ({ ...(o.kind === 'tick' || o.kind === 'study' || o.kind === 'course' ? { ...o.args, action: 'plan.' + o.kind } : { action: 'plan.entry', kind: o.kind, args: o.args, ...(o.undo ? { undo: true } : {}) }), cid: o.cid });
/** Leaving the planner right after a tap used to leave that tap waiting until the planner was opened again. The quick view now sends it, unless a planner is open and does so itself. */
export async function leftovers(conf) {
  if (!navigator.locks || !(+localStorage.getItem('lt.pwait'))) return;
  await navigator.locks.request('lt-planner', { ifAvailable: true }, async free => {
    if (!free) return;
    const ask = async b => { const r = await api(conf, b); if (!r.ok && r.error !== 'refused') throw new Failed('sheet', r.why); return r; };
    let left = 0;                                    // refused, and this device has no room to set them apart
    for (const o of planQueue()) { o.sent = true; write(P + o.n, o); const r = await ask(entryBody(o)); if (r.ok) { if (!r.older) intoSnap(o); } else if (!hold(o.n, o, r.why)) { left++; continue; } localStorage.removeItem(P + o.n); }
    const S = read('lt.plan'), docs = [], keep = () => { try { write('lt.plan', pack(S, '')); } catch {} }; if (S?.settings) {   // no room to keep it: then the same is sent once more, and the Sheet knows it
      unpack(S); for (const k of ['settings', ...Object.keys(S.days).map(d => 'd-' + d)]) { const p = changed(S, k); if (p && !isHeld(k, p)) docs.push(ready(S, k)); }
      let size = 40; if (docs.length) keep();        // from here on they count as sent
      while (docs.length) {
        const part = docs.splice(0, size), r = await ask({ action: 'plan.save', docs: part });
        if (!r.ok) { if (part.length > 1) { docs.unshift(...part); size = 1; } else { const [{ k }] = part; unsend(S, k); const p = changed(S, k); if (!p) release(k); else if (!hold(k, { k, p }, r.why)) left++; keep(); } continue; }   // one day it cannot take must not hold back the others
        for (const [k, , j] of r.store) { const o = JSON.parse(j); release(k); land(S, k, o, part.find(d => d.k === k)); dayIntoSnap(k, o); }
        keep();
      }
    }
    localStorage.setItem('lt.pwait', String(left)); if (!left) localStorage.removeItem('lt.since');
  });
}
/** Today's part of the panel. A planner open elsewhere keeps its own list, so it has to do this itself: then the answer is false. */
export const noPlanner = fn => navigator.locks ? navigator.locks.request('lt-planner', { ifAvailable: true }, async free => { if (!free) return false; await fn(); return true; }) : Promise.resolve(false);
/** Back on the waiting list. Today sends it with everything else. */
export async function sendAgain(x) {
  const o = plainChange(x);                          // its place is freed first: a full device has no room for both
  if (x.type) { release(x.key); write(slot(o), o); return true; }
  return noPlanner(() => { release(x.key); if (x.kind) write(P + o.n, o); localStorage.setItem('lt.pwait', String((+localStorage.getItem('lt.pwait') || 0) + 1)); });
}
/** Removed for good. For a planner day this device then shows what the Sheet has. */
export async function forget(x) {
  if (x.p && !await noPlanner(() => { const S = read('lt.plan'); if (S?.settings) { drop(unpack(S), x.k); write('lt.plan', pack(S, '')); } })) return false;
  release(x.key); return true;
}
