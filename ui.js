// Shared by both screens: redraws that keep what is on screen, the small celebrations, and what the save status says.
import { nice, keyOf, addDays, hrs } from './logic.js';
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Makes el look like the given HTML by changing only what differs. Bars and rings then glide, and a tap never lands on a button that was just replaced. */
export function morph(el, html) {
  const t = document.createElement('template'), svg = el.namespaceURI === 'http://www.w3.org/2000/svg';
  t.innerHTML = svg ? `<svg>${html}</svg>` : html;   // read outside an <svg>, shapes are unknown tags and nothing is drawn
  kids(el, svg ? t.content.firstChild : t.content);
}
function kids(a, b) {
  const want = [...b.childNodes]; let i = 0;
  for (const n of want) {
    const o = a.childNodes[i++];
    if (!o) a.appendChild(n);
    else if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) a.replaceChild(n, o);
    else if (n.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; }
    else one(o, n);
  }
  while (a.childNodes.length > want.length) a.lastChild.remove();
}
const OWN = ['tmin', 'bpages', 'btotal'];   // read when typing ends, so never overwritten while being typed
function one(o, n) {
  const tag = o.nodeName, area = tag === 'TEXTAREA', was = area ? o.defaultValue : o.getAttribute('value'), v = area ? n.defaultValue : n.getAttribute('value') ?? '';   // read before the text of n moves over
  for (const x of [...o.attributes]) if (!n.hasAttribute(x.name)) o.removeAttribute(x.name);
  for (const x of n.attributes) if (o.getAttribute(x.name) !== x.value) o.setAttribute(x.name, x.value);
  kids(o, n);
  if (tag === 'SELECT') o.selectedIndex = Math.max(0, [...o.options].findIndex(x => x.hasAttribute('selected')));
  if (tag !== 'INPUT' && !area) return;
  if (o.type === 'checkbox') { o.checked = n.hasAttribute('checked'); return; }
  if (o === document.activeElement && o.parentNode?.className === 'hm') return;   // hours and minutes are one answer: they are put right when the typing ends
  const a = o.dataset.a;
  // fields the app follows letter by letter always show the app's value; plain form fields keep what was typed until their value really changes
  if (a ? !(OWN.includes(a) && document.activeElement === o) : v !== (was ?? '')) if (o.value !== v) o.value = v;
  if (area && fitted(o)) o.parentNode.dataset.v = o.value;
}

/**
 * A one-line field that grows with its text: <span class="fit" data-v="text"><textarea rows="1">text</textarea></span>.
 * The span draws the same text unseen and takes the height it needs (native.css), so nothing is measured. Enter ends the typing, and pasted lines become one.
 */
const fitted = t => t.nodeName === 'TEXTAREA' && t.parentNode?.classList?.contains('fit');
export const fit = (t, v) => { t.value = v; t.parentNode.dataset.v = v; };
document.addEventListener('input', e => {
  const t = e.target; if (!fitted(t)) return;
  if (/[\r\n]/.test(t.value)) { const one = s => s.replace(/[ \t]*[\r\n]+[ \t]*/g, ' '), at = one(t.value.slice(0, t.selectionStart)).length; t.value = one(t.value); t.setSelectionRange(at, at); }
  t.parentNode.dataset.v = t.value;
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && fitted(e.target)) { e.preventDefault(); e.target.blur(); } }, true);

/** Hours and minutes: what stands in the box is selected, so typing replaces it. */
document.addEventListener('focusin', e => { const t = e.target; if (t.parentNode?.className !== 'hm' || !t.value) return; const was = t.value; setTimeout(() => { if (document.activeElement === t && t.value === was) t.select(); }); });   // never what was typed meanwhile

/** A short tick you can feel. Only Android phones offer this to web apps; iPhones do not. */
export function buzz(p = 8) { try { navigator.vibrate?.(p); } catch {} }

export function confetti() {
  if (still()) return;
  const box = document.createElement('div'), cs = ['#a78bfa', '#c4b5fd', '#ffffff', '#f472b6', '#fbbf24']; box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 40; i++) {
    const p = document.createElement('i'), s = p.style; s.left = Math.random() * 100 + '%'; s.background = cs[i % cs.length]; s.animationDelay = Math.random() * .3 + 's';
    s.setProperty('--x', Math.random() * 160 - 80 + 'px'); s.setProperty('--r', Math.random() * 720 - 360 + 'deg'); box.appendChild(p);
  }
  document.body.appendChild(box); setTimeout(() => box.remove(), 2700);
}
/** The third session of the week. Never blocks a tap, and shows once per week on each device. */
export function weekWin(week, before, done, goal, streak) {
  if (before == null || before >= goal || done < goal) return;
  try { if (localStorage.getItem('lt.win') === week) return; localStorage.setItem('lt.win', week); } catch {}
  const w = document.createElement('div'); w.className = 'win'; w.setAttribute('role', 'status');
  w.innerHTML = '<div><svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="42"/><path d="M29 49l13 13 26-27"/></svg><b></b><span></span></div>';
  w.querySelector('b').textContent = `${done} of ${goal}`;
  w.querySelector('span').textContent = streak > 1 ? `Week complete. ${streak} weeks in a row.` : 'Week complete.';
  document.body.appendChild(w); confetti(); buzz([12, 60, 12, 60, 24]); setTimeout(() => w.classList.add('out'), 2300); setTimeout(() => w.remove(), 2700);
}

/** Small things a page needs to feel like an app on iPhone. */
export function native() {
  document.addEventListener('touchstart', () => {}, { passive: true });                     // iOS shows pressed buttons only when someone listens
  document.addEventListener('focusout', () => setTimeout(() => { if (!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) scrollTo(scrollX, scrollY); }, 60));   // iOS can leave the page shifted after the keyboard closes
  if ('switch' in HTMLInputElement.prototype) document.querySelectorAll('input[switch]').forEach(e => e.classList.replace('chk', 'sw'));
}

/* ---------- the save status ---------- */
const FAULT = {   // next to the dot, title of the panel, what happens next
  net: ['Offline', 'No connection', 'They leave by themselves when the connection is back.'],
  slow: ['No answer', 'Google does not answer', 'The app keeps trying by itself.'],
  sheet: ['Sheet problem', 'The Sheet has a problem', 'The app tries again by itself, about once a minute.'],
  app: ['Problem', 'Something went wrong in the app', 'The app tries again by itself.'],
  key: ['Code not accepted', 'Your code was not accepted', 'Close this, tap the status and connect again.']
};
const some = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** The words next to the dot, and its colour. n changes wait, bad were refused. */
export function pill(s, n, fault, bad) {
  if (s === 'bad') return [FAULT.key[0], 'bad'];
  if (s === 'off') return [(FAULT[fault?.kind] || FAULT.net)[0] + (n ? `, ${n} waiting` : ''), /sheet|app/.test(fault?.kind) ? 'bad' : 'off'];
  return n || s === 'busy' ? ['Syncing', 'busy'] : bad ? [bad + ' not saved', 'bad'] : ['Saved', ''];
}
/** For a message in passing. */
export const faultText = f => f.why || { net: 'No connection.', slow: 'Google did not answer in time.', sheet: 'The Sheet could not take it just now.' }[f.kind] || 'Something went wrong in the app.';
const clock = t => { const d = new Date(t), k = keyOf(d), T = keyOf(new Date()); return (k === T ? '' : k === addDays(T, -1) ? 'yesterday ' : nice(k) + ' ') + d.toTimeString().slice(0, 5); };
const onDay = k => /^\d{4}-\d\d-\d\d$/.test(k) ? nice(k) : 'unknown day';
const PARTS = { dump: 'Clear your head', top: 'priorities', todos: 'to-dos', blocks: 'time blocks', plan: 'time blocks', water: 'water', sleep: 'sleep', mood: 'mood', energy: 'energy', line: 'one line a day', closed: 'evening closed', rit: 'rituals', minDay: 'minimum day', focusSec: 'focus time', ateWell: 'ate clean', goals: 'goals', areas: 'life areas', book: 'book', look: 'pictures', wins: 'win of the week' };
/** A change in words. It comes from Today (type), from the planner's buttons (kind), or is a planner day (p). */
export function inWords(x) {
  if (x.type) { const d = onDay(x.k), i = 'Priority ' + (x.i + 1); return { spend: `${x.a} MAD, ${x.w || x.c}, ${d}`, unspend: `Removing ${x.e?.[2]} MAD, ${x.e?.[1]}`, tick: `${x.h} ${x.on ? 'ticked' : 'unticked'}, ${d}`, cup: `Water ${x.n > 0 ? '+' : '−'}${Math.abs(x.n)}, ${d}`, todo: `To-do ${x.v ? 'done' : 'not done'}, ${d}`, carry: `“${x.t}” ${x.on ? 'moved to' : 'taken off'} ${d}`, set: `${{ mood: `Mood ${x.v} of 5`, energy: `Energy ${x.v} of 5`, sleep: x.v == null ? 'Sleep cleared' : `Sleep ${hrs(x.v)}`, line: `One line: “${x.v}”`, closed: 'Evening closed' }[x.f] || 'Water habit'}, ${d}`, log: `${x.t}, ${d}`, unlog: `Removing ${x.t}, ${d}`, home: `Home workout ${x.v ? 'added' : 'removed'}, ${d}`, well: `Ate clean ${x.v ? 'ticked' : 'unticked'}, ${d}`, top: x.f === 't' ? `${i}, ${d}: “${x.v}”` : `${i} ${x.v ? 'done' : 'not done'}, ${d}` }[x.type] || `A change, ${d}`; }
  if (x.kind) { const a = x.args || {}, d = onDay(a.date); return (x.undo ? 'Removing ' : '') + (x.kind === 'tick' ? `${a.habit} ${a.on ? 'ticked' : 'unticked'}, ${d}` : x.kind === 'study' ? `${a.course}, ${a.hours} h, ${d}` : x.kind === 'course' ? x.label : `${String(x.label || x.kind).replace(/ \(.*\)$/, '')}, ${d}`); }
  const p = x.p || {}, parts = [...new Set(['set', 'map', 'list'].flatMap(g => Object.keys(p[g] || {})).concat(p.top ? 'top' : []).map(f => PARTS[f]).filter(Boolean))];
  return `${x.k === 'settings' ? 'Goals and settings' : onDay(String(x.k).slice(2))}${parts.length ? ': ' + parts.join(', ') : ''}`;
}
const asText = x => { const { key, why, held, ...raw } = x; return `Life Tracker, not saved\n${inWords(x)}\nReason: ${reason(why)}\n${JSON.stringify(raw)}`; };
const reason = w => w ? w[0].toUpperCase() + w.slice(1).replace(/([^.?!])$/, '$1.') : 'The reason was not kept.';
const safe = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

let redraw = null, shut = () => {};
/** The panel shows what is true now, also while it is open. */
export const panelNow = () => redraw?.();
/** Behind the status: how many changes wait and since when, why, and every refused change. get() gives the facts; act = { now, again, forget }. */
export function statusPanel(get, act) {
  if (document.querySelector('.say[open]')) return;
  shut();                                                                    // closed with Esc a moment ago
  const d = document.createElement('dialog'), close = shut = () => { if (!d.isConnected) return; if (d.open) d.close(); d.remove(); redraw = null; };   // the browser's own 'close' message can come late, after the next tap
  let busy = false, sure = '', text = '', note = ''; d.className = 'say'; d.tabIndex = -1; d.setAttribute('aria-label', 'Save status');
  redraw = () => {
    const { n, since, fault, bad } = get(), F = fault && (FAULT[fault.kind] || FAULT.app);
    morph(d, `<div><h2>${F ? F[1] : n ? `Sending ${some(n, 'change')}` : bad.length ? `${some(bad.length, 'change')} not saved` : 'Everything is saved'}</h2>` +
      (F && fault.why ? `<p><b>${safe(fault.why)}</b></p>` : F && fault.kind === 'sheet' ? '<p><b>Google answered, but the Sheet could not take it just now.</b></p>' : '') +
      (n ? `<p>${some(n, 'change')} ${n === 1 ? 'waits' : 'wait'} on this device${since ? `, ${n === 1 ? '' : 'the oldest '}since ${clock(since)}` : ''}. ${F ? n === 1 ? F[2].replace('They leave by themselves', 'It leaves by itself') : F[2] : ''}</p>` : F ? '<p>Nothing waits on this device. You see the last copy of your Sheet.</p>' : '') +
      (bad.length ? `<p>${F || n ? `${some(bad.length, 'change')} ${bad.length === 1 ? 'was' : 'were'} refused by the Sheet. ` : ''}Kept on this device until you send ${bad.length === 1 ? 'it' : 'them'} again or remove ${bad.length === 1 ? 'it' : 'them'}.</p>` : '') +
      bad.map(x => `<section><b>${safe(inWords(x))}</b><p>${safe(reason(x.why))}${x.held ? ` <small>Refused ${clock(x.held)}</small>` : ''}</p><div><button data-x="again" data-k="${safe(x.key)}">Try again</button><button data-x="copy" data-k="${safe(x.key)}">Copy</button><button data-x="drop" data-k="${safe(x.key)}">${sure === x.key ? 'Tap again to remove' : 'Remove'}</button></div>${text === x.key ? `<textarea readonly rows="4" aria-label="Text of the change">${safe(asText(x))}</textarea>` : ''}</section>`).join('') +
      `<p role="status">${safe(note)}</p><div class="end"><button data-x="close">Close</button>${F || n ? `<button data-x="now" class="main" ${busy ? 'disabled' : ''}>${busy ? 'Trying' : 'Try now'}</button>` : ''}</div></div>`);
  };
  d.addEventListener('click', async e => {
    if (e.target === d) return close();                                      // beside the panel
    const b = e.target.closest('[data-x]'), a = b?.dataset.x, x = b && get().bad.find(y => y.key === b.dataset.k); if (!b) return; note = '';
    if (a !== 'drop') sure = '';
    if (a === 'close') return close();
    if (a === 'now') { busy = true; redraw?.(); try { await act.now(); } finally { busy = false; } }
    else if (!x) { }
    else if (a === 'copy') { try { await navigator.clipboard.writeText(asText(x)); text = ''; note = 'Copied.'; } catch { text = x.key; note = 'This browser did not allow copying. Select the text and copy it.'; } }
    else if (a === 'drop' && sure !== x.key) sure = x.key;
    else { sure = ''; if (await (a === 'again' ? act.again(x) : act.forget(x)) === false) note = 'Your planner is open in another tab. Do this from there.'; else if (a === 'drop') note = 'Removed.'; }
    redraw?.();
  });
  d.addEventListener('close', close);                                        // Esc, or the back gesture
  document.body.appendChild(d); redraw(); d.showModal(); d.focus();         // the panel itself, so no button looks chosen
}
