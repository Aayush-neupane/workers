import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { StatusBadge } from "@/components/admin/status-badge";
import { SupportTicketActions } from "@/components/admin/support-ticket-actions";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { pageActor } from "@/features/admin/guard";
import { can } from "@/features/admin/permissions";
import { getSupportTicket } from "@/features/admin/support";
import { dict } from "@/i18n/server";
import { formatNpr } from "@/lib/money";
import { formatDateTime, formatSlotRange } from "@/lib/time";

export const metadata: Metadata = { title: "Ticket", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminTicketPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const t = await dict();
  const actor = await pageActor("support.view");
  if (!actor) return <AdminForbidden title={t.admin.supportTitle} />;

  const { id } = await params;
  const ticket = await getSupportTicket(id);
  if (!ticket) notFound();

  const canReply = can(actor.roles, "support.reply");
  const canResolve = can(actor.roles, "support.resolve");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link href="/admin/support" className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4">
          {t.admin.ticketBack}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-display-lg text-ink">{ticket.subject}</h1>
          <Badge tone={ticket.status === "RESOLVED" ? "success" : "accent"}>
            {ticket.status === "RESOLVED" ? t.admin.ticketResolved : t.admin.filterOpen}
          </Badge>
        </div>
        <p className="text-body-sm text-ink-2">
          {ticket.customer.name || ticket.customer.phone} · {formatDateTime(new Date(ticket.createdAt))}
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-3">
            <h2 className="font-display text-heading text-ink">{t.admin.ticketThread}</h2>
            {ticket.messages.length === 0 ? (
              <p className="text-body-sm text-muted">{t.admin.ticketNoMessages}</p>
            ) : (
              <ol className="flex flex-col gap-3">
                {ticket.messages.map((message) => {
                  const fromOffice = message.authorId !== ticket.customer.id;
                  return (
                    <li
                      key={message.id}
                      className={`flex flex-col gap-1 rounded-card border p-3 ${
                        fromOffice ? "border-brand-700/30 bg-surface-2" : "border-line bg-surface"
                      }`}
                    >
                      <span className="flex flex-wrap items-center justify-between gap-2 text-caption text-muted">
                        <span>{message.authorName}</span>
                        <span>{formatDateTime(new Date(message.createdAt))}</span>
                      </span>
                      <p className="whitespace-pre-line text-body-sm text-ink">{message.body}</p>
                      {message.attachmentUrl?.startsWith("/api/v1/files/") ? (
                        <a
                          href={message.attachmentUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-11 items-center self-start text-body-sm text-ink underline underline-offset-4"
                        >
                          {t.admin.ticketAttachment}
                        </a>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>

          {canReply || canResolve ? (
            <Card className="flex flex-col gap-3">
              <SupportTicketActions
                ticketId={ticket.id}
                resolved={ticket.status === "RESOLVED"}
                canReply={canReply}
                canResolve={canResolve}
              />
            </Card>
          ) : null}
        </div>

        <Card className="flex h-fit flex-col gap-2">
          <h2 className="font-display text-heading text-ink">{t.admin.ticketContext}</h2>
          {ticket.booking ? (
            <>
              <Link
                href={`/admin/bookings/${ticket.booking.id}` as never}
                className="min-h-11 font-mono tabular text-body-sm text-ink underline underline-offset-4"
              >
                {ticket.booking.bookingNo}
              </Link>
              <StatusBadge status={ticket.booking.status} />
              <dl className="flex flex-col gap-2 text-body-sm">
                <div>
                  <dt className="text-caption text-muted">{t.admin.tableService}</dt>
                  <dd className="text-ink">{ticket.booking.serviceName}</dd>
                </div>
                <div>
                  <dt className="text-caption text-muted">{t.admin.tablePro}</dt>
                  <dd className="text-ink">{ticket.booking.workerName ?? t.admin.unassigned}</dd>
                </div>
                <div>
                  <dt className="text-caption text-muted">{t.admin.detailSlot}</dt>
                  <dd className="text-ink">
                    {formatSlotRange(new Date(ticket.booking.slotStart), new Date(ticket.booking.slotEnd))}
                  </dd>
                </div>
                <div>
                  <dt className="text-caption text-muted">{t.admin.detailAddress}</dt>
                  <dd className="text-ink">
                    {ticket.booking.addressText}
                  </dd>
                </div>
                <div>
                  <dt className="text-caption text-muted">{t.admin.detailAmount}</dt>
                  <dd className="font-mono tabular text-ink">{formatNpr(ticket.booking.estimatePaisa)}</dd>
                </div>
              </dl>
            </>
          ) : (
            <p className="text-body-sm text-muted">{t.admin.ticketNoBooking}</p>
          )}
        </Card>
      </div>
    </div>
  );
}
