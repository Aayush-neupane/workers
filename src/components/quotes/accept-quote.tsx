"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, buttonClasses } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

type Accepted = { bookingId: string; bookingNo: string; completionCode: string };

export function AcceptQuote({ quoteId, proposalId }: { quoteId: string; proposalId: string }) {
  const t = useDict();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<Accepted | null>(null);

  async function accept() {
    setPending(true);
    setError(null);
    const result = await postJson<Accepted>(`/api/v1/quotes/${quoteId}/accept`, { proposalId });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setAccepted(result.data);
    router.refresh();
  }

  if (accepted) {
    return (
      <div className="flex flex-col gap-2 rounded-control border border-line bg-brick-100 p-3">
        <p className="text-body-sm font-medium text-ink">{t.quotes.accepted}</p>
        <p className="mono-label">{t.booking.codeTitle}</p>
        <p className="font-mono tabular text-[32px] leading-none tracking-[0.2em] text-ink">
          {accepted.completionCode}
        </p>
        <p className="text-body-sm text-ink-2">{t.booking.codeBody}</p>
        <Link href={`/bookings/${accepted.bookingId}`} className={buttonClasses("primary", "sm")}>
          {t.quotes.viewBooking}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button size="sm" disabled={pending} onClick={() => void accept()}>
        {t.quotes.accept}
      </Button>
    </div>
  );
}
