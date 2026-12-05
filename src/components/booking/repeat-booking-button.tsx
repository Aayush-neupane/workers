"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

/** Tags this booking as this week's instance of a weekly repeat. */
export function RepeatBookingButton({ bookingId }: { bookingId: string }) {
  const t = useDict();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function repeat() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ seriesId: string }>("/api/v1/series", { bookingId });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-1">
      <div>
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => void repeat()}>
          {t.booking.repeatWeekly}
        </Button>
      </div>
      <p className="text-caption text-muted">{t.booking.repeatHint}</p>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
