import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@/components/app/auto-refresh";
import { QuoteProposalForm } from "@/components/quotes/quote-proposal-form";
import { WorkerJobCard } from "@/components/worker/worker-job-card";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { getAdminSettings } from "@/features/admin/settings";
import { listWorkerJobs } from "@/features/worker/jobs";
import { listWorkerQuoteRequests } from "@/features/quotes/quotes";
import { en } from "@/i18n/en";
import { formatNpr } from "@/lib/money";
import { formatSlotRange } from "@/lib/time";

export const metadata: Metadata = { title: "Jobs", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WorkerJobsPage() {
  const actor = await getActor();
  if (!actor) {
    return (
      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{en.worker.heading}</h1>
        <EmptyState
          title={en.account.signIn}
          body={en.worker.notWorker}
          action={{ href: "/signin", label: en.account.signIn }}
        />
      </div>
    );
  }

  const jobs = await listWorkerJobs(actor.userId);
  if (!jobs.profile) {
    return (
      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{en.worker.heading}</h1>
        <EmptyState title={en.worker.heading} body={en.worker.notWorker} />
        <Link href="/services" className={buttonClasses("secondary", "sm")}>
          {en.catalog.browseAll}
        </Link>
      </div>
    );
  }

  const settings = await getAdminSettings();
  const quoteRequests = settings.featureFlags.quotes
    ? await listWorkerQuoteRequests(actor.userId)
    : [];

  return (
    <div className="container-page flex max-w-[42rem] flex-col gap-6 py-8">
      <div className="flex flex-col gap-1">
        <p className="mono-label">{jobs.profile.displayName}</p>
        <h1 className="font-display text-display-lg text-ink">{en.worker.heading}</h1>
        <p className="text-body-sm text-ink-2">{en.worker.intro}</p>
      </div>

      {jobs.offers.length > 0 ? <AutoRefresh seconds={20} /> : null}

      {quoteRequests.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-heading text-ink">{en.quotes.requestsTitle}</h2>
          <ul className="flex flex-col gap-3">
            {quoteRequests.map((quote) => (
              <li key={quote.id}>
                <Card className="flex flex-col gap-2">
                  <div className="flex flex-col gap-1">
                    <p className="mono-label">{quote.serviceName}</p>
                    <h3 className="font-display text-heading text-ink">{quote.title}</h3>
                  </div>
                  <p className="text-body-sm text-ink-2">{quote.description}</p>
                  <p className="text-body-sm text-ink-2">
                    {formatSlotRange(new Date(quote.slotStart), new Date(quote.slotEnd))} ·{" "}
                    {quote.addressText}
                  </p>
                  {quote.proposal ? (
                    <p className="text-body-sm text-ink-2">
                      {en.quotes.myProposal}: {formatNpr(quote.proposal.pricePaisa)} ·{" "}
                      {quote.proposal.status === "PENDING"
                        ? en.quotes.proposalPending
                        : en.quotes.proposalApproved}
                    </p>
                  ) : (
                    <QuoteProposalForm quoteId={quote.id} />
                  )}
                </Card>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-heading text-ink">{en.worker.offersTitle}</h2>
        {jobs.offers.length === 0 ? (
          <p className="text-body-sm text-muted">{en.worker.noOffers}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {jobs.offers.map((job) => (
              <li key={job.id}>
                <WorkerJobCard job={job} offer />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-heading text-ink">{en.worker.today}</h2>
        {jobs.today.length === 0 ? (
          <p className="text-body-sm text-muted">{en.worker.noJobs}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {jobs.today.map((job) => (
              <li key={job.id}>
                <WorkerJobCard job={job} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-heading text-ink">{en.worker.upcoming}</h2>
        {jobs.upcoming.length === 0 ? (
          <p className="text-body-sm text-muted">{en.worker.noJobs}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {jobs.upcoming.map((job) => (
              <li key={job.id}>
                <WorkerJobCard job={job} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-heading text-ink">{en.worker.history}</h2>
        {jobs.history.length === 0 ? (
          <p className="text-body-sm text-muted">{en.worker.noJobs}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {jobs.history.map((job) => (
              <li key={job.id}>
                <WorkerJobCard job={job} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
