"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function CancelBooking({ bookingId }: { bookingId: string }) {
  const t = useDict();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {t.booking.cancelCta}
      </Button>
    );
  }

  async function submit() {
    setPending(true);
    setError(null);
    const result = await postJson<{ cancelled: boolean }>(`/api/v1/bookings/${bookingId}/cancel`, {
      reason: reason.trim(),
    });
    setPending(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setOpen(false);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2 rounded-control border border-line bg-surface p-3">
      <label className="flex flex-col gap-1">
        <span className="text-body-sm font-medium text-ink">{t.booking.cancelReason}</span>
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={2}
          maxLength={200}
          className="rounded-control border border-control-line bg-surface p-2 text-body-sm text-ink"
        />
      </label>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button variant="danger" size="sm" disabled={pending || reason.trim().length < 3} onClick={() => void submit()}>
          {t.booking.cancelConfirm}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
          {t.booking.cancelKeep}
        </Button>
      </div>
    </div>
  );
}
