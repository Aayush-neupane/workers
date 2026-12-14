import type { Metadata } from "next";
import Link from "next/link";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { SupportTicketForm } from "@/components/support/support-ticket-form";
import { WhatsAppSupportLink } from "@/components/support/whatsapp-support-link";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { listCustomerBookings } from "@/features/booking/booking";
import { listCustomerTickets } from "@/features/support/tickets";
import { dict } from "@/i18n/server";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Support",
  robots: { index: false, follow: false },
};

export default async function SupportPage() {
  const t = await dict();
  const actor = await getActor();
  if (!actor) {
    return (
      <div className="flex flex-col">
        <PortalPageHero
          eyebrow={t.portal.customerEyebrow}
          title={t.support.title}
          body={t.account.signedOut}
        />
        <div className="container-page max-w-[34rem] py-8">
          <Card className="flex flex-col gap-3">
            <p className="text-body text-ink-2">{t.account.signedOut}</p>
            <Link href="/signin?next=/support" className={buttonClasses("primary", "md") + " self-start"}>
              {t.account.signIn}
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
        eyebrow={t.portal.customerEyebrow}
        title={t.support.title}
        body={t.support.intro}
      />
      <div className="container-page grid max-w-[980px] gap-8 py-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-heading text-ink">{t.support.newTitle}</h2>
          <WhatsAppSupportLink label={t.support.whatsapp} />
        </div>
        <SupportTicketForm
          bookings={bookings.map((booking) => ({
            id: booking.id,
            bookingNo: booking.bookingNo,
          }))}
        />
      </Card>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-heading text-ink">{t.support.listTitle}</h2>
        {tickets.length === 0 ? (
          <EmptyState title={t.support.empty} body={t.support.emptyBody} />
        ) : (
          <ul className="flex flex-col gap-3">
            {tickets.map((ticket) => (
              <li key={ticket.id}>
                <Link href={`/support/${ticket.id}`} className="block">
                  <Card className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-heading text-ink">{ticket.subject}</h3>
                      <Badge tone={ticket.status === "RESOLVED" ? "success" : "accent"}>
                        {ticket.status === "RESOLVED" ? t.support.statusResolved : t.support.statusOpen}
                      </Badge>
                    </div>
                    <p className="text-body-sm text-ink-2">
                      {ticket.bookingNo ? `${ticket.bookingNo} · ` : ""}
                      {ticket.messageCount} {t.support.messages} ·{" "}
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
