// Finds what changed in a planner day, and puts changes on top of a newer copy.
// Same shape as mergeDoc_ in the API: {set, map, list, top}, and add for glasses of water.
const no = v => v == null || v === false;             // not there, empty or unticked: all the same, or a tick taken back would look like an edit
const same = (a, b) => no(a) ? no(b) : JSON.stringify(a) === JSON.stringify(b);
const plain = x => !!x && typeof x === 'object' && !Array.isArray(x);
const withIds = a => Array.isArray(a) && a.every(x => x && x.id);
export function diff(base, now, blank) {
  const p = {}, b = { ...blank, ...base }, put = (g, f, v) => { (p[g] = p[g] || {})[f] = v; };
  for (const f of Object.keys(now)) {
    if (f[0] === '_' || same(now[f], b[f])) continue;
    if (f === 'top') { now.top.forEach((x, i) => { const y = (b.top || [])[i] || {}, c = {}; for (const g of ['t', 'done']) if ((x[g] || '') !== (y[g] || '')) c[g] = x[g]; if (Object.keys(c).length) put('top', i, c); }); }
    else if (withIds(now[f]) && (b[f] == null || withIds(b[f]))) {
      const old = b[f] || [], up = now[f].filter(x => !same(x, old.find(y => y.id === x.id))), del = old.filter(y => !now[f].some(x => x.id === y.id)).map(y => y.id);
      if (up.length || del.length) put('list', f, { up, del });
    } else if (plain(now[f]) && (b[f] == null || plain(b[f]))) {
      const c = {}; for (const k of Object.keys(now[f])) if (!same(now[f][k], (b[f] || {})[k])) c[k] = now[f][k];
      if (Object.keys(c).length) put('map', f, c);
    } else put('set', f, now[f]);
  }
  return Object.keys(p).length ? p : null;
}
export function apply(doc, p) {
  const o = structuredClone(doc); if (!p) return o;
  Object.assign(o, structuredClone(p.set || {}));
  for (const f in p.map || {}) o[f] = { ...(plain(o[f]) ? o[f] : {}), ...p.map[f] };
  for (const f in p.list || {}) {
    const { up, del } = p.list[f]; let a = (Array.isArray(o[f]) ? o[f] : []).filter(x => !del.includes(x.id));
    for (const x of up) { const i = a.findIndex(y => y.id === x.id); if (i < 0) a.push(structuredClone(x)); else a[i] = structuredClone(x); } o[f] = a;
  }
  if (p.top) { o.top = [0, 1, 2].map(i => ({ t: '', done: false, ...(o.top || [])[i], ...p.top[i] })); }
  return o;
}

// What an untouched planner day and untouched settings look like: anything equal to this never needs sending.
export const AREAS = ['Mind', 'Body', 'Health', 'Money', 'Career', 'Family', 'Love', 'Growth'];
export const defaultSettings = () => ({ habits: [], waterTarget: 8, proteinTarget: 150, focusMin: 40, book: { title: '', pages: 0, total: 300 }, areas: Object.fromEntries(AREAS.map(a => [a, 5])), goals: [], look: {}, wins: {}, _t: 0 });
export const newDay = () => ({ dump: '', top: [0, 1, 2].map(() => ({ t: '', done: false })), plan: [], water: 0, sleep: null, habits: {}, gym: { trained: null, type: '' }, protein: 0, meals: 0, mood: 0, energy: 0, rit: {}, minDay: false, todos: [], line: '', focusSec: 0, blocks: [], _t: 0 });
/** What is kept on the device. A day the Sheet already has is stored once, not twice, and old ones stay in the Sheet only: a phone gives an app about 5 MB. */
export function pack(S, from) {
  const days = {}, base = {};
  for (const k in S.base || {}) if (k === 'settings' || k.slice(2) >= from) base[k] = S.base[k];
  for (const k in S.days) { const b = (S.base || {})['d-' + k]; if (!b || diff(b, S.days[k], newDay())) { days[k] = S.days[k]; if (b) base['d-' + k] = b; } }
  return { ...S, days, base };
}
export function unpack(S) {
  for (const x of ['days', 'base', 'at', 'taps']) S[x] = S[x] || {};
  for (const k in S.base) if (k !== 'settings' && !S.days[k.slice(2)]) S.days[k.slice(2)] = structuredClone({ ...newDay(), ...S.base[k] });
  for (const k in S.taps) if (docOf(S, k)?.water !== cups(S.base[k]?.water, S.taps[k])) delete S.taps[k];   // left behind by a version that did not know them
  return S;
}
export const blankOf = k => k === 'settings' ? defaultSettings() : newDay();

/* ---------- the newest edit of each thing wins, on every device, whenever it arrives ----------
   S is what the planner keeps on a device: settings, days, and base = what the Sheet had when it was last heard from. Two lists go with it:
   S.at    when each change that still waits was made: {document: {name: [time, mark of the value, 1 if it has to go]}}. The names are the ones the API keeps its own times under, in _f.
           Has to go: even if the value is back to what the Sheet had.
   S.taps  glasses of water that still wait: {document: [[own number, 1 or -1, 1 once sent]]}. The Sheet counts each number once.
   Sent is not saved: the answer can get lost, or the app was closed. So a thing that was sent keeps waiting until the Sheet has answered. */
const docOf = (S, k) => k === 'settings' ? S.settings : S.days[k.slice(2)];
const putDoc = (S, k, o) => { if (k === 'settings') S.settings = o; else S.days[k.slice(2)] = o; };
const cups = (n, taps) => (taps || []).reduce((s, [, v]) => Math.min(40, Math.max(0, s + v)), +n || 0);
const mark = v => { const s = no(v) ? '' : JSON.stringify(v); let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
/** The same change without the things that fail the test. */
function only(p, ok) {
  const q = {}, at = (g, f) => { q[g] = q[g] || {}; return q[g][f] = q[g][f] || {}; }; if (!p) return null;
  for (const f in p.set) if (ok(f === 'ateWell' ? 'well' : f, p.set[f])) (q.set = q.set || {})[f] = p.set[f];
  for (const f in p.map) for (const k in p.map[f]) if (ok(f + '.' + k, p.map[f][k])) at('map', f)[k] = p.map[f][k];
  for (const f in p.list) { const up = p.list[f].up.filter(x => ok(f + '.' + x.id, x)), del = p.list[f].del.filter(id => ok(f + '.' + id, null)); if (up.length || del.length) (q.list = q.list || {})[f] = { up, del }; }
  for (const i in p.top) for (const g in p.top[i]) if (ok(g + i, p.top[i][g])) at('top', i)[g] = p.top[i][g];
  return Object.keys(q).length ? q : null;
}
/** Adds one thing, by its name, to a change: as it is in the document o now. */
function put(p, o, n) {
  const at = (g, f, x) => { p[g] = p[g] || {}; return p[g][f] = p[g][f] || x; }, i = n.indexOf('.'), f = n.slice(0, i), k = n.slice(i + 1), m = /^(t|done)([012])$/.exec(n);
  if (m) at('top', m[2], {})[m[1]] = o.top[m[2]][m[1]];
  else if (i < 0) (p.set = p.set || {})[n === 'well' ? 'ateWell' : n] = o[n === 'well' ? 'ateWell' : n] ?? null;
  else if (plain(o[f])) at('map', f, {})[k] = o[f][k] ?? null;
  else { const x = (o[f] || []).find(y => y.id === k), l = at('list', f, { up: [], del: [] }); if (x) l.up.push(x); else l.del.push(k); }
}
/** What this device changed in a document and the Sheet did not confirm yet. */
export function changed(S, k) {
  const o = docOf(S, k); if (!o) return null;
  let p = diff(S.base[k] || {}, o, blankOf(k)); const w = S.taps[k], sent = Object.keys(S.at[k] || {}).filter(n => S.at[k][n][2] && n !== 'water');
  if (sent.length) { const has = new Set(); only(p, n => has.add(n)); for (const n of sent) if (!has.has(n)) put(p = p || {}, o, n); }
  return w ? { ...p, set: { ...p?.set, water: o.water }, add: { water: w.map(([id, n]) => [id, n]) } } : p;   // the total too, for an API that does not know single glasses yet
}
/** Notes when each change was made. A value that stayed the same keeps its time. An edit is newer than all this device had seen of that thing, even if its clock is slow. */
export function stamp(S, k, t) {
  const was = S.at[k] || {}, seen = S.base[k]?._f || {}, now = {}; let any = false;
  only(changed(S, k), (n, v) => { const m = mark(v), w = was[n]; now[n] = w && w[1] === m ? w : [Math.max(t, (seen[n] || 0) + 1, w ? w[0] + 1 : 0), m, ...(w && w[2] ? [1] : [])]; return any = true; });
  if (any) S.at[k] = now; else delete S.at[k];
}
/** One glass more or less, under its own number. Taking back one that never left this device needs no request at all. */
export function tap(S, k, n, id) {
  const o = docOf(S, k), w = S.taps[k] || [], was = o.water || 0, sure = was === cups(S.base[k]?.water, w), now = Math.min(40, Math.max(0, was + n));
  o.water = now; if (now === was) return;
  const i = w.findIndex(x => !x[2] && x[1] === -n); if (i < 0) w.push([id, n]); else w.splice(i, 1);
  if (sure && w.length && cups(S.base[k]?.water, w) === now) S.taps[k] = w; else delete S.taps[k];   // not sure: a total from a backup or from the version before still waits, and goes as a total
}
/** A document as it is sent: the change, and when each part of it was made. It counts as sent from now on, so save S before the request leaves. */
export function ready(S, k) {
  const p = changed(S, k); if (!p) return null;
  stamp(S, k, docOf(S, k)._t || Date.now()); const at = {}; for (const n in S.at[k]) { at[n] = S.at[k][n][0]; S.at[k][n][2] = 1; } for (const x of S.taps[k] || []) x[2] = 1;
  return { k, p, at };
}
/** The Sheet refused it, so nothing of it was saved. */
export const unsend = (S, k) => { for (const w of [...Object.values(S.at[k] || {}), ...(S.taps[k] || [])]) w.length = 2; };
/** The Sheet's copy o of a document arrived. What this device changed and the Sheet does not know yet goes on top of it. req: the request this copy is the answer to. */
export function land(S, k, o, req) {
  const b = S.base[k]; if (b && (b._t || 0) > (o._t || 0)) o = b;        // a newer copy was faster
  const f = o._f || {}, at = S.at[k] || {}, w = S.taps[k] || [], got = [...(o._w || []), ...(req?.p.add?.water || []).map(x => x[0])], left = w.filter(x => !got.includes(x[0]));
  const known = x => at[x] && Math.max(req?.at[x] || 0, f[x] || 0) >= at[x][0];      // the Sheet has this edit, or a newer one
  const n = apply({ ...blankOf(k), ...o }, only(changed(S, k), x => !(w.length && x === 'water') && !known(x)));
  for (const x in at) if (known(x)) delete at[x]; else at[x][2] = 1;     // it goes even if the Sheet happens to hold the same value: an older edit may still be on its way
  if (w.length) n.water = cups(o.water, left); if (left.length) S.taps[k] = left; else delete S.taps[k];
  S.base[k] = o; putDoc(S, k, n); stamp(S, k, o._t || Date.now()); return n;
}
/** Gives up this device's own changes of a document: it then shows what the Sheet has. */
export function drop(S, k) {
  const b = S.base[k]; delete S.at[k]; delete S.taps[k];
  if (b || k === 'settings') putDoc(S, k, apply({ ...blankOf(k), ...b }, null)); else delete S.days[k.slice(2)];
}
/** Another tab of this device kept its state o. This tab follows it. busy: it has changes of its own on their way, then both are kept: of each thing the newer edit, and every glass. */
export function join(S, k, o, busy) {
  const base = S.base[k], own = busy ? changed(S, k) : null, at = S.at[k] || {}, taps = S.taps[k] || [];
  for (const x of ['base', 'at', 'taps']) if (o[x][k]) S[x][k] = o[x][k]; else delete S[x][k];
  putDoc(S, k, docOf(o, k)); if (base && base._t > (S.base[k]?._t || 0)) land(S, k, base);      // this tab heard from the Sheet later
  if (!own) return;
  const f = S.base[k]?._f || {}, now = S.at[k] = S.at[k] || {}, w = S.taps[k] || [], left = taps.filter(x => !(S.base[k]?._w || []).includes(x[0]) && !w.some(y => y[0] === x[0]));
  putDoc(S, k, apply(docOf(S, k), only(own, x => { if ((x === 'water' && taps.length) || (at[x] && Math.max(now[x]?.[0] || 0, f[x] || 0) >= at[x][0])) return false; if (at[x]) now[x] = at[x]; return true; })));
  if (left.length) { S.taps[k] = [...w, ...left]; docOf(S, k).water = cups(S.base[k]?.water, S.taps[k]); }
  stamp(S, k, docOf(S, k)._t || Date.now());
}
