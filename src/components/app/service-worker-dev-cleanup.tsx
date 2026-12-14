"use client";

import { useEffect } from "react";

/**
 * Development only. A PWA worker from an earlier build can keep serving old
 * chunks because next dev reuses chunk URLs. Unregister it, drop its caches,
 * then reload at most once per tab so a stubborn worker can never trap the
 * page in a reload loop.
 */
const RELOADED_KEY = "sd_sw_cleanup_reloaded";

export function ServiceWorkerDevCleanup() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    if (!("serviceWorker" in navigator)) return;

    void (async () => {
      const allRegistrations = await navigator.serviceWorker.getRegistrations();
      const registrations = allRegistrations.filter((registration) => {
        const script =
          registration.active?.scriptURL ?? registration.waiting?.scriptURL ?? registration.installing?.scriptURL ?? "";
        return script.endsWith("/sw.js") || registration.scope === `${window.location.origin}/`;
      });
      const cacheNames = "caches" in window ? await caches.keys() : [];
      const ownCaches = cacheNames.filter((name) => name.startsWith("sajilo"));
      if (registrations.length === 0 && ownCaches.length === 0) return;

      await Promise.all(registrations.map((registration) => registration.unregister()));
      await Promise.all(ownCaches.map((name) => caches.delete(name)));
      if (!navigator.serviceWorker.controller) return;
      try {
        if (sessionStorage.getItem(RELOADED_KEY)) return;
        sessionStorage.setItem(RELOADED_KEY, "1");
      } catch {
        return;
      }
      window.location.reload();
    })().catch(() => {
      // A failed cleanup must not block the page.
    });
  }, []);

  return null;
}
