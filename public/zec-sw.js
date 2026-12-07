// ZIVA EXAMINATION CONSULT app. Makes ZEC installable and shows a friendly
// page when there is no internet. Nothing about learners, questions or answers
// is ever stored on the phone: pages and answers always come from the internet.
const CACHE = "zec-offline-v2";
const OFFLINE = ["/zec-offline.html", "/zec-icons/icon-192.png", "/zec-icons/watermark.webp"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(OFFLINE)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("zec-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return; // everything else goes straight to the internet
  event.respondWith(fetch(event.request).catch(() => caches.match("/zec-offline.html")));
});
