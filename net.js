// Talking to the Sheet, and the waiting list of quick-view changes. Used by both screens.
export const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
export const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
export const Q = 'lt.q.';
export const queue = () => Object.keys(localStorage).filter(k => k.startsWith(Q)).sort().map(read).filter(Boolean);

// An answer redraws the screen. While a finger is down it waits, or the tap would land on a button that was just replaced.
let down = 0;
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => { down = Date.now(); }, true);
  for (const e of ['pointerup', 'pointercancel']) document.addEventListener(e, () => setTimeout(() => { down = 0; }, 60), true);
}
const lifted = async () => { while (down && Date.now() - down < 3000) await new Promise(r => setTimeout(r, 30)); };

/** Keeps the app current: looks for a release at every open and return, then reloads once nobody is typing or tapping. Changes are on the device already, so nothing is lost. */
export function autoUpdate() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker, had = !!sw.controller; let reg, asked = Date.now(), due = false;
  const swap = () => { if (!due) return; const a = document.activeElement; if (down || document.querySelector('#modal.open') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox' && document.visibilityState === 'visible')) return void setTimeout(swap, 500); due = false; location.reload(); };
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
