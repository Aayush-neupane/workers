"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import type { SeriesView } from "@/features/booking/series";

export function SeriesManager({ series }: { series: SeriesView[] }) {
  const t = useDict();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const armTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(armTimer.current), []);

  function armOrCancel(id: string) {
    if (armed !== id) {
      setArmed(id);
      window.clearTimeout(armTimer.current);
      armTimer.current = window.setTimeout(() => setArmed(null), 5_000);
      return;
    }
    setArmed(null);
    window.clearTimeout(armTimer.current);
    void cancel(id);
  }

  async function cancel(id: string) {
    setBusy(id);
    setError(null);
    try {
      const result = await postJson<{ cancelled: boolean }>(`/api/v1/series/${id}/cancel`, {});
      if (!result.ok) {
        setError(result.message);
        return;
      }
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(null);
    }
  }

  if (series.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-title font-semibold text-ink">{t.booking.repeatTitle}</h2>
      {series.every((row) => row.status !== "ACTIVE") ? (
        <EmptyState title={t.booking.repeatTitle} body={t.booking.repeatNone} />
      ) : (
        <ul className="flex flex-col gap-3">
          {series
            .filter((row) => row.status === "ACTIVE")
            .map((row) => (
              <li key={row.id}>
                <Card className="flex flex-wrap items-center justify-between gap-2 p-4">
                  <div className="flex min-w-0 flex-col">
                    <p className="font-display text-heading font-semibold text-ink">{row.serviceName}</p>
                    <p className="text-body-sm text-ink-2">
                      {row.intervalWeeks === 1
                        ? `${t.booking.repeatEvery} ${row.weekday}`
                        : `${
                            row.intervalWeeks === 2
                              ? t.booking.repeatTwoWeeks
                              : t.booking.repeatFourWeeks
                          } · ${row.weekday}`}{" "}
                      · {row.addressLabel}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      href={`/services/${row.serviceSlug}`}
                      className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4"
                    >
                      {t.booking.bookAnother}
                    </Link>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy === row.id}
                      onClick={() => armOrCancel(row.id)}
                    >
                      {armed === row.id ? `${t.booking.repeatCancel} — Tap again to confirm` : t.booking.repeatCancel}
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
        </ul>
      )}
      {error ? <p role="alert" className="text-body-sm text-danger">{error}</p> : null}
    </section>
  );
}
