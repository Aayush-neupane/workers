"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import type { AvailabilityRow } from "@/features/worker/availability";

export function AvailabilityEditor({
  initial,
  locked = false,
}: {
  initial: AvailabilityRow[];
  locked?: boolean;
}) {
  const t = useDict();
  const DAYS = [
    t.worker.daySunday,
    t.worker.dayMonday,
    t.worker.dayTuesday,
    t.worker.dayWednesday,
    t.worker.dayThursday,
    t.worker.dayFriday,
    t.worker.daySaturday,
  ];
  const HOURS = [8, 10, 12, 14, 16, 18];

  type Row = { enabled: boolean; startMinute: number; endMinute: number };
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(
    DAYS.map((_, weekday) => {
      const found = initial.find((row) => row.weekday === weekday);
      return {
        enabled: Boolean(found),
        startMinute: found?.startMinute ?? 8 * 60,
        endMinute: found?.endMinute ?? 18 * 60,
      };
    }),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function update(weekday: number, patch: Partial<Row>) {
    setSaved(false);
    setRows((current) =>
      current.map((row, index) => (index === weekday ? { ...row, ...patch } : row)),
    );
  }

  async function save() {
    setBusy(true);
    setError(null);

    const payload = rows
      .map((row, weekday) => ({ ...row, weekday }))
      .filter((row) => row.enabled)
      .map((row) => ({
        weekday: row.weekday,
        startMinute: row.startMinute,
        endMinute: Math.max(row.endMinute, row.startMinute + 60),
      }));

    try {
      const result = await fetch("/api/v1/worker/availability", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rows: payload }),
      });
      if (!result.ok) {
        const body: unknown = await result.json().catch(() => null);
        setError((body as { error?: { message?: string } })?.error?.message ?? t.auth.errorGeneric);
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-heading text-ink">{t.worker.availabilityCard}</h2>
        <p className="text-body-sm text-ink-2">{t.worker.availabilityIntro}</p>
      </div>

      <ul className="flex flex-col gap-2">
        {rows.map((row, weekday) => (
          <li key={DAYS[weekday]} className="flex flex-wrap items-center gap-2 rounded-control border border-line p-2">
            <label className="flex min-h-11 flex-1 items-center gap-2 text-body-sm text-ink">
              <input
                type="checkbox"
                checked={row.enabled}
                disabled={locked}
                onChange={(event) => update(weekday, { enabled: event.target.checked })}
                className="size-5"
              />
              {DAYS[weekday]}
            </label>

            {row.enabled ? (
              <div className="flex items-center gap-1">
                <label className="sr-only" htmlFor={`start-${weekday}`}>
                  {t.worker.from}
                </label>
                <select
                  id={`start-${weekday}`}
                  value={row.startMinute}
                  disabled={locked}
                  onChange={(event) => update(weekday, { startMinute: Number(event.target.value) })}
                  className="min-h-11 rounded-control border border-control-line bg-surface px-2 text-body-sm text-ink"
                >
                  {[...new Set([row.startMinute, ...HOURS.slice(0, -1).map((hour) => hour * 60)])]
                    .sort((a, b) => a - b)
                    .map((minute) => (
                      <option key={minute} value={minute}>
                        {Math.floor(minute / 60)}:{String(minute % 60).padStart(2, "0")}
                      </option>
                    ))}
                </select>
                <label className="sr-only" htmlFor={`end-${weekday}`}>
                  {t.worker.to}
                </label>
                <span aria-hidden="true" className="text-caption text-muted">{t.worker.to}</span>
                <select
                  id={`end-${weekday}`}
                  value={row.endMinute}
                  disabled={locked}
                  onChange={(event) => update(weekday, { endMinute: Number(event.target.value) })}
                  className="min-h-11 rounded-control border border-control-line bg-surface px-2 text-body-sm text-ink"
                >
                  {[...new Set([row.endMinute, ...HOURS.slice(1).map((hour) => hour * 60)])]
                    .sort((a, b) => a - b)
                    .map((minute) => (
                      <option key={minute} value={minute}>
                        {Math.floor(minute / 60)}:{String(minute % 60).padStart(2, "0")}
                      </option>
                    ))}
                </select>
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      {saved ? <p className="text-body-sm text-success">{t.worker.availabilitySaved}</p> : null}
      {locked ? <p className="text-body-sm text-ink-2">{t.worker.availabilityLocked}</p> : null}

      <Button size="sm" disabled={busy || locked} onClick={() => void save()}>
        {t.worker.saveAvailability}
      </Button>
    </Card>
  );
}
