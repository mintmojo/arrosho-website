// The preview moved to /jestfest/. This replaces the preview's worker on any
// device that has it, and removes itself.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.registration.unregister()));
