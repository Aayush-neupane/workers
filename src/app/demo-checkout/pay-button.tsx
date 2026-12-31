"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export type DemoCheckout = {
  reference: string;
  amountPaisa: string;
  booking: string;
  method: "ESEWA" | "KHALTI";
  signature: string;
};

export function DemoPayButton({ checkout }: { checkout: DemoCheckout }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/v1/payments/demo-pay", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(checkout),
      });
      const payload = (await response.json().catch(() => null)) as {
        data?: { bookingId?: string };
        error?: { message?: string };
      } | null;
      if (!response.ok || !payload?.data?.bookingId) {
        setError(payload?.error?.message ?? "Payment could not be completed.");
        setBusy(false);
        return;
      }
      router.push(`/bookings/${payload.data.bookingId}`);
      router.refresh();
    } catch {
      setError("Payment could not be completed.");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button size="md" disabled={busy} onClick={() => void pay()}>
        {busy ? "Paying…" : "Pay now (demo)"}
      </Button>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
