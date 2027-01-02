import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getActor } from "@/features/auth/session";
import { esewaCheckoutFor } from "@/features/payments/checkout";
import { fill } from "@/i18n/en";
import { dict } from "@/i18n/server";
import { formatNpr } from "@/lib/money";

export const metadata: Metadata = {
  title: "Pay with eSewa",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function EsewaCheckoutPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const actor = await getActor();
  if (!actor) redirect(`/signin?next=${encodeURIComponent(`/payments/esewa/${ref}`)}`);

  const t = await dict();
  let checkout: Awaited<ReturnType<typeof esewaCheckoutFor>>;
  try {
    checkout = await esewaCheckoutFor({ customerId: actor.userId, reference: ref });
  } catch {
    notFound();
  }

  return (
    <section className="container-page flex max-w-[34rem] flex-col gap-5 py-10">
      <h1 className="font-display text-display-lg text-ink">{t.paymentCheckout.title}</h1>
      <Card className="flex flex-col gap-4">
        <p className="text-body-sm text-ink-2">
          {fill(t.paymentCheckout.body, { amount: formatNpr(checkout.amountPaisa) })}
        </p>
        <form action={checkout.action} method="post" className="flex flex-col gap-3">
          {Object.entries(checkout.fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <Button type="submit" size="md" className="w-full">
            {t.paymentCheckout.continue}
          </Button>
        </form>
      </Card>
    </section>
  );
}
