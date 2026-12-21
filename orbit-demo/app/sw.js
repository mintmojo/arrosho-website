// Orbit demo: offline worker for the app (scope: orbit-demo/app/).
// Bump VERSION on every push, in step with js/version.js and ../plan/sw.js (see orbit-demo/README.md).
// The new version installs in the background. If that finishes right after the app opens, main.js reloads into it;
// otherwise it takes over on the next full close and reopen.
const VERSION = '0.1.4';
const CACHE = 'orbit-demo-app-' + VERSION;
const ASSETS = [
  './', './index.html', './app.css', './manifest.webmanifest', './qr.svg',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  './js/main.js', './js/store.js', './js/ui.js', './js/data.js', './js/home.js', './js/planpage.js', './js/newplan.js',
  './js/availability.js', './js/people.js', './js/me.js', './js/past.js', './js/tutorial.js', './js/version.js', './js/looks.js',
  '../shared/base.css', '../shared/cast.js', '../shared/link.js', '../shared/dom.js',
  '../fonts/space-grotesk.woff2', '../fonts/instrument-serif.woff2', '../fonts/instrument-serif-italic.woff2',
  '../fonts/instrument-sans.woff2', '../fonts/playfair-display-900.woff2'
];

self.addEventListener('install', e => {
  // cache: 'reload' skips the browser's HTTP cache, so a new worker never saves last version's files.
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('orbit-demo-app-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return; // version checks always go to the network
  if (req.mode === 'navigate' && url.pathname.startsWith(new URL('./', location.href).pathname)) {
    e.respondWith(caches.open(CACHE).then(c => c.match('./index.html')).then(hit => hit || fetch(req)));
    return;
  }
  // Only this worker's own cache: an older plan-page cache may still hold last version's shared files.
  e.respondWith(caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true })).then(hit => hit || fetch(req).then(res => {
    if (res.ok && url.pathname.includes('/orbit-demo/')) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
    return res;
  })));
});
