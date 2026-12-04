"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function SupportTicketForm({ bookings }: { bookings: { id: string; bookingNo: string }[] }) {
  const t = useDict();
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [bookingId, setBookingId] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function submit() {
    setPending(true);
    setError(null);
    const result = await postJson<{ id: string }>("/api/v1/support/tickets", {
      subject: subject.trim(),
      message: message.trim(),
      bookingId: bookingId || undefined,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setSubject("");
    setMessage("");
    setBookingId("");
    setDone(result.data.id);
    router.refresh();
  }

  if (done) {
    return (
      <p className="text-body-sm text-success">
        {t.support.created}{" "}
        <a href={`/support/${done}`} className="underline">
          {t.support.openTicket}
        </a>
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="text-body-sm font-medium text-ink">{t.support.subjectLabel}</span>
        <input
          value={subject}
          maxLength={120}
          onChange={(event) => setSubject(event.target.value)}
          placeholder={t.support.subjectPlaceholder}
          className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body-sm text-ink"
        />
      </label>
      {bookings.length > 0 ? (
        <label className="flex flex-col gap-1">
          <span className="text-body-sm font-medium text-ink">{t.support.bookingLabel}</span>
          <select
            value={bookingId}
            onChange={(event) => setBookingId(event.target.value)}
            className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body-sm text-ink"
          >
            <option value="">{t.support.bookingNone}</option>
            {bookings.map((booking) => (
              <option key={booking.id} value={booking.id}>
                {booking.bookingNo}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="flex flex-col gap-1">
        <span className="text-body-sm font-medium text-ink">{t.support.messageLabel}</span>
        <textarea
          value={message}
          rows={4}
          maxLength={2000}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={t.support.messagePlaceholder}
          className="rounded-control border border-control-line bg-surface p-3 text-body-sm text-ink"
        />
      </label>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button
        disabled={pending || subject.trim().length < 4 || message.trim().length < 4}
        onClick={() => void submit()}
        className="self-start"
      >
        {pending ? t.support.sending : t.support.submit}
      </Button>
    </div>
  );
}
