/* Sajilo Damak service worker: cached public catalog, offline fallback, push. */
const VERSION = "sajilo-v4";
const PAGES = `${VERSION}-pages`;
const ASSETS = `${VERSION}-assets`;
const PUBLIC_PATHS = [/^\/$/, /^\/services(?:\/|$)/, /^\/categories\/[^/]+$/, /^\/offline$/];
// Development chunks keep stable URLs while their contents change; caching
// them makes `next dev` serve the previous UI forever.
const LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(self.location.hostname);

self.addEventListener("install", (event) => {
  const precache = LOCAL
    ? Promise.resolve()
    : caches
        .open(PAGES)
        .then((cache) =>
          Promise.allSettled(["/", "/services", "/offline"].map((path) => cache.add(path))),
        );
  event.waitUntil(precache.then(() => self.skipWaiting()));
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
                key.startsWith("sajilo-") &&
                (LOCAL || (key !== PAGES && key !== ASSETS)),
            )
            .map((key) => caches.delete(key)),
        ),
      )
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
          if (response.ok && PUBLIC_PATHS.some((pattern) => pattern.test(url.pathname))) {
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
          if (response.ok) {
            const copy = response.clone();
            void caches.open(ASSETS).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached ?? Response.error());
      return cached ?? network;
    }),
  );
});

self.addEventListener("push", (event) => {
  let payload = { title: "Sajilo Damak", body: "You have an update.", href: "/alerts" };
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
      data: { href: payload.href },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = event.notification.data?.href ?? "/alerts";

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
