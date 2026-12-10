"use client";

import { useEffect } from "react";

/**
 * Counts one service view per browser session. The server only stores a daily
 * per-service number — no cookie, user id or IP.
 */
export function ServiceViewBeacon({ slug }: { slug: string }) {
  useEffect(() => {
    const key = `sd_view_${slug}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Private mode without storage still counts once per page load.
    }
    void fetch("/api/v1/analytics/view", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug }),
      keepalive: true,
    }).catch(() => {});
  }, [slug]);

  return null;
}
