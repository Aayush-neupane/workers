"use client";

import { useEffect, useState } from "react";
import { useDict } from "@/i18n/client";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/**
 * One-tap PWA install when the browser offers it; otherwise the page's
 * platform steps below stay the fallback. Memory only, no storage write.
 */
export function InstallButton() {
  const t = useDict();
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (done) {
    return (
      <p role="status" className="text-body-sm font-medium text-success">
        {t.appPage.installed}
      </p>
    );
  }

  if (!prompt) return null;

  async function install() {
    if (!prompt) return;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice.catch(() => null);
      if (choice?.outcome === "accepted") {
        setDone(true);
      }
    } catch {
      // Prompt already consumed or unavailable; keep the button hidden.
    } finally {
      setPrompt(null);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void install()}
      className="inline-flex min-h-12 items-center justify-center rounded-pill bg-brand-700 px-6 text-body font-semibold text-brick-300"
    >
      {t.appPage.installNow}
    </button>
  );
}
