// Answers from the cache at once and refreshes it in the background: an update shows up the next time the app is opened.
const FILES = ['./', 'app.css', 'app.js', 'rules.js', 'classes.js', 'docx.js', 'spells.json', 'more.json', 'browse.json', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png', 'fonts/EBGaramond-regular.ttf', 'fonts/EBGaramond-bold.ttf', 'fonts/EBGaramond-boldItalic.ttf'];
self.addEventListener('install', e => e.waitUntil(caches.open('sheet').then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open('sheet').then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
    return fresh;
  }));
});
