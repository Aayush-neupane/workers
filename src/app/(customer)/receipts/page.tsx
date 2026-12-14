import type { Metadata } from "next";
import Link from "next/link";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { PortalStat } from "@/components/portal/portal-stat";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { listCustomerBookings } from "@/features/booking/booking";
import { getActor } from "@/features/auth/session";
import { dict } from "@/i18n/server";
import { formatNpr } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Receipts",
  description: "Your completed jobs with prices, discounts and payment status.",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function ReceiptsPage() {
  const t = await dict();
  const actor = await getActor();
  if (!actor) redirect("/signin?next=/receipts");

  const bookings = (await listCustomerBookings(actor.userId)).filter(
    (booking) => booking.status === "COMPLETED",
  );
  const net = (booking: (typeof bookings)[number]) =>
    booking.finalPaisa ?? Math.max(0, booking.estimatePaisa - booking.discountPaisa);
  const parts = (booking: (typeof bookings)[number]) =>
    booking.parts
      .filter((part) => part.status === "APPROVED")
      .reduce((sum, part) => sum + part.amountPaisa, 0);
  const paid = bookings.reduce((sum, booking) => sum + net(booking), 0);

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={t.portal.customerEyebrow}
        title={t.receipts.title}
        body={t.receipts.intro}
        actions={
          <Link
            href="/bookings"
            className="inline-flex min-h-11 items-center rounded-pill border border-control-line bg-surface px-4 text-body-sm font-medium text-ink"
          >
            {t.bookings.heading}
          </Link>
        }
      />

      <div className="container-page flex max-w-[52rem] flex-col gap-6 py-8">
        {bookings.length > 0 ? (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5">
            <PortalStat label={t.receipts.jobs} value={String(bookings.length)} hint={t.receipts.jobsHint} />
            <PortalStat label={t.receipts.paid} value={formatNpr(paid)} hint={t.receipts.paidHint} />
          </dl>
        ) : null}

        {bookings.length === 0 ? (
          <EmptyState title={t.receipts.title} body={t.receipts.empty} />
        ) : (
          <ul className="flex flex-col gap-3">
            {bookings.map((booking) => (
              <li key={booking.id}>
                <Card className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <Link
                      href={`/bookings/${booking.id}`}
                      className="inline-flex min-h-11 items-center font-display text-heading text-ink underline underline-offset-4"
                    >
                      {booking.bookingNo}
                    </Link>
                    <span className="font-mono tabular text-body font-semibold text-ink">
                      {formatNpr(net(booking))}
                    </span>
                  </div>
                  <p className="text-body-sm text-ink-2">
                    {booking.service.name} · {formatDateTime(new Date(booking.slotStart))}
                  </p>
                  <p className="text-caption text-muted">
                    {booking.paymentMethod === "CASH" ? t.receipts.cash : booking.paymentMethod} ·{" "}
                    {t.booking.paymentStatusLabels[
                      booking.paymentStatus as keyof typeof t.booking.paymentStatusLabels
                    ] ?? booking.paymentStatus}
                    {booking.discountPaisa > 0
                      ? ` · ${t.receipts.saved} ${formatNpr(booking.discountPaisa)}`
                      : ""}
                    {booking.worker ? ` · ${booking.worker.name}` : ""}
                  </p>
                  {parts(booking) > 0 ? (
                    <p className="text-caption text-ink-2">
                      {t.receipts.partsCash}: {formatNpr(parts(booking))}
                    </p>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
