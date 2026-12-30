const CACHE_NAME = "wizarcon-v4.5.0";
const FIREBASE_CDN_PREFIX = "https://www.gstatic.com/firebasejs/10.7.1/";
const ASSETS = ["./pwa-offline.js","./pwa-latest.js?v=1",
  "./",
  "./index.html","./pwa-contact.js?v=1",
  "./style.css?v=4.5.0",
  "./script.js?v=4.5.0",
  "./editor-access.js?v=4.5.0",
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
      if (!html || !(await html.text()).includes("Versión 4.5.0")) throw new Error("La publicación aún no contiene la versión esperada");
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

self.addEventListener("fetch", (event) => {if(new URL(event.request.url).pathname===new URL("pwa-release.json",self.registration.scope).pathname)return;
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
self.addEventListener('message',event=>{if(event.data?.type==='PWA_GET_RELEASE_NOTES'&&event.ports[0])event.ports[0].postMessage({"type":"PWA_RELEASE_NOTES","version":"4.5.0","notes":"Seguí la Copa y compartí tarjetas sin registrarte. El acceso de edición permite cargar puntos y administrar la Copa con una cuenta autorizada.","history":[["4.4.14","Agregamos Contacto y sugerencias para enviar ideas, consultas o informes de errores con el nombre y la versión de la aplicación."],["4.4.15","La búsqueda comprueba la última publicación, permite saltar versiones intermedias y muestra las novedades acumuladas disponibles antes de instalar. Se conservan los datos."],["4.4.16","Aviso comprobable de preparación sin conexión, recursos faltantes y funciones que requieren internet."],["4.4.17","Pie fijo compacto con versión, compartir y búsqueda de actualizaciones. Apariencia, instalación, contacto y diagnóstico sin conexión reunidos en Preferencias."],["4.4.18","Tarjeta PNG del historial completo de copas, con ganadores y estadísticas. Compartir y descargar resultados parciales y tarjetas individuales sin modificar los puntajes."],["4.4.19","Sincronización protegida contra cambios simultáneos y recuperación de borradores locales, sin modificar el acceso actual."],["4.5.0","Seguí la Copa y compartí tarjetas sin registrarte. El acceso de edición permite cargar puntos y administrar la Copa con una cuenta autorizada."]]});});

// Protocolo de comprobación de la caché de esta versión.
self.addEventListener('message',event=>{if(event.data?.type!=='PWA_OFFLINE_CHECK'||!event.ports[0])return;
event.waitUntil((async()=>{const port=event.ports[0];try{const missing=[];const cache=await caches.open(CACHE_NAME);for(const path of [...ASSETS,FIREBASE_CDN_PREFIX+"firebase-app.js",FIREBASE_CDN_PREFIX+"firebase-database.js"]){const u=new URL(path,self.registration.scope);const response=await cache.match(u.href);if(!response||!response.ok)missing.push(u.origin===self.location.origin?decodeURIComponent(u.pathname.slice(new URL(self.registration.scope).pathname.length))+u.search:u.href);}port.postMessage({version:"4.5.0",missing});}catch{port.postMessage({version:"4.5.0",error:true});}})());});
