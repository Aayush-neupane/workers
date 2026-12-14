"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import { parseRupeesToPaisa } from "@/lib/money";

export function QuoteProposalForm({ quoteId }: { quoteId: string }) {
  const t = useDict();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState("");
  const [scope, setScope] = useState("");
  const [availability, setAvailability] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<"PENDING" | "APPROVED" | null>(null);

  async function submit() {
    let pricePaisa: number;
    try {
      pricePaisa = parseRupeesToPaisa(price);
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : t.quotes.priceLabel);
      return;
    }
    if (!Number.isInteger(pricePaisa) || pricePaisa <= 0) {
      setError(t.quotes.priceLabel);
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await postJson<{ status: "PENDING" | "APPROVED" }>(
        `/api/v1/worker/quotes/${quoteId}/proposals`,
        { pricePaisa, scope: scope.trim(), availability: availability.trim() },
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setDone(result.data.status);
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <p role="status" className="text-body-sm text-success">
        {done === "PENDING" ? t.quotes.proposalPendingNote : t.quotes.proposalApproved}
      </p>
    );
  }

  if (!open) {
    return (
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        {t.quotes.submitProposal}
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <label className="flex flex-col gap-1">
        <span className="text-body-sm text-ink-2">{t.quotes.priceLabel} (Rs)</span>
        <input
          type="text"
          inputMode="decimal"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-body-sm text-ink-2">{t.quotes.scopeLabel}</span>
        <textarea
          value={scope}
          rows={2}
          maxLength={500}
          onChange={(event) => setScope(event.target.value)}
          className="rounded-control border border-control-line bg-surface p-2 text-body-sm text-ink"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-body-sm text-ink-2">{t.quotes.availabilityLabel}</span>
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
          {t.quotes.submitProposal}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
          {t.booking.back}
        </Button>
      </div>
    </div>
  );
}
