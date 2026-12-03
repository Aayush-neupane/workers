"use client";

import { useEffect, useSyncExternalStore } from "react";
import { en } from "@/i18n/en";

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnline() {
  return navigator.onLine;
}

export function PwaManager() {
  const online = useSyncExternalStore(subscribeOnline, getOnline, () => true);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    // Offline support is an enhancement: registering during load competes with
    // the first paint on a slow connection, so wait for idle.
    const register = () => {
      void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // Offline support is an enhancement; booking still needs a connection.
      });
    };

    const timer = window.setTimeout(register, 2000);
    return () => window.clearTimeout(timer);
  }, []);

  if (online) return null;

  return (
    <p
      role="status"
      className="fixed inset-x-0 bottom-0 z-50 bg-ink px-4 py-2 text-center text-caption text-surface"
    >
      {en.pwa.offline}
    </p>
  );
}
