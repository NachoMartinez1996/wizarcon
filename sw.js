const CACHE_NAME = "wizarcon-v4.4.15";
const FIREBASE_CDN_PREFIX = "https://www.gstatic.com/firebasejs/10.7.1/";
const ASSETS = [
  "./",
  "./index.html","./pwa-contact.js?v=1",
  "./style.css?v=4.4.6",
  "./script.js?v=4.4.15",
  "./pwa-update.js?v=4",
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
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(ASSETS.map(path => new Request(new URL(path, self.registration.scope), {cache: "reload"})));
      const html = await cache.match(new URL("index.html", self.registration.scope));
      if (!html || !(await html.text()).includes("Versión " + CACHE_NAME.slice("wizarcon-v".length))) throw new Error("La publicación aún no contiene la versión esperada");
    }).then(async () => { const existing = await caches.keys(); if (existing.includes('wizarcon-v4.4.1.')) await self.skipWaiting(); }),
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
  const request = event.request;
  if (request.method !== "GET" || !shouldCache(request)) return;
  if (new URL(request.url).origin === self.location.origin && !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (request.mode === "navigate") {
      const shell = await cache.match(new URL("index.html", self.registration.scope));
      if (shell) return shell;
    }
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch {
      return Response.error();
    }
  })());
});

// Actualizar estos datos en cada publicación.
self.addEventListener('message',event=>{if(event.data?.type==='PWA_GET_RELEASE_NOTES'&&event.ports[0])event.ports[0].postMessage({"type":"PWA_RELEASE_NOTES","version":"4.4.15","notes":"Podés recuperar una copia local independiente. La sincronización comprueba si la Copa cambió antes de guardar."});});
