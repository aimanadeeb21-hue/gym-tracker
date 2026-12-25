// Two jobs. It keeps a copy of the app on the device so it opens without internet,
// and it helps the rest timer alert you when the app is not on the screen.
// It never stores your gym data.
const CACHE = 'gym-tracker-app-1', RINGS = 'gym-tracker-rings';
const FILES = ['./', 'index.html', 'style.css', 'js/app.js', 'js/store.js', 'js/timer.js', 'js/icons.js', 'lib/qrcode.js', 'fonts/figtree.woff2', 'icons/icon-192.png', 'icons/badge.png', 'manifest.webmanifest'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(names => Promise.all(names.filter(n => n.startsWith('gym-tracker-') && n !== CACHE && n !== RINGS).map(n => caches.delete(n)))).then(() => self.clients.claim())
));

// Try the internet first so updates arrive by themselves. If it is slow or gone, use the saved copy.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const fresh = fetch(e.request, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return res;
  });
  fresh.catch(() => {});
  const saved = () => caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }));
  e.respondWith(Promise.race([fresh, new Promise((_, no) => setTimeout(no, 3000))]).catch(() => saved().then(hit => hit || fresh)));
});

/* ---------- rest timer ---------- */

let resting = '';
self.addEventListener('message', e => {
  const m = e.data || {};
  if (m.type === 'stop') { resting = ''; e.waitUntil(clear()); }
  if (m.type === 'rest') { resting = m.id; e.waitUntil(clear().then(() => wait(m.end - Date.now())).then(() => ring(m))); }
});
const wait = ms => new Promise(ok => setTimeout(ok, Math.max(0, ms)));
const clear = () => self.registration.getNotifications({ tag: 'rest' }).then(list => list.forEach(n => n.close()));

async function ring(m) {
  if (resting !== m.id) return;
  const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (open.some(c => c.visibilityState === 'visible' && c.url.startsWith(self.registration.scope))) return;
  if (self.Notification && Notification.permission === 'granted') {
    await self.registration.showNotification('Rest over', { body: m.body, tag: 'rest', icon: 'icons/icon-192.png', badge: 'icons/badge.png' });
    const c = await caches.open(RINGS);
    for (const old of await c.keys()) await c.delete(old);
    await c.put('ring-' + m.id, new Response(String(Date.now())));
  }
}
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const app = list.find(c => c.url.startsWith(self.registration.scope));
    return app ? app.focus() : self.clients.openWindow('./');
  }));
});
