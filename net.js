// Talking to the Sheet, and the waiting list of quick-view changes. Used by both screens.
import { applyOps } from './logic.js';
import { diff, apply, blankOf, pack } from './merge.js';
export const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
export const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
export const Q = 'lt.q.';
export const queue = () => Object.keys(localStorage).filter(k => k.startsWith(Q)).sort().map(read).filter(Boolean);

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
  const swap = () => { if (!due) return; const a = document.activeElement; if (down || (document.visibilityState === 'visible' && Date.now() - touched < 4000) || document.querySelector('#modal.open') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox' && document.visibilityState === 'visible')) return void setTimeout(swap, 500); due = false; location.reload(); };
  sw.addEventListener('controllerchange', () => { if (had) { due = true; swap(); } });
  sw.register('sw.js', { updateViaCache: 'none' }).then(r => { reg = r; }).catch(() => {});
  const look = () => { if (reg && document.visibilityState === 'visible' && Date.now() - asked > 20000) { asked = Date.now(); reg.update().catch(() => {}); } };
  addEventListener('focus', look); document.addEventListener('visibilitychange', look); setInterval(look, 600000);
}

/** One request. Every change carries its own id, so giving up and sending again is always safe. */
export async function api(conf, body, ms = 25000, ctrl = new AbortController()) {
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(`https://script.google.com/macros/s/${conf.id}/exec`, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: conf.key, ...body }), signal: ctrl.signal, credentials: 'omit' });
    return await r.json();
  } finally { clearTimeout(t); await lifted(); }
}
/**
 * Closing the app or locking the phone: whatever still waits is sent at once, in requests the browser finishes after the page is gone.
 * No answer is awaited and nothing leaves the waiting list, so the next open sends it again and the Sheet recognises it.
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
  for (const o of ops) if (!o.tried) { o.tried = 1; write(Q + o.id, o); }
  return ops;
}
/** Removes the changes the Sheet confirmed. Returns the reasons for any it can never save. */
export function settle(ops, results = []) {
  const bad = [];
  for (const x of results) {
    const op = ops.find(o => o.id === x.id);
    if (!op) continue;
    if (x.st === 'bad') { write('lt.bad.' + op.id, op); bad.push(x.why); }
    const l = read('lt.last');
    if (x.st === 'dup' && l && l.ts === op.ts) write('lt.last', { ...l, ts: x.ts });
    localStorage.removeItem(Q + op.id);
  }
  return bad;
}
export const bare = ops => ops.map(({ tried, ...o }) => o);

/* ---------- what the full planner still has to send ---------- */
const P = 'lt.p.';
export const planQueue = () => Object.keys(localStorage).filter(k => k.startsWith(P)).sort().map(read).filter(o => o && !o.cancel);
/** Planner entries in the quick view's terms, so both screens show the same week at once. */
export const asOps = list => list.map(o => { const a = o.args || {}; return o.kind === 'workout' ? { type: o.undo ? 'unlog' : 'log', t: a.type, k: a.date, ts: a.ts } : o.kind === 'tick' ? { type: 'tick', h: a.habit, k: a.date, on: a.on } : null; }).filter(Boolean);
/** The Sheet confirmed a planner entry: the quick view's saved copy gets it too, instead of waiting for the next check. */
export function intoSnap(o) { const s = read('lt.snap'), ops = asOps([o]); if (s && ops.length) write('lt.snap', applyOps(s, ops)); }
export const entryBody = o => ({ ...(o.kind === 'tick' || o.kind === 'study' ? { ...o.args, action: 'plan.' + o.kind } : { action: 'plan.entry', kind: o.kind, args: o.args, ...(o.undo ? { undo: true } : {}) }), cid: o.cid });
let stuck = false;
/** Leaving the planner right after a tap used to leave that tap waiting until the planner was opened again. The quick view now sends it, unless a planner is open and does so itself. */
export async function leftovers(conf) {
  if (stuck || !navigator.locks || !(+localStorage.getItem('lt.pwait'))) return;
  await navigator.locks.request('lt-planner', { ifAvailable: true }, async free => {
    if (!free) return;
    const ask = async b => { const r = await api(conf, b); if (!r.ok && r.error !== 'refused') throw new Error(r.error); return r; };
    for (const o of planQueue()) { o.sent = true; write(P + o.n, o); const r = await ask(entryBody(o)); localStorage.removeItem(P + o.n); if (r.ok) intoSnap(o); }
    const S = read('lt.plan'), docs = []; if (S?.settings) {
      const base = S.base = S.base || {}, get = k => k === 'settings' ? S.settings : S.days[k.slice(2)];
      for (const k of ['settings', ...Object.keys(S.days || {}).map(d => 'd-' + d)]) { const p = diff(base[k] || {}, get(k), blankOf(k)); if (p) docs.push({ k, p }); }
      while (docs.length) {
        const r = await ask({ action: 'plan.save', docs: docs.splice(0, 40) }); if (!r.ok) { stuck = true; return; }
        for (const [k, , j] of r.store) { base[k] = JSON.parse(j); const o = apply({ ...blankOf(k), ...base[k] }, null); if (k === 'settings') S.settings = o; else S.days[k.slice(2)] = o; }
        write('lt.plan', pack(S, ''));
      }
    }
    localStorage.setItem('lt.pwait', '0');
  });
}
