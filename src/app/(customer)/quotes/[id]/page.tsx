import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AcceptQuote } from "@/components/quotes/accept-quote";
import { Badge } from "@/components/ui/badge";
import { CancelQuoteButton } from "./cancel-quote-button";
import { Card } from "@/components/ui/card";
import { getActor } from "@/features/auth/session";
import { getCustomerQuote } from "@/features/quotes/quotes";
import { dict } from "@/i18n/server";
import { formatNpr } from "@/lib/money";
import { formatSlotRange } from "@/lib/time";

export const metadata: Metadata = {
  title: "Your quote",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

export default async function QuoteDetailPage({ params }: { params: Params }) {
  const t = await dict();
  const actor = await getActor();
  if (!actor) notFound();

  const { id } = await params;
  const quote = await getCustomerQuote(id, actor.userId);
  if (!quote) notFound();

  return (
    <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
      <Link href="/bookings" className="inline-flex min-h-11 items-center text-body-sm text-ink-2 underline underline-offset-4">
        {t.bookings.heading}
      </Link>

      <div className="flex flex-col gap-2">
        <p className="mono-label">{quote.serviceName}</p>
        <h1 className="font-display text-display-lg text-ink">{quote.title}</h1>
        <Badge tone={quote.status === "ACCEPTED" ? "success" : "info"}>
          {t.quotes.status[quote.status]}
        </Badge>
      </div>

      <Card className="flex flex-col gap-2">
        <h2 className="font-display text-heading text-ink">{t.quotes.requestTitle}</h2>
        <p className="break-words text-body-sm text-ink-2">{quote.description}</p>
        <p className="text-body-sm text-ink-2">
          {formatSlotRange(new Date(quote.slotStart), new Date(quote.slotEnd))}
        </p>
        <p className="text-body-sm text-ink-2">{quote.addressText}</p>
      </Card>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-heading text-ink">{t.quotes.proposalsTitle}</h2>
        {quote.proposals.length === 0 ? (
          <p className="text-body-sm text-muted">{t.quotes.noProposals}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {quote.proposals.map((proposal) => (
              <li key={proposal.id}>
                <Card className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col">
                      <h3 className="font-display text-heading text-ink">{proposal.workerName}</h3>
                      <span className="text-caption text-muted">
                        {proposal.ratingCount > 0 && proposal.ratingAvg
                          ? `★ ${proposal.ratingAvg.toFixed(1)} (${proposal.ratingCount}) · `
                          : ""}
                        {proposal.completedJobs} {t.quotes.jobsLabel}
                      </span>
                    </div>
                    <span className="font-mono tabular text-price text-ink">
                      {formatNpr(proposal.pricePaisa)}
                    </span>
                  </div>
                  {proposal.scope ? (
                    <p className="break-words text-body-sm text-ink-2">
                      <span className="font-medium text-ink">{t.quotes.scopeLabel}: </span>
                      {proposal.scope}
                    </p>
                  ) : null}
                  {proposal.availability ? (
                    <p className="break-words text-body-sm text-ink-2">
                      <span className="font-medium text-ink">{t.quotes.availabilityLabel}: </span>
                      {proposal.availability}
                    </p>
                  ) : null}
                  <p className="text-caption text-muted">{t.quotes.proposalApproved}</p>
                  {quote.status === "OPEN" || quote.status === "QUOTED" ? (
                    <AcceptQuote
                      quoteId={quote.id}
                      proposalId={proposal.id}
                      pricePaisa={proposal.pricePaisa}
                      scope={proposal.scope}
                      slotLabel={formatSlotRange(new Date(quote.slotStart), new Date(quote.slotEnd))}
                    />
                  ) : proposal.status === "ACCEPTED" ? (
                    <Badge tone="success">{t.quotes.accepted}</Badge>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {quote.bookingId ? (
        <Link href={`/bookings/${quote.bookingId}`} className="inline-flex min-h-11 items-center text-body-sm text-ink-2 underline underline-offset-4">
          {t.quotes.viewBooking}
        </Link>
      ) : null}

      {quote.status === "OPEN" || quote.status === "QUOTED" ? (
        <CancelQuoteButton quoteId={quote.id} />
      ) : null}
    </div>
  );
}
