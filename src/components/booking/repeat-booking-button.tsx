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
  const [intervalWeeks, setIntervalWeeks] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const intervals = [
    { weeks: 1, label: t.booking.repeatOneWeek },
    { weeks: 2, label: t.booking.repeatTwoWeeks },
    { weeks: 4, label: t.booking.repeatFourWeeks },
  ];

  async function repeat() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ seriesId: string }>("/api/v1/series", {
      bookingId,
      intervalWeeks,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1">
        <span className="text-body-sm font-medium text-ink">{t.booking.repeatIntervalLabel}</span>
        <select
          value={intervalWeeks}
          onChange={(event) => setIntervalWeeks(Number(event.target.value))}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
        >
          {intervals.map((option) => (
            <option key={option.weeks} value={option.weeks}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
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
