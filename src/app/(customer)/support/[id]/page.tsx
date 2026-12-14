import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CustomerReplyForm } from "@/components/support/customer-reply-form";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { getActor } from "@/features/auth/session";
import { getCustomerTicket } from "@/features/support/tickets";
import { dict } from "@/i18n/server";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = {
  title: "Support ticket",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

export default async function SupportTicketPage({ params }: { params: Params }) {
  const t = await dict();
  const actor = await getActor();
  if (!actor) notFound();

  const { id } = await params;
  const ticket = await getCustomerTicket(id, actor.userId);
  if (!ticket) notFound();

  return (
    <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
      <Link href="/support" className="inline-flex min-h-11 items-center text-body-sm text-ink-2 underline underline-offset-4">
        {t.support.back}
      </Link>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-display-lg text-ink">{ticket.subject}</h1>
          <Badge tone={ticket.status === "RESOLVED" ? "success" : "accent"}>
            {ticket.status === "RESOLVED" ? t.support.statusResolved : t.support.statusOpen}
          </Badge>
        </div>
        <p className="text-body-sm text-ink-2">
          {ticket.bookingNo ? `${ticket.bookingNo} · ` : ""}
          {formatDateTime(new Date(ticket.createdAt))}
        </p>
      </div>

      <Card className="flex flex-col gap-3">
        <ol className="flex flex-col gap-3">
          {ticket.messages.map((message) => (
            <li
              key={message.id}
              className={`flex flex-col gap-1 rounded-card border p-3 ${
                message.fromOffice ? "border-brand-700/30 bg-surface-2" : "border-line bg-surface"
              }`}
            >
              <span className="flex flex-wrap items-center justify-between gap-2 text-caption text-muted">
                <span>{message.authorName}</span>
                <span>{formatDateTime(new Date(message.createdAt))}</span>
              </span>
              <p className="whitespace-pre-line break-words text-body-sm text-ink">{message.body}</p>
              {message.attachmentUrl ? (
                <a
                  href={message.attachmentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center self-start break-words text-body-sm text-ink underline underline-offset-4"
                >
                  {t.support.attachment}
                </a>
              ) : null}
            </li>
          ))}
        </ol>
        <div className="border-t border-line pt-3">
          <CustomerReplyForm ticketId={ticket.id} />
        </div>
      </Card>
    </div>
  );
}
