// Orbit demo: offline worker for the plan link page (scope: orbit-demo/plan/).
// Keep VERSION in step with app/sw.js and app/js/version.js (see orbit-demo/README.md).
const VERSION = '0.1.0';
const CACHE = 'orbit-demo-plan-' + VERSION;
const ASSETS = [
  './', './plan.js', './card.png',
  '../shared/base.css', '../shared/cast.js', '../shared/link.js', '../shared/dom.js',
  '../fonts/instrument-serif.woff2', '../fonts/instrument-serif-italic.woff2', '../fonts/instrument-sans.woff2', '../fonts/space-grotesk.woff2',
  '../app/icons/icon-192.png', '../app/icons/icon-180.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('orbit-demo-plan-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return; // update checks always go to the network
  if (req.mode === 'navigate') {
    // The page itself: the # part never reaches here, so every plan link uses the same saved page.
    e.respondWith(caches.open(CACHE).then(c => c.match('./', { ignoreSearch: true })).then(hit => hit || fetch(req)));
    return;
  }
  // Only this worker's own cache, never the app's older one.
  e.respondWith(caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true })).then(hit => hit || fetch(req).then(res => {
    if (res.ok && url.pathname.includes('/orbit-demo/')) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
    return res;
  })));
});
