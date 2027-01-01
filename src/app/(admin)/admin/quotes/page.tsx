import type { Metadata } from "next";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { OfficeQuoteForm } from "@/components/admin/office-quote-form";
import { QuoteDecision } from "@/components/admin/quote-decision";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { listAssignableWorkersFor } from "@/features/admin/bookings";
import { pageActor } from "@/features/admin/guard";
import { listOpenQuoteRequests, listPendingQuoteProposals } from "@/features/quotes/quotes";
import { dict } from "@/i18n/server";
import { formatNpr } from "@/lib/money";
import { formatDateTime, formatSlotRange } from "@/lib/time";

export const metadata: Metadata = {
  title: "Quotes",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function AdminQuotesPage() {
  const t = await dict();
  const actor = await pageActor("bookings.assign");
  if (!actor) return <AdminForbidden title={t.admin.quotesTitle} />;

  const [requests, proposals] = await Promise.all([
    listOpenQuoteRequests(),
    listPendingQuoteProposals(),
  ]);
  const assignable = await listAssignableWorkersFor(
    requests.map((request) => ({
      id: request.id,
      serviceId: request.serviceId,
      slotStart: request.slotStart,
      slotEnd: request.slotEnd,
    })),
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-display-lg text-ink">{t.admin.quotesTitle}</h1>
        <p className="text-body-sm text-ink-2">{t.admin.quotesIntro}</p>
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="font-display text-title text-ink">{t.admin.quotesToPriceTitle}</h2>
          <span className="mono-label text-muted">{requests.length}</span>
        </div>
        {requests.length === 0 ? (
          <EmptyState title={t.admin.quotesToPriceTitle} body={t.admin.quotesToPriceEmpty} />
        ) : (
          <ul className="flex flex-col gap-3">
            {requests.map((request) => (
              <li key={request.id}>
                <Card className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1">
                    <p className="mono-label">{request.serviceName}</p>
                    <h3 className="font-display text-heading text-ink">{request.title}</h3>
                    <p className="text-body-sm text-ink-2">
                      {formatSlotRange(new Date(request.slotStart), new Date(request.slotEnd))} ·{" "}
                      {request.customerName} · {request.customerPhone}
                    </p>
                    <p className="text-caption text-muted">{request.addressText}</p>
                    <p className="text-body-sm text-ink-2">{request.description}</p>
                    {request.quotes.map((quote, index) => (
                      <p key={index} className="text-caption text-ink-2">
                        {t.admin.quoteSentLabel}: {formatNpr(quote.pricePaisa)} · {quote.status}
                      </p>
                    ))}
                  </div>
                  <OfficeQuoteForm
                    quoteId={request.id}
                    workers={assignable.get(request.id) ?? []}
                  />
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="font-display text-title text-ink">{t.admin.quotesApprovalTitle}</h2>
          <span className="mono-label text-muted">{proposals.length}</span>
        </div>
        {proposals.length === 0 ? (
          <EmptyState title={t.admin.quotesApprovalTitle} body={t.admin.quotesEmpty} />
        ) : (
          <ul className="flex flex-col gap-3">
            {proposals.map((proposal) => (
              <li key={proposal.id}>
                <Card className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <p className="mono-label">{proposal.serviceName}</p>
                      <h3 className="font-display text-heading text-ink">{proposal.requestTitle}</h3>
                      <p className="text-body-sm text-ink-2">
                        {proposal.workerName} · {proposal.customerName}
                      </p>
                      <p className="text-caption text-muted">
                        {formatDateTime(new Date(proposal.createdAt))}
                      </p>
                    </div>
                    <span className="font-mono tabular text-price text-ink">
                      {formatNpr(proposal.pricePaisa)}
                    </span>
                  </div>
                  {proposal.scope ? (
                    <p className="text-body-sm text-ink-2">{proposal.scope}</p>
                  ) : null}
                  {proposal.availability ? (
                    <p className="text-body-sm text-ink-2">{proposal.availability}</p>
                  ) : null}
                  <QuoteDecision proposalId={proposal.id} />
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
