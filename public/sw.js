// Offline-first policy lives in the app (IndexedDB outbox); the SW exists
// so the browser treats the terminal as installable and keeps it alive.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {
  // pass-through: never cache API responses, billing correctness beats speed
});
