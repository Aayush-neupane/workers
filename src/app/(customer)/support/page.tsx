import type { Metadata } from "next";
import Link from "next/link";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { SupportTicketForm } from "@/components/support/support-ticket-form";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { listCustomerBookings } from "@/features/booking/booking";
import { listCustomerTickets } from "@/features/support/tickets";
import { en } from "@/i18n/en";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Support",
  robots: { index: false, follow: false },
};

export default async function SupportPage() {
  const actor = await getActor();
  if (!actor) {
    return (
      <div className="flex flex-col">
        <PortalPageHero
          eyebrow={en.portal.customerEyebrow}
          title={en.support.title}
          body={en.account.signedOut}
        />
        <div className="container-page max-w-[34rem] py-8">
          <Card className="flex flex-col gap-3">
            <p className="text-body text-ink-2">{en.account.signedOut}</p>
            <Link href="/signin" className={buttonClasses("primary", "md") + " self-start"}>
              {en.account.signIn}
            </Link>
          </Card>
        </div>
      </div>
    );
  }

  const [tickets, bookings] = await Promise.all([
    listCustomerTickets(actor.userId),
    listCustomerBookings(actor.userId),
  ]);

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={en.portal.customerEyebrow}
        title={en.support.title}
        body={en.support.intro}
      />
      <div className="container-page flex max-w-[42rem] flex-col gap-6 py-8">
      <Card className="flex flex-col gap-4">
        <h2 className="font-display text-heading text-ink">{en.support.newTitle}</h2>
        <SupportTicketForm
          bookings={bookings.map((booking) => ({
            id: booking.id,
            bookingNo: booking.bookingNo,
          }))}
        />
      </Card>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-heading text-ink">{en.support.listTitle}</h2>
        {tickets.length === 0 ? (
          <EmptyState title={en.support.listTitle} body={en.support.empty} />
        ) : (
          <ul className="flex flex-col gap-3">
            {tickets.map((ticket) => (
              <li key={ticket.id}>
                <Link href={`/support/${ticket.id}`} className="block">
                  <Card className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-heading text-ink">{ticket.subject}</h3>
                      <Badge tone={ticket.status === "RESOLVED" ? "success" : "accent"}>
                        {ticket.status === "RESOLVED" ? en.support.statusResolved : en.support.statusOpen}
                      </Badge>
                    </div>
                    <p className="text-body-sm text-ink-2">
                      {ticket.bookingNo ? `${ticket.bookingNo} · ` : ""}
                      {ticket.messageCount} {en.support.messages} ·{" "}
                      {formatDateTime(new Date(ticket.updatedAt))}
                    </p>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>
    </div>
  );
}
