/* Stevens Stats — PWA-lite service worker.
   Runtime caching only (no build-time asset manifest to keep in sync).

   Rule: anything whose content can change is fetched from the network first;
   the cached copy is only for when the network fails (offline). So after a
   data refresh, the next visit shows the new data, never last week's.
   - /_next/static/*   cache-first (hashed file names: the content never changes)
   - everything else   network-first -> cached copy -> /offline (page loads)
     That covers full page loads, the page data Next fetches when you tap a
     link inside the site (RSC requests), and the data files in public/.

   Each cache is capped: after a write, the oldest entries past the cap are
   deleted (a re-fetched entry counts as new), so it never grows forever.
   The offline page lives in its own cache, which is never trimmed.

   Bump VERSION to drop every cache an older worker made. */

const VERSION = "v2";
const SHELL = `stevens-stats-shell-${VERSION}`; // offline page only
const STATIC = `stevens-stats-static-${VERSION}`; // /_next/static/*
const PAGES = `stevens-stats-pages-${VERSION}`; // pages, page data, data files, icons
const KEEP = new Set([SHELL, STATIC, PAGES]);

const LIMITS = { [STATIC]: 120, [PAGES]: 60 };

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.add("/offline"))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Cache.keys() lists entries oldest-first (a put on an existing key moves it to
// the end), so trimming from the front drops the least recently fetched.
const trim = async (name) => {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  const extra = keys.length - LIMITS[name];
  for (let i = 0; i < extra; i++) await cache.delete(keys[i]);
};

const store = (name, request, response) => {
  if (!response || !response.ok || response.type === "opaque") return Promise.resolve();
  const copy = response.clone();
  return caches
    .open(name)
    .then((cache) => cache.put(request, copy))
    .then(() => trim(name))
    .catch(() => {});
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Hashed build output — never changes, serve from cache.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            event.waitUntil(store(STATIC, request, res));
            return res;
          })
      )
    );
    return;
  }

  // Everything else: fresh when online, the saved copy when not.
  event.respondWith(
    fetch(request)
      .then((res) => {
        event.waitUntil(store(PAGES, request, res));
        return res;
      })
      .catch(() =>
        caches.match(request).then((hit) => {
          if (hit) return hit;
          if (request.mode === "navigate") return caches.match("/offline");
          return Response.error();
        })
      )
  );
});
