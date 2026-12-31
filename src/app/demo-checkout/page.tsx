import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { verifyCheckoutParams } from "@/features/payments/webhook";
import { getEnv } from "@/lib/env";
import { formatNpr } from "@/lib/money";
import { DemoPayButton } from "./pay-button";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Demo checkout",
  robots: { index: false, follow: false },
};

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function DemoCheckoutPage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const pick = (key: string): string => {
    const value = params[key];
    return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
  };
  const env = getEnv();
  if (env.PAYMENT_DRIVER !== "hmac" || !env.PAYMENT_WEBHOOK_SECRET) notFound();

  const rawMethod = pick("method");
  const amountPaisa = pick("amountPaisa");
  if (rawMethod !== "ESEWA" && rawMethod !== "KHALTI") notFound();
  if (!/^\d+$/.test(amountPaisa)) notFound();
  const method: "ESEWA" | "KHALTI" = rawMethod;

  const checkout = {
    reference: pick("reference"),
    amountPaisa,
    booking: pick("booking"),
    method,
    signature: pick("signature"),
  };
  try {
    verifyCheckoutParams(checkout, env.PAYMENT_WEBHOOK_SECRET);
  } catch {
    notFound();
  }

  const amount = Number(amountPaisa);

  return (
    <main className="container-page flex min-h-dvh max-w-[34rem] flex-col justify-center gap-5 py-10">
      <div>
        <p className="mono-label text-brand-700">Demo checkout</p>
        <h1 className="mt-2 font-display text-display-lg font-semibold text-ink">
          Pay {formatNpr(amount)}
        </h1>
        <p className="mt-2 text-body-sm text-ink-2">
          Demo gateway for booking {checkout.booking} ({method === "ESEWA" ? "eSewa" : "Khalti"}).
          No real money moves — this only marks the booking paid for the demo.
        </p>
      </div>

      <Card className="flex flex-col gap-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-body-sm">
          <dt className="text-muted">Booking</dt>
          <dd className="font-mono text-ink">{checkout.booking}</dd>
          <dt className="text-muted">Amount</dt>
          <dd className="font-mono text-ink">{formatNpr(amount)}</dd>
          <dt className="text-muted">Method</dt>
          <dd className="text-ink">{method === "ESEWA" ? "eSewa" : "Khalti"}</dd>
          <dt className="text-muted">Reference</dt>
          <dd className="font-mono text-caption break-all text-ink-2">{checkout.reference}</dd>
        </dl>
        <DemoPayButton checkout={checkout} />
      </Card>

      <Link href="/bookings" className={buttonClasses("secondary", "sm") + " self-start"}>
        Cancel and return to bookings
      </Link>
    </main>
  );
}
