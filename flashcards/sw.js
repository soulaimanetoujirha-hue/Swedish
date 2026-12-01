// Offline cache for Svenska B1 · Ordkort. Bump VERSION when files change.
const VERSION = "ordkort-v1";
const FILES = ["./", "index.html", "style.css", "app.js", "cards.js", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png",
  "fonts/Nunito-400.woff2", "fonts/Nunito-700.woff2", "fonts/Nunito-800.woff2",
  "fonts/MPLUSRounded1c-800.woff2", "fonts/MPLUSRounded1c-900.woff2", "fonts/Yellowtail-400.woff2", "fonts/DotGothic16-400.woff2"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request).then((r) => { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html")))
  );
});
