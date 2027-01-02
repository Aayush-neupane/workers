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
  // Rotates after a terminal failure so a fresh attempt is a fresh payment.
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  function isAllowedRedirect(raw: string): boolean {
    // Our own checkout page (same origin, relative path) is always allowed.
    if (raw.startsWith("/payments/") && !raw.startsWith("//")) return true;
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return false;
    }
    if (url.protocol !== "https:") return false;
    const envHosts = (process.env.NEXT_PUBLIC_PAYMENT_HOSTS ?? "")
      .split(",")
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);
    const host = url.hostname.toLowerCase();
    if (envHosts.length > 0) return envHosts.includes(host);
    return ["esewa.com.kh", "esewa.com", "khalti.com", "fonepay.com"].some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`),
    );
  }

  async function pay(method: "ESEWA" | "KHALTI") {
    setBusy(method);
    setError(null);

    try {
      const result = await postJson<{ payment: Payment }>(
        "/api/v1/payments/initiate",
        { bookingId, method },
        { "idempotency-key": `${idempotencyKey}-${method}` },
      );
      if (!result.ok) {
        setError(result.message);
        setIdempotencyKey(crypto.randomUUID());
        return;
      }
      if (result.data.payment.redirectUrl) {
        if (!isAllowedRedirect(result.data.payment.redirectUrl)) {
          setError("Payment provider returned an unsafe redirect.");
          setIdempotencyKey(crypto.randomUUID());
          return;
        }
        window.location.assign(result.data.payment.redirectUrl);
        return;
      }
      setStarted(true);
    } catch {
      setError(t.auth.errorGeneric);
      setIdempotencyKey(crypto.randomUUID());
    } finally {
      setBusy(null);
    }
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
