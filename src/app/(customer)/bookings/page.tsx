import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { listCustomerBookings } from "@/features/booking/booking";
import { STATUS_LABEL_KEYS } from "@/features/booking/state";
import { en } from "@/i18n/en";
import { formatNpr } from "@/lib/money";
import { formatSlotRange } from "@/lib/time";

export const metadata: Metadata = { title: "Bookings" };
export const dynamic = "force-dynamic";

export default async function BookingsPage() {
  const actor = await getActor();

  if (!actor) {
    return (
      <div className="container-page flex flex-col gap-6 py-8">
        <h1 className="font-display text-display-lg text-ink">{en.bookings.heading}</h1>
        <EmptyState
          title={en.account.signIn}
          body={en.bookings.signIn}
          action={{ href: "/services", label: en.catalog.browseAll }}
        />
      </div>
    );
  }

  const bookings = await listCustomerBookings(actor.userId);

  return (
    <div className="container-page flex flex-col gap-6 py-8">
      <h1 className="font-display text-display-lg text-ink">{en.bookings.heading}</h1>

      {bookings.length === 0 ? (
        <EmptyState
          title={en.bookings.heading}
          body={en.bookings.empty}
          action={{ href: "/services", label: en.catalog.browseAll }}
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {bookings.map((booking) => (
            <li key={booking.id}>
              <Link href={`/bookings/${booking.id}`} className="block">
                <Card className="flex flex-col gap-2 transition-colors hover:border-brand-700">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <p className="mono-label">{booking.bookingNo}</p>
                      <h2 className="font-display text-heading text-ink">{booking.service.name}</h2>
                    </div>
                    <Badge tone={booking.status === "COMPLETED" ? "success" : "info"}>
                      {en.booking.status[STATUS_LABEL_KEYS[booking.status] as keyof typeof en.booking.status]}
                    </Badge>
                  </div>
                  <p className="text-body-sm text-ink-2">
                    {formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))}
                  </p>
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="font-mono tabular text-body-sm text-ink">
                      {formatNpr(booking.estimatePaisa)}
                    </span>
                    <span className="text-body-sm text-ink-2 underline underline-offset-4">
                      {en.bookings.view}
                    </span>
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
