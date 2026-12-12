const CACHE_NAME = "wizarcon-v4.4.5";
const FIREBASE_CDN_PREFIX = "https://www.gstatic.com/firebasejs/10.7.1/";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=4.4.5",
  "./script.js?v=4.4.5",
  "./pwa-update.js?v=2",
  "./pwa-dialogs.js?v=1",
  "./manifest.json",
  "./Favicon/favicon.ico",
  "./Favicon/favicon-16x16.png",
  "./Favicon/favicon-32x32.png",
  "./Favicon/apple-touch-icon.png",
  "./Favicon/android-chrome-192x192.png",
  "./Favicon/android-chrome-512x512.png",
];

function shouldCache(request) {
  const url = new URL(request.url);
  return url.origin === self.location.origin || url.href.startsWith(FIREBASE_CDN_PREFIX);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(async () => { const existing = await caches.keys(); if (existing.includes('wizarcon-v4.4.1.')) await self.skipWaiting(); }),
  );
});

self.addEventListener("message", (event) => { if (event.data?.type === "SKIP_WAITING") event.waitUntil(self.skipWaiting()); });
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("wizarcon-v") && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse.ok && shouldCache(event.request)) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
          }

          return networkResponse;
        })
        .catch(() => cachedResponse);
    }),
  );
});
