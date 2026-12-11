"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function FavoriteButton({
  workerId,
  initialSaved,
}: {
  workerId: string;
  initialSaved: boolean;
}) {
  const t = useDict();
  const router = useRouter();
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ saved: boolean }>("/api/v1/favorites", { workerId });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setSaved(result.data.saved);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy}
        aria-pressed={saved}
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-pill border border-line px-3 text-body-sm font-medium text-ink-2 transition-colors hover:border-line-strong hover:text-ink disabled:opacity-60"
      >
        <svg
          viewBox="0 0 24 24"
          fill={saved ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinejoin="round"
          aria-hidden="true"
          className={`size-[18px] ${saved ? "text-brick-600" : ""}`}
        >
          <path d="M12 20.5s-7.5-4.6-9.3-9.2C1.5 8 3.5 4.9 6.8 4.9c2 0 3.7 1.1 5.2 3 1.5-1.9 3.2-3 5.2-3 3.3 0 5.3 3.1 4.1 6.4-1.8 4.6-9.3 9.2-9.3 9.2Z" />
        </svg>
        {saved ? t.favorites.saved : t.favorites.save}
      </button>
      {error ? (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
