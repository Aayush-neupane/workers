/* Sajilo DMK service worker: cached public catalog, offline fallback, push. */
const VERSION = "sajilo-dmk-v5";
const PAGES = `${VERSION}-pages`;
const ASSETS = `${VERSION}-assets`;
const PUBLIC_PATHS = [/^\/$/, /^\/services(?:\/|$)/, /^\/categories\/[^/]+$/, /^\/offline$/];
// Development chunks keep stable URLs while their contents change; caching
// them makes `next dev` serve the previous UI forever.
const LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(self.location.hostname);
const MAX_ASSET_ENTRIES = 200;

// Only cache a 200 stored under its own URL, and never a private/no-store
// response (or one varied by Cookie): those must not replay for another
// visitor or leak across sessions.
function isCacheable(response, requestUrl) {
  if (response.status !== 200) return false;
  try {
    if (new URL(response.url).pathname !== requestUrl.pathname) return false;
  } catch {
    return false;
  }
  if (/no-store|private/i.test(response.headers.get("cache-control") ?? "")) return false;
  if (/cookie/i.test(response.headers.get("vary") ?? "")) return false;
  return true;
}

// Prune oldest asset entries (cache keys come back in insertion order).
async function pruneAssets(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_ASSET_ENTRIES) return;
  await Promise.all(keys.slice(0, keys.length - MAX_ASSET_ENTRIES).map((key) => cache.delete(key)));
}

// Push payloads are server-controlled but may be malformed or hostile:
// only ever navigate to a same-origin absolute path.
function safeHref(value) {
  const fallback = "/";
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    return fallback;
  }
  try {
    const url = new URL(value, self.location.origin);
    return url.origin === self.location.origin ? url.pathname + url.search + url.hash : fallback;
  } catch {
    return fallback;
  }
}

self.addEventListener("install", (event) => {
  const precache = LOCAL
    ? Promise.resolve()
    : caches
        .open(PAGES)
        .then((cache) =>
          Promise.allSettled(["/", "/services", "/offline"].map((path) => cache.add(path))),
        );
  // No skipWaiting: the old worker keeps serving until every tab is gone,
  // so a deploy never mixes old pages with new assets mid-session.
  event.waitUntil(precache);
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith("sajilo") &&
                (LOCAL || (key !== PAGES && key !== ASSETS)),
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(async () => {
        if (!LOCAL) {
          const assets = await caches.open(ASSETS);
          await pruneAssets(assets);
        }
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  // No caching or interception on a developer machine.
  if (LOCAL) return;

  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (isCacheable(response, url) && PUBLIC_PATHS.some((pattern) => pattern.test(url.pathname))) {
            const copy = response.clone();
            void caches.open(PAGES).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return (await caches.match("/offline")) ?? Response.error();
        }),
    );
    return;
  }

  const isAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/_next/image") ||
    url.pathname.startsWith("/icon-") ||
    url.pathname === "/icon-v3.svg";

  if (!isAsset) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (isCacheable(response, url)) {
            const copy = response.clone();
            void caches
              .open(ASSETS)
              .then(async (cache) => {
                await cache.put(request, copy);
                await pruneAssets(cache);
              });
          }
          return response;
        })
        .catch(() => cached ?? Response.error());
      return cached ?? network;
    }),
  );
});

self.addEventListener("push", (event) => {
  let payload = { title: "Sajilo DMK", body: "You have an update.", href: "/alerts" };
  try {
    payload = { ...payload, ...event.data.json() };
  } catch {
    // Use the default payload when the push has no JSON body.
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icon-192-v3.png",
      badge: "/icon-192-v3.png",
      data: { href: safeHref(payload.href) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawHref = event.notification.data?.href;
  const href = rawHref ? safeHref(rawHref) : "/alerts";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          void client.navigate(href);
          return client.focus();
        }
      }
      return self.clients.openWindow(href);
    }),
  );
});
