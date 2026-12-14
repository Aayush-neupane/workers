import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { pageActor } from "@/features/admin/guard";
import { getAdminCustomer } from "@/features/admin/customers";
import { dict } from "@/i18n/server";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata(): Promise<Metadata> {
  // Gate first and keep the title static: no customer PII in metadata.
  await pageActor("customers.view");
  const t = await dict();
  return {
    title: t.admin.customersTitle,
    robots: { index: false, follow: false },
  };
}

export default async function AdminCustomerDetailPage({ params }: Params) {
  const t = await dict();
  const actor = await pageActor("customers.view");
  if (!actor) return <AdminForbidden title={t.admin.customersTitle} />;

  const { id } = await params;
  const customer = await getAdminCustomer(id);
  if (!customer) notFound();

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={customer.name || customer.phone}
        intro={`${customer.phone} · ${t.portal.loyalty} ${customer.points}`}
      />

      <Card className="flex flex-col gap-2 p-4">
        <h2 className="font-display text-heading text-ink">{t.admin.customerJobs}</h2>
        {customer.bookings.length === 0 ? (
          <p className="text-body-sm text-ink-2">{t.admin.customerJobsEmpty}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {customer.bookings.map((booking) => (
              <li key={booking.id} className="flex items-center justify-between gap-3 py-2">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <Link
                    href={`/admin/bookings/${booking.id}` as never}
                    className="inline-flex min-h-11 items-center text-body-sm font-medium text-ink underline underline-offset-4"
                  >
                    {booking.bookingNo} · {booking.serviceName}
                  </Link>
                  <span className="text-caption text-muted">
                    {formatDateTime(new Date(booking.slotStart))}
                  </span>
                </div>
                <Badge tone={booking.status === "COMPLETED" ? "success" : "info"}>
                  {t.admin.status[booking.status as keyof typeof t.admin.status] ?? booking.status}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="flex flex-col gap-2 p-4">
        <h2 className="font-display text-heading text-ink">{t.admin.customerTickets}</h2>
        {customer.tickets.length === 0 ? (
          <p className="text-body-sm text-ink-2">{t.admin.customerTicketsEmpty}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {customer.tickets.map((ticket) => (
              <li key={ticket.id} className="flex items-center justify-between gap-3 py-2">
                <Link
                  href={`/admin/support/${ticket.id}` as never}
                  className="inline-flex min-h-11 items-center text-body-sm font-medium text-ink underline underline-offset-4"
                >
                  {ticket.subject}
                </Link>
                <Badge tone={ticket.status === "OPEN" ? "accent" : "neutral"}>
                  {ticket.status === "RESOLVED"
                    ? t.admin.ticketResolved
                    : ticket.status === "OPEN"
                      ? t.admin.filterOpen
                      : ticket.status}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
