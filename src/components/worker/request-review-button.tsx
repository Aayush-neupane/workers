"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

/** One-tap review ask. The server dedupes, so double taps are harmless. */
export function RequestReviewButton({ bookingId }: { bookingId: string }) {
  const t = useDict();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function request() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ requested: boolean }>(
      `/api/v1/worker/jobs/${bookingId}/request-review`,
      {},
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <p role="status" className="text-body-sm text-success">
        {t.worker.reviewRequested}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <div>
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => void request()}>
          {t.worker.reviewRequest}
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
