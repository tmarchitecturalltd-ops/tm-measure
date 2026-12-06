/* TM Measure service worker.
 *
 * Goals:
 *   • Make the form usable when the customer loses signal mid-survey
 *     (lift-of-the-house extension surveys are notorious for this).
 *   • Never serve a page from a build that is no longer deployed.
 *
 * ── Why this is not cache-first any more ──────────────────────────
 *
 * It was, for every same-origin GET including the HTML, keyed on a
 * CACHE_VERSION constant that had to be bumped by hand. Nobody bumps
 * a constant in a file they are not editing, so the cache from one
 * build stayed in front of every build after it. Pressing Home then
 * returned whatever `/` happened to be months ago -- a page that is
 * not wrong so much as from a different version of the site, which
 * is exactly how it looked: unrelated. The old `catch` made it worse
 * by answering any failed request with that same stale `/`, so a
 * missing page became the wrong page rather than an error.
 *
 * So the two kinds of request are now told apart, because they want
 * opposite things:
 *
 *   • A navigation (the HTML of a page) is network-first. It is one
 *     small document, it is the thing that decides what you are
 *     looking at, and being a day out of date is not worth being
 *     wrong about. Offline it falls back to the cached copy of that
 *     same URL -- never to `/`.
 *   • A build asset (/_next/static/..., hashed by content) is
 *     cache-first, which is safe precisely because the hash changes
 *     when the file does. A new build asks for new names.
 *   • Everything else same-origin (manifest, brand marks) is
 *     stale-while-revalidate: shown at once, refreshed behind.
 *
 * The version constant is kept only to sweep old caches on activate.
 */

const CACHE_VERSION = "tm-measure-v2";

/* Pages worth having offline mid-survey. Best-effort: a 404 here
 * must not stop the worker installing. */
const PRECACHE_URLS = [
  "/",
  "/measure",
  "/architect",
  "/architect/review",
  "/status",
  "/privacy",
  "/photo-tips",
  "/manifest.webmanifest",
  "/brand-mark.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      await Promise.allSettled(PRECACHE_URLS.map((u) => cache.add(u)));
      self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

/** Content-hashed build output: the name changes when the file does. */
function isImmutableAsset(url) {
  return url.pathname.startsWith("/_next/static/");
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    // Apps Script and Drive: straight to the network, never cached,
    // so the architect is never shown yesterday's job list.
    return;
  }

  // ── The page itself ──────────────────────────────────────────────
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_VERSION);
        try {
          const res = await fetch(req);
          if (res.ok) cache.put(req, res.clone());
          return res;
        } catch {
          // Offline. The cached copy of *this* page, or the browser's
          // own error -- not some other page that happens to be here.
          const cached = await cache.match(req, { ignoreSearch: true });
          if (cached) return cached;
          throw new Error("offline and not cached: " + url.pathname);
        }
      })(),
    );
    return;
  }

  // ── Build assets ─────────────────────────────────────────────────
  if (isImmutableAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_VERSION);
        const cached = await cache.match(req);
        if (cached) return cached;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      })(),
    );
    return;
  }

  // ── Everything else ──────────────────────────────────────────────
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      const cached = await cache.match(req);
      const network = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => undefined);
      if (cached) {
        event.waitUntil(network);
        return cached;
      }
      const res = await network;
      if (res) return res;
      throw new Error("offline and not cached: " + url.pathname);
    })(),
  );
});
