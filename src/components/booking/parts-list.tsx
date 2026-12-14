"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { patchJson } from "@/lib/client-api";
import { formatNpr } from "@/lib/money";
import type { PartView } from "@/features/booking/parts";

/** Approved parts stay pass-through cash: no commission, no online charge. */
export function PartsList({
  bookingId,
  parts,
  canDecide,
}: {
  bookingId: string;
  parts: PartView[];
  canDecide: boolean;
}) {
  const t = useDict();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const armTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(armTimer.current), []);

  function armOrApprove(part: PartView) {
    if (armed !== part.id) {
      setArmed(part.id);
      window.clearTimeout(armTimer.current);
      armTimer.current = window.setTimeout(() => setArmed(null), 5_000);
      return;
    }
    setArmed(null);
    window.clearTimeout(armTimer.current);
    void decide(part.id, "approve");
  }

  if (parts.length === 0) return null;

  async function decide(partId: string, action: "approve" | "decline") {
    setBusy(partId);
    setError(null);
    try {
      const result = await patchJson<{ part: PartView }>(`/api/v1/bookings/${bookingId}/parts`, {
        partId,
        action,
      });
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

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <h3 className="text-body font-medium text-ink">{t.booking.partsTitle}</h3>
      <p className="text-caption text-muted">{t.booking.partsIntro}</p>
      <ul className="flex flex-col gap-2">
        {parts.map((part) => (
          <li
            key={part.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface-2 p-3"
          >
            <div className="flex min-w-0 flex-col">
              <span className="text-body-sm font-medium text-ink">{part.name}</span>
              <span className="text-caption text-muted">
                {part.status === "REQUESTED"
                  ? t.booking.partStatusRequested
                  : part.status === "APPROVED"
                    ? t.booking.partStatusApproved
                    : t.booking.partStatusDeclined}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono tabular text-body-sm text-ink">
                {formatNpr(part.amountPaisa)}
              </span>
              {canDecide && part.status === "REQUESTED" ? (
                <>
                  <Button
                    size="sm"
                    disabled={busy === part.id}
                    onClick={() => armOrApprove(part)}
                  >
                    {armed === part.id ? `${part.name} · ${formatNpr(part.amountPaisa)} — Tap again to confirm` : t.booking.partApprove}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy === part.id}
                    onClick={() => void decide(part.id, "decline")}
                  >
                    {t.booking.partDecline}
                  </Button>
                </>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
