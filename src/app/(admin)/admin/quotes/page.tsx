import type { Metadata } from "next";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { QuoteDecision } from "@/components/admin/quote-decision";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageActor } from "@/features/admin/guard";
import { listPendingQuoteProposals } from "@/features/quotes/quotes";
import { dict } from "@/i18n/server";
import { formatNpr } from "@/lib/money";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = {
  title: "Quotes",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function AdminQuotesPage() {
  const t = await dict();
  const actor = await pageActor("bookings.assign");
  if (!actor) return <AdminForbidden title={t.admin.quotesTitle} />;

  const proposals = await listPendingQuoteProposals();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-display-lg text-ink">{t.admin.quotesTitle}</h1>
        <p className="text-body-sm text-ink-2">{t.admin.quotesIntro}</p>
      </div>

      {proposals.length === 0 ? (
        <EmptyState title={t.admin.quotesTitle} body={t.admin.quotesEmpty} />
      ) : (
        <>
          <p className="text-caption text-muted">
            {t.admin.showingLatest.replace("{count}", String(proposals.length))}
          </p>
          <ul className="flex flex-col gap-3">
          {proposals.map((proposal) => (
            <li key={proposal.id}>
              <Card className="flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <p className="mono-label">{proposal.serviceName}</p>
                    <h2 className="font-display text-heading text-ink">{proposal.requestTitle}</h2>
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
        </>
      )}
    </div>
  );
}
