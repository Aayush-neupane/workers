"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { fill } from "@/i18n/en";
import { useDict } from "@/i18n/client";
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
  const t = useDict();
  const [busy, setBusy] = useState<"ESEWA" | "KHALTI" | null>(null);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A retry (or double tap) must replay the same payment, not create another.
  // The method suffix keeps switching providers from colliding with the replay.
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  async function pay(method: "ESEWA" | "KHALTI") {
    setBusy(method);
    setError(null);

    const result = await postJson<{ payment: Payment }>(
      "/api/v1/payments/initiate",
      { bookingId, method },
      { "idempotency-key": `${idempotencyKey}-${method}` },
    );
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
      <p className="text-body-sm text-ink-2">{t.booking.payOnlineBody}</p>
      {started ? (
        <p role="status" className="text-body-sm text-success">
          {t.booking.payStarted}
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
          {fill(t.booking.payOnlineAction, { amount: formatNpr(amountPaisa) })} ·{" "}
          {t.booking.paymentEsewa}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={busy !== null}
          onClick={() => void pay("KHALTI")}
          className="flex-1"
        >
          {fill(t.booking.payOnlineAction, { amount: formatNpr(amountPaisa) })} ·{" "}
          {t.booking.paymentKhalti}
        </Button>
      </div>
      {busy ? (
        <p className="text-caption text-muted">{t.booking.payStarting}</p>
      ) : null}
    </div>
  );
}
