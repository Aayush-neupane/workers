"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Locale } from "@/i18n/dict";

/** One-tap EN ⇄ NE switch. Shows the language it will switch to. */
export function LanguageToggle({ initial }: { initial: Locale }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next: Locale = initial === "en" ? "ne" : "en";

  async function switchLocale() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/v1/locale", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ locale: next }),
      });
      if (!response.ok) {
        setError("Could not switch language. Try again.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not switch language. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-0.5">
    <button
      type="button"
      disabled={busy}
      onClick={() => void switchLocale()}
      aria-label={next === "ne" ? "नेपालीमा पढ्नुहोस्" : "Read in English"}
      title={next === "ne" ? "नेपाली" : "English"}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill border border-line px-2.5 text-body-sm font-semibold text-ink-2 transition-colors hover:border-line-strong hover:text-ink disabled:opacity-60"
    >
      {next === "ne" ? "ने" : "EN"}
    </button>
    {error ? <span role="alert" className="text-caption text-danger">{error}</span> : null}
    </span>
  );
}
