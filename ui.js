// Shared by both screens: redraws that keep what is on screen, and the small celebrations.
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Makes el look like the given HTML by changing only what differs. Bars and rings then glide, and a tap never lands on a button that was just replaced. */
export function morph(el, html) { const t = document.createElement('template'); t.innerHTML = html; kids(el, t.content); }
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
  const tag = o.nodeName, was = o.getAttribute('value');
  for (const x of [...o.attributes]) if (!n.hasAttribute(x.name)) o.removeAttribute(x.name);
  for (const x of n.attributes) if (o.getAttribute(x.name) !== x.value) o.setAttribute(x.name, x.value);
  kids(o, n);
  if (tag === 'SELECT') o.selectedIndex = Math.max(0, [...o.options].findIndex(x => x.hasAttribute('selected')));
  if (tag !== 'INPUT') return;
  if (o.type === 'checkbox') { o.checked = n.hasAttribute('checked'); return; }
  const v = n.getAttribute('value') ?? '', a = o.dataset.a;
  // fields the app follows letter by letter always show the app's value; plain form fields keep what was typed until their value really changes
  if (a ? !(OWN.includes(a) && document.activeElement === o) : v !== (was ?? '')) if (o.value !== v) o.value = v;
}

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
/** The words next to the dot. */
export const saveText = (s, n) => s === 'bad' ? 'Code not accepted' : s === 'off' ? (n ? 'Offline, will save' : 'Offline') : n || s === 'busy' ? 'Syncing' : 'Saved';
