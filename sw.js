// Opens the app from this device. A new release is fetched in the background, then the page switches to it.
const VERSION = '03824b6914e8';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'logic.js', 'icons.js', 'net.js', 'merge.js', 'ui.js', 'grow.js', 'evening.js', 'calendar.js', 'money.js', 'scene.js', 'native.css', 'scene.css', 'planner.html', 'planner.css', 'planner.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open('lt-' + VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  const old = (await caches.keys()).filter(k => k.startsWith('lt-') && k !== 'lt-' + VERSION); let stuck = false;
  for (const k of old) { const f = await (await caches.open(k)).match('net.js'); if (!f || !(await f.text()).includes('autoUpdate')) stuck = true; }
  await self.clients.claim();
  // Early versions cannot reload themselves, so their open pages are moved to the new one from here.
  if (stuck) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
  for (const k of old) await caches.delete(k);
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open('lt-' + VERSION).then(c => c.match(e.request.mode === 'navigate' ? (/planner\.html$/.test(new URL(e.request.url).pathname) ? 'planner.html' : './') : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
