"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, buttonClasses } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import { formatNpr } from "@/lib/money";

type Accepted = { bookingId: string; bookingNo: string };

export function AcceptQuote({
  quoteId,
  proposalId,
  pricePaisa,
  scope,
  slotLabel,
}: {
  quoteId: string;
  proposalId: string;
  pricePaisa?: number;
  scope?: string;
  slotLabel?: string;
}) {
  const t = useDict();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<Accepted | null>(null);
  const [armed, setArmed] = useState(false);
  const armTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(armTimer.current), []);

  function armOrAccept() {
    if (!armed) {
      setArmed(true);
      window.clearTimeout(armTimer.current);
      armTimer.current = window.setTimeout(() => setArmed(false), 5_000);
      return;
    }
    setArmed(false);
    window.clearTimeout(armTimer.current);
    void accept();
  }

  const summary = [
    pricePaisa !== undefined ? formatNpr(pricePaisa) : null,
    scope || null,
    slotLabel || null,
  ]
    .filter(Boolean)
    .join(" · ");

  async function accept() {
    setPending(true);
    setError(null);
    try {
      const result = await postJson<Accepted>(`/api/v1/quotes/${quoteId}/accept`, { proposalId });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setAccepted(result.data);
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setPending(false);
    }
  }

  if (accepted) {
    return (
      <div className="flex flex-col gap-2 rounded-control border border-line bg-brick-100 p-3">
        <p className="text-body-sm font-medium text-ink">{t.quotes.accepted}</p>
        <p className="text-body-sm text-ink-2">{t.booking.codeInBooking}</p>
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
      <Button size="sm" disabled={pending} onClick={() => armOrAccept()}>
        {armed ? (summary ? summary + " · " : "") + t.quotes.accept + " — Tap again to confirm" : t.quotes.accept}
      </Button>
    </div>
  );
}
