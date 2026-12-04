"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function RescheduleDecision({
  bookingId,
  requestId,
}: {
  bookingId: string;
  requestId: string;
}) {
  const t = useDict();
  const router = useRouter();
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(action: "approve" | "reject") {
    setPending(action);
    setError(null);
    const result = await postJson<{ status: string }>(
      `/api/v1/admin/bookings/${bookingId}/reschedule`,
      { requestId, action, note: note.trim() || undefined },
    );
    setPending(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1">
        <span className="text-body-sm text-ink-2">{t.admin.rescheduleNote}</span>
        <input
          value={note}
          maxLength={200}
          onChange={(event) => setNote(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body-sm text-ink"
        />
      </label>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button size="sm" disabled={pending !== null} onClick={() => void decide("approve")}>
          {t.admin.rescheduleApprove}
        </Button>
        <Button
          variant="danger"
          size="sm"
          disabled={pending !== null || note.trim().length < 3}
          onClick={() => void decide("reject")}
        >
          {t.admin.rescheduleReject}
        </Button>
      </div>
    </div>
  );
}
