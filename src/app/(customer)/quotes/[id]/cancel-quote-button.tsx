"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function CancelQuoteButton({ quoteId }: { quoteId: string }) {
  const t = useDict();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState(false);

  async function cancel() {
    setPending(true);
    setError(null);
    const result = await postJson<{ cancelled: boolean }>(`/api/v1/quotes/${quoteId}/cancel`, {});
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setCancelled(true);
    router.refresh();
  }

  if (cancelled) {
    return <p className="text-body-sm text-ink-2">{t.quotes.status.CANCELLED}</p>;
  }

  if (!confirming) {
    return (
      <Button size="sm" variant="secondary" disabled={pending} onClick={() => setConfirming(true)}>
        {t.booking.cancelCta}
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={pending} onClick={() => void cancel()}>
          {t.booking.cancelConfirm}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={pending}
          onClick={() => {
            setConfirming(false);
            setError(null);
          }}
        >
          {t.booking.cancelKeep}
        </Button>
      </div>
    </div>
  );
}
