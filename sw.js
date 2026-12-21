// Opens the app from this device. A new release is fetched in the background and used at the next open.
const VERSION = '6a07c2fc5ff9';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'logic.js', 'icons.js', 'net.js', 'merge.js', 'planner.html', 'planner.css', 'planner.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open('lt-' + VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('lt-') && k !== 'lt-' + VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open('lt-' + VERSION).then(c => c.match(e.request.mode === 'navigate' ? (/planner\.html$/.test(new URL(e.request.url).pathname) ? 'planner.html' : './') : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
