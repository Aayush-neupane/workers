"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import { parseRupeesToPaisa } from "@/lib/money";

/** A pro quotes a part; the customer must approve before it is bought. */
export function PartRequestForm({ bookingId }: { bookingId: string }) {
  const t = useDict();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    let amountPaisa: number;
    try {
      amountPaisa = parseRupeesToPaisa(amount);
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : t.booking.partInvalid);
      return;
    }
    if (!name.trim() || !amountPaisa || amountPaisa <= 0) {
      setError(t.booking.partInvalid);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await postJson<{ part: { id: string } }>(
        `/api/v1/bookings/${bookingId}/parts`,
        { name: name.trim(), amountPaisa },
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setName("");
      setAmount("");
      setOpen(false);
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        {t.booking.partAdd}
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1">
        <span className="text-body-sm font-medium text-ink">{t.booking.partNameLabel}</span>
        <input
          value={name}
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-body-sm font-medium text-ink">{t.booking.partAmountLabel}</span>
        <input
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 font-mono text-body text-ink"
        />
      </label>
      <p className="text-caption text-muted">{t.booking.partsIntro}</p>
      <div className="flex gap-2">
        <Button size="sm" disabled={busy} onClick={() => void submit()}>
          {busy ? t.booking.partRequesting : t.booking.partRequest}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>
          {t.booking.back}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
