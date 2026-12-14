"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import { parseRupeesToPaisa } from "@/lib/money";

/** Manual ledger correction for blocked cases (e.g. commission already settled). */
export function AdjustmentCard() {
  const t = useDict();
  const router = useRouter();
  const [bookingId, setBookingId] = useState("");
  const [amount, setAmount] = useState("0");
  const [reason, setReason] = useState("");
  const [idemKey, setIdemKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit() {
    let amountPaisa: number;
    try {
      amountPaisa = parseRupeesToPaisa(amount);
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "Check the amount.");
      return;
    }
    if (amountPaisa === 0) {
      setError("Give a non-zero amount.");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await postJson<{ bookingId: string }>(
      "/api/v1/admin/finance/adjustments",
      {
        bookingId: bookingId.trim(),
        amountPaisa,
        reason: reason.trim(),
      },
      { "Idempotency-Key": idemKey },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setDone(true);
    setIdemKey(crypto.randomUUID());
    router.refresh();
  }

  return (
    <Card className="flex flex-col gap-3">
      <h3 className="font-display text-heading text-ink">{t.admin.adjustmentTitle}</h3>
      {done ? (
        <p className="text-body-sm text-success">{t.admin.settleDone}</p>
      ) : (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-caption text-muted">{t.admin.tableBooking}</span>
            <input
              value={bookingId}
              onChange={(event) => setBookingId(event.target.value)}
              placeholder="Booking UUID"
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 font-mono text-body-sm text-ink"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-caption text-muted">{t.admin.amountLabel}</span>
            <input
              value={amount}
              inputMode="decimal"
              onChange={(event) => setAmount(event.target.value)}
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-caption text-muted">{t.admin.settleNote}</span>
            <input
              value={reason}
              maxLength={200}
              onChange={(event) => setReason(event.target.value)}
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
            />
          </label>
          {error ? (
            <p role="alert" className="text-body-sm text-danger">
              {error}
            </p>
          ) : null}
          <Button
            size="sm"
            disabled={busy || reason.trim().length < 5 || bookingId.trim().length < 8}
            onClick={() => void submit()}
          >
            {t.admin.settleAction}
          </Button>
          <p className="text-caption text-muted">{t.admin.adjustmentIntro}</p>
        </>
      )}
    </Card>
  );
}
