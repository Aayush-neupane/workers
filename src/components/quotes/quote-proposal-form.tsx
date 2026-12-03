"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { en } from "@/i18n/en";
import { postJson } from "@/lib/client-api";

export function QuoteProposalForm({ quoteId }: { quoteId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState("");
  const [scope, setScope] = useState("");
  const [availability, setAvailability] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<"PENDING" | "APPROVED" | null>(null);

  async function submit() {
    const pricePaisa = Math.round(Number(price) * 100);
    if (!Number.isInteger(pricePaisa) || pricePaisa <= 0) {
      setError(en.quotes.priceLabel);
      return;
    }
    setPending(true);
    setError(null);
    const result = await postJson<{ status: "PENDING" | "APPROVED" }>(
      `/api/v1/worker/quotes/${quoteId}/proposals`,
      { pricePaisa, scope: scope.trim(), availability: availability.trim() },
    );
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setDone(result.data.status);
    router.refresh();
  }

  if (done) {
    return (
      <p role="status" className="text-body-sm text-success">
        {done === "PENDING" ? en.quotes.proposalPendingNote : en.quotes.proposalApproved}
      </p>
    );
  }

  if (!open) {
    return (
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        {en.quotes.submitProposal}
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <label className="flex flex-col gap-1">
        <span className="text-body-sm text-ink-2">{en.quotes.priceLabel} (Rs)</span>
        <input
          type="number"
          min="1"
          step="1"
          inputMode="decimal"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-body-sm text-ink-2">{en.quotes.scopeLabel}</span>
        <textarea
          value={scope}
          rows={2}
          maxLength={500}
          onChange={(event) => setScope(event.target.value)}
          className="rounded-control border border-control-line bg-surface p-2 text-body-sm text-ink"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-body-sm text-ink-2">{en.quotes.availabilityLabel}</span>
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
      <div className="flex gap-2">
        <Button size="sm" disabled={pending || !price} onClick={() => void submit()}>
          {en.quotes.submitProposal}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
          {en.booking.back}
        </Button>
      </div>
    </div>
  );
}
