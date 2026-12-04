// Offline cache for Svenska B1 · Träning. Bump VERSION when files change.
const VERSION = "traning-v4";
const FILES = ["./", "index.html", "style.css", "app.js", "data.js", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png",
  "fonts/Nunito-400.woff2", "fonts/Nunito-700.woff2", "fonts/Nunito-800.woff2",
  "fonts/MPLUSRounded1c-800.woff2", "fonts/MPLUSRounded1c-900.woff2", "fonts/Yellowtail-400.woff2", "fonts/DotGothic16-400.woff2"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== "traning-audio").map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.pathname.includes("/audio/")) {   // audio files never change (named by content): cache first
    e.respondWith(caches.open("traning-audio").then((c) => c.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }))));
    return;
  }
  e.respondWith(
    fetch(e.request).then((r) => { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html")))
  );
});
