/* global self */
/* Minimal pass-through service worker for PWA installability.
 * Intentionally does NOT intercept fetch or cache API/cross-origin data. */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
