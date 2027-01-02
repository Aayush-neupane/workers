"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Refreshes a server-rendered queue so newly assigned jobs appear without a reload. */
export function AutoRefresh({ seconds = 20 }: { seconds?: number }) {
  const router = useRouter();
  const clamped = seconds <= 0 ? 0 : Math.max(5, seconds);

  useEffect(() => {
    if (clamped <= 0) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, clamped * 1000);
    return () => clearInterval(timer);
  }, [router, clamped]);

  return null;
}
