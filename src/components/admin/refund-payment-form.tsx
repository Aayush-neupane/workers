"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { fill } from "@/i18n/en";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import { formatNpr, paisaToRupees, parseRupeesToPaisa } from "@/lib/money";

export function RefundPaymentForm({
  paymentId,
  remainingPaisa,
}: {
  paymentId: string;
  remainingPaisa: number;
}) {
  const t = useDict();
  const router = useRouter();
  const [amount, setAmount] = useState(paisaToRupees(remainingPaisa));
  const [reason, setReason] = useState("");
  const [paidVia, setPaidVia] = useState("");
  const [idemKey, setIdemKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const [prevRemaining, setPrevRemaining] = useState(remainingPaisa);
  if (remainingPaisa !== prevRemaining) {
    setPrevRemaining(remainingPaisa);
    setAmount(paisaToRupees(remainingPaisa));
    setDone(false);
    setIdemKey(crypto.randomUUID());
  }

  async function submit() {
    let amountPaisa: number;
    try {
      amountPaisa = parseRupeesToPaisa(amount);
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "Check the amount.");
      return;
    }
    if (!Number.isInteger(amountPaisa) || amountPaisa <= 0 || amountPaisa > remainingPaisa) {
      setError(fill(t.admin.refundRemaining, { amount: formatNpr(remainingPaisa) }));
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const result = await postJson(
        `/api/v1/admin/payments/${paymentId}/refund`,
        {
          amountPaisa,
          reason: reason.trim(),
          paidVia: paidVia.trim(),
        },
        { "Idempotency-Key": idemKey },
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setDone(true);
      setReason("");
      setPaidVia("");
      setIdemKey(crypto.randomUUID());
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <p className="text-caption text-muted">
        {fill(t.admin.refundRemaining, { amount: formatNpr(remainingPaisa) })}
      </p>
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.refundAmount}</span>
        <input
          type="text"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.refundReason}</span>
        <input
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={200}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.paidViaLabel}</span>
        <input
          required
          value={paidVia}
          onChange={(event) => setPaidVia(event.target.value)}
          maxLength={120}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
        />
      </label>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      {done ? (
        <p role="status" className="text-body-sm text-success">
          {t.admin.refundDone}
        </p>
      ) : null}
      <Button
        size="sm"
        variant="danger"
        disabled={busy || reason.trim().length < 3 || paidVia.trim().length < 3 || remainingPaisa <= 0}
        onClick={() => void submit()}
      >
        {t.admin.refundAction}
      </Button>
      <p className="text-caption text-muted">{t.admin.refundHint}</p>
    </div>
  );
}
