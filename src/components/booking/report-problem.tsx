"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function ReportProblem({ bookingId }: { bookingId: string }) {
  const t = useDict();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {t.booking.reportCta}
      </Button>
    );
  }

  async function submit() {
    setPending(true);
    setError(null);
    const result = await postJson<{ ticketId: string }>(`/api/v1/bookings/${bookingId}/report`, {
      subject: subject.trim(),
      message: message.trim(),
    });
    setPending(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setOpen(false);
    router.refresh();
  }

  const valid = subject.trim().length >= 4 && message.trim().length >= 4;

  return (
    <div className="flex flex-col gap-2 rounded-control border border-line bg-surface p-3">
      <label className="flex flex-col gap-1">
        <span className="text-body-sm font-medium text-ink">{t.booking.reportSubject}</span>
        <input
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          maxLength={120}
          className="min-h-11 rounded-control border border-control-line bg-surface p-2 text-body-sm text-ink"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-body-sm font-medium text-ink">{t.booking.reportMessage}</span>
        <textarea
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          rows={3}
          maxLength={2000}
          className="rounded-control border border-control-line bg-surface p-2 text-body-sm text-ink"
        />
      </label>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button variant="danger" size="sm" disabled={pending || !valid} onClick={() => void submit()}>
          {t.booking.reportSubmit}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
          {t.booking.cancelKeep}
        </Button>
      </div>
    </div>
  );
}
