"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { en, fill } from "@/i18n/en";
import { postJson } from "@/lib/client-api";
import { formatNpr } from "@/lib/money";

type Payment = {
  id: string;
  status: string;
  redirectUrl: string | null;
};

export function PayOnline({
  bookingId,
  amountPaisa,
}: {
  bookingId: string;
  amountPaisa: number;
}) {
  const [busy, setBusy] = useState<"ESEWA" | "KHALTI" | null>(null);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay(method: "ESEWA" | "KHALTI") {
    setBusy(method);
    setError(null);

    const result = await postJson<{ payment: Payment }>("/api/v1/payments/initiate", {
      bookingId,
      method,
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    if (result.data.payment.redirectUrl) {
      window.location.assign(result.data.payment.redirectUrl);
      return;
    }
    setStarted(true);
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-body-sm text-ink-2">{en.booking.payOnlineBody}</p>
      {started ? (
        <p role="status" className="text-body-sm text-success">
          {en.booking.payStarted}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          size="sm"
          disabled={busy !== null}
          onClick={() => void pay("ESEWA")}
          className="flex-1"
        >
          {fill(en.booking.payOnlineAction, { amount: formatNpr(amountPaisa) })} ·{" "}
          {en.booking.paymentEsewa}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={busy !== null}
          onClick={() => void pay("KHALTI")}
          className="flex-1"
        >
          {fill(en.booking.payOnlineAction, { amount: formatNpr(amountPaisa) })} ·{" "}
          {en.booking.paymentKhalti}
        </Button>
      </div>
      {busy ? (
        <p className="text-caption text-muted">{en.booking.payStarting}</p>
      ) : null}
    </div>
  );
}
