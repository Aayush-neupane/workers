"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import { parseRupeesToPaisa } from "@/lib/money";

type Worker = { id: string; name: string; available: boolean; reason: string | null };

export function OfficeQuoteForm({ quoteId, workers }: { quoteId: string; workers: Worker[] }) {
  const t = useDict();
  const router = useRouter();
  const [workerId, setWorkerId] = useState(workers.find((worker) => worker.available)?.id ?? "");
  const [price, setPrice] = useState("");
  const [scope, setScope] = useState("");
  const [availability, setAvailability] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reasonText = (reason: string | null) =>
    reason === "outside-hours"
      ? t.admin.assignReasonHours
      : reason === "booked"
        ? t.admin.assignReasonBooked
        : reason === "day-full"
          ? t.admin.assignReasonDayFull
          : "";

  async function submit() {
    let pricePaisa = 0;
    try {
      pricePaisa = parseRupeesToPaisa(price);
    } catch {
      pricePaisa = 0;
    }
    if (pricePaisa <= 0) {
      setError(t.admin.quotePriceInvalid);
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await postJson<{ status: string }>(`/api/v1/admin/quotes/${quoteId}/proposals`, {
        workerId,
        pricePaisa,
        scope: scope.trim(),
        availability: availability.trim(),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setPrice("");
      setScope("");
      setAvailability("");
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setPending(false);
    }
  }

  if (workers.length === 0) {
    return <p className="text-body-sm text-ink-2">{t.admin.quoteNoPro}</p>;
  }

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      <h3 className="text-body font-medium text-ink">{t.admin.quotePriceTitle}</h3>
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.quoteProLabel}</span>
        <select
          value={workerId}
          onChange={(event) => setWorkerId(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body-sm text-ink"
        >
          {workers.map((worker) => (
            <option key={worker.id} value={worker.id} disabled={!worker.available}>
              {worker.available ? worker.name : `${worker.name} · ${reasonText(worker.reason)}`}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.quotePriceLabel}</span>
        <input
          value={price}
          inputMode="decimal"
          onChange={(event) => setPrice(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 font-mono text-body-sm text-ink"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.quoteScopeLabel}</span>
        <input
          value={scope}
          maxLength={500}
          onChange={(event) => setScope(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body-sm text-ink"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.quoteAvailabilityLabel}</span>
        <input
          value={availability}
          maxLength={200}
          onChange={(event) => setAvailability(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body-sm text-ink"
        />
      </label>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button size="sm" disabled={pending || !workerId} onClick={() => void submit()}>
        {t.admin.quotePriceSubmit}
      </Button>
    </div>
  );
}
