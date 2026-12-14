"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useDict } from "@/i18n/client";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "sd_install_dismissed";

/** Hidden until we know the browser can install and the user has not dismissed. */
function initiallyDismissed(): boolean {
  if (typeof window === "undefined") return true;
  try {
    if (window.localStorage.getItem(DISMISS_KEY)) return true;
    if (window.matchMedia("(display-mode: standalone)").matches) return true;
  } catch {
    return true;
  }
  return false;
}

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
  const t = useDict();
  const online = useSyncExternalStore(subscribeOnline, getOnline, () => true);
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(initiallyDismissed);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // The dev worker cache is a trap: next dev reuses chunk URLs. A cleanup
    // component in the root layout unregisters it; never register a new one.
    if (process.env.NODE_ENV !== "production") return;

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

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  async function install() {
    if (!installEvent) return;
    try {
      await installEvent.prompt();
      const choice = await installEvent.userChoice.catch(() => null);
      if (choice?.outcome === "dismissed") {
        setDismissed(true);
        try {
          localStorage.setItem(DISMISS_KEY, "1");
        } catch {
          // Dismissal memory is an enhancement.
        }
      }
    } catch {
      // Prompt already consumed; fall through to clearing it.
    } finally {
      setInstallEvent(null);
    }
  }

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Dismissal memory is an enhancement.
    }
  }

  return (
    <>
      {!online ? (
        <p
          role="status"
          className="fixed inset-x-0 bottom-[calc(var(--layout-bottom-nav-height)+env(safe-area-inset-bottom))] z-50 bg-ink px-4 py-2 text-center text-caption text-surface md:bottom-0"
        >
          {t.pwa.offline}
        </p>
      ) : null}
      {installEvent && !dismissed ? (
        <div className="fixed inset-x-0 bottom-[calc(var(--layout-bottom-nav-height)+env(safe-area-inset-bottom)+1rem)] z-50 px-4 md:bottom-6">
          <div className="mx-auto flex w-full max-w-[42rem] items-center gap-3 rounded-card border border-line bg-surface p-3 shadow-[0_18px_40px_-24px_rgba(7,52,74,0.55)]">
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="text-body-sm font-semibold text-ink">{t.pwa.install}</p>
              <p className="text-caption text-ink-2">{t.pwa.installBody}</p>
            </div>
            <button
              type="button"
              onClick={() => void install()}
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-pill bg-brand-700 px-4 text-body-sm font-semibold text-brick-300"
            >
              {t.pwa.install}
            </button>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss"
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-control text-ink-2"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                aria-hidden="true"
                className="size-5"
              >
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
