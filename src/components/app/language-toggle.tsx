"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Locale } from "@/i18n/dict";

/** One-tap EN ⇄ NE switch. Shows the language it will switch to. */
export function LanguageToggle({ initial }: { initial: Locale }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const next: Locale = initial === "en" ? "ne" : "en";

  async function switchLocale() {
    if (busy) return;
    setBusy(true);
    await fetch("/api/v1/locale", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ locale: next }),
    }).catch(() => {});
    setBusy(false);
    router.refresh();
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void switchLocale()}
      aria-label={next === "ne" ? "नेपालीमा पढ्नुहोस्" : "Read in English"}
      title={next === "ne" ? "नेपाली" : "English"}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill border border-line px-2.5 text-[13px] font-semibold text-ink-2 transition-colors hover:border-line-strong hover:text-ink disabled:opacity-60"
    >
      {next === "ne" ? "ने" : "EN"}
    </button>
  );
}
