"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function RevealCompletionCode({ bookingId }: { bookingId: string }) {
  const t = useDict();
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reveal() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ code: string }>(
      `/api/v1/bookings/${bookingId}/completion-code`,
      {},
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setCode(result.data.code);
  }

  if (code) {
    return (
      <div className="flex flex-col gap-1">
        <p className="font-mono tabular text-[40px] leading-none tracking-[0.2em] text-ink">{code}</p>
        <p className="text-caption text-ink-2">{t.booking.codeOnce}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Button size="sm" disabled={busy} onClick={() => void reveal()}>
        {busy ? t.booking.codeRevealing : t.booking.codeReveal}
      </Button>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
