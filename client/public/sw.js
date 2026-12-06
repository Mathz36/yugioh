// Minimal pass-through Service Worker enabling mobile PWA installation ("Add to Home Screen" / "Install App")
// without caching stale auth sessions or Vite hashed assets.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // Pass-through to network
});
