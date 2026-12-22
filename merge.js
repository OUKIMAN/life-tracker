// Finds what changed in a planner day, and puts changes on top of a newer copy.
// Same shape as mergeDoc_ in the API: {set, map, list, top}.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const plain = x => !!x && typeof x === 'object' && !Array.isArray(x);
const withIds = a => Array.isArray(a) && a.every(x => x && x.id);
export function diff(base, now, blank) {
  const p = {}, b = { ...blank, ...base }, put = (g, f, v) => { (p[g] = p[g] || {})[f] = v; };
  for (const f of Object.keys(now)) {
    if (f === '_t' || f === '_f' || same(now[f], b[f])) continue;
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
export const defaultSettings = () => ({ habits: [], waterTarget: 8, proteinTarget: 150, focusMin: 40, book: { title: '', pages: 0, total: 300 }, areas: Object.fromEntries(AREAS.map(a => [a, 5])), goals: [], look: {}, _t: 0 });
export const newDay = () => ({ dump: '', top: [0, 1, 2].map(() => ({ t: '', done: false })), plan: [], water: 0, sleep: null, habits: {}, gym: { trained: null, type: '' }, protein: 0, meals: 0, mood: 0, energy: 0, rit: {}, minDay: false, todos: [], line: '', focusSec: 0, blocks: [], _t: 0 });
/** What is kept on the device. A day the Sheet already has is stored once, not twice, and old ones stay in the Sheet only: a phone gives an app about 5 MB. */
export function pack(S, from) {
  const days = {}, base = {};
  for (const k in S.base || {}) if (k === 'settings' || k.slice(2) >= from) base[k] = S.base[k];
  for (const k in S.days) { const b = (S.base || {})['d-' + k]; if (!b || diff(b, S.days[k], newDay())) { days[k] = S.days[k]; if (b) base['d-' + k] = b; } }
  return { ...S, days, base };
}
export function unpack(S) {
  S.days = S.days || {}; S.base = S.base || {};
  for (const k in S.base) if (k !== 'settings' && !S.days[k.slice(2)]) S.days[k.slice(2)] = structuredClone({ ...newDay(), ...S.base[k] });
  return S;
}
export const blankOf = k => k === 'settings' ? defaultSettings() : newDay();
