"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { en, fill } from "@/i18n/en";
import { postJson } from "@/lib/client-api";
import { formatNpr } from "@/lib/money";

export function RefundPaymentForm({
  paymentId,
  remainingPaisa,
}: {
  paymentId: string;
  remainingPaisa: number;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState(String(remainingPaisa / 100));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit() {
    const amountPaisa = Math.round(Number(amount) * 100);
    if (!Number.isInteger(amountPaisa) || amountPaisa <= 0 || amountPaisa > remainingPaisa) {
      setError(fill(en.admin.refundRemaining, { amount: formatNpr(remainingPaisa) }));
      return;
    }

    setBusy(true);
    setError(null);
    const result = await postJson(`/api/v1/admin/payments/${paymentId}/refund`, {
      amountPaisa,
      reason: reason.trim(),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setDone(true);
    setReason("");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <p className="text-caption text-muted">
        {fill(en.admin.refundRemaining, { amount: formatNpr(remainingPaisa) })}
      </p>
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{en.admin.refundAmount}</span>
        <input
          type="number"
          min="1"
          step="1"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{en.admin.refundReason}</span>
        <input
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={200}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
        />
      </label>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      {done ? (
        <p role="status" className="text-body-sm text-success">
          {en.admin.refundDone}
        </p>
      ) : null}
      <Button
        size="sm"
        variant="danger"
        disabled={busy || reason.trim().length < 3 || remainingPaisa <= 0}
        onClick={() => void submit()}
      >
        {en.admin.refundAction}
      </Button>
      <p className="text-caption text-muted">{en.admin.refundHint}</p>
    </div>
  );
}
