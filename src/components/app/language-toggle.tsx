"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LOCALES, type Locale } from "@/i18n/dict";

/** EN | NE switch. Persists a cookie and re-renders the tree server-side. */
export function LanguageToggle({ initial }: { initial: Locale }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function setLocale(next: Locale) {
    if (next === initial || busy) return;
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
    <div
      role="group"
      aria-label="Language / भाषा"
      className="flex items-center rounded-pill border border-line p-0.5 text-[13px] font-semibold"
    >
      {LOCALES.map((code) => (
        <button
          key={code}
          type="button"
          disabled={busy}
          aria-pressed={code === initial}
          onClick={() => void setLocale(code)}
          className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill px-2 transition-colors disabled:opacity-60 ${
            code === initial ? "bg-brick-100 text-brand-700" : "text-ink-2 hover:text-ink"
          }`}
        >
          {code === "en" ? "EN" : "ने"}
        </button>
      ))}
    </div>
  );
}
