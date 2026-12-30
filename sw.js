// Event Planner service worker.
// Bump CACHE_NAME on every release (match js/config.js APP_VERSION) so clients update.
const CACHE_NAME = "event-planner-v1.1.0";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/styles.css",
  "./js/admin.js",
  "./js/app.js",
  "./js/config.js",
  "./js/dates.js",
  "./js/geo.js",
  "./js/master.js",
  "./js/palette.js",
  "./js/pdf.js",
  "./js/qr.js",
  "./js/render.js",
  "./js/store.js",
  "./js/updates.js",
  "./js/util.js",
  "./icons/icon.svg",
];

// Best-effort: a missing optional asset must never fail install or offline use.
const OPTIONAL_ASSETS = [
  "./icons/icon-maskable.svg",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-192.png",
  "./icons/icon-maskable-512.png",
  "./userguide.html",
];

// cache: "reload" skips the browser's HTTP cache, so a new version never stores old files.
const fresh = (url) => new Request(url, { cache: "reload" });

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(CORE_ASSETS.map(fresh));
      await Promise.all(OPTIONAL_ASSETS.map((url) => cache.add(fresh(url)).catch(() => {})));
    })
  );
  // No skipWaiting here: a new version waits, so an open session never swaps its JS modules
  // mid-use. The page shows "new version available" and sends SKIP_WAITING if the user agrees.
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Pages that are only for testing or demos are never kept for offline use.
const NEVER_CACHE = /\/(test|mobile-test|sample-verify|load-sample-data)\.html$|\/sample-data\.json$/;

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== location.origin || NEVER_CACHE.test(url.pathname)) return;
  event.respondWith(
    caches.match(event.request, { ignoreSearch: event.request.mode === "navigate" }).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => (event.request.mode === "navigate" ? caches.match("./index.html") : undefined));
    })
  );
});
