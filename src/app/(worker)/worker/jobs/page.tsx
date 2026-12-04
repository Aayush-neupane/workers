import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@/components/app/auto-refresh";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { PortalStat } from "@/components/portal/portal-stat";
import { QuoteProposalForm } from "@/components/quotes/quote-proposal-form";
import { WorkerJobCard } from "@/components/worker/worker-job-card";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getAdminSettings } from "@/features/admin/settings";
import { getActor } from "@/features/auth/session";
import { listWorkerQuoteRequests } from "@/features/quotes/quotes";
import { listWorkerJobs } from "@/features/worker/jobs";
import { getWorkerEarnings } from "@/features/worker/onboarding";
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
          action={{ href: "/signin?next=/worker/jobs", label: en.account.signIn }}
        />
      </div>
    );
  }

  const [jobs, earnings, settings] = await Promise.all([
    listWorkerJobs(actor.userId),
    getWorkerEarnings(actor.userId),
    getAdminSettings(),
  ]);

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

  const quoteRequests = settings.featureFlags.quotes
    ? await listWorkerQuoteRequests(actor.userId)
    : [];
  const rating = jobs.profile.ratingAvg ? jobs.profile.ratingAvg.toFixed(1) : "—";

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={en.portal.workerEyebrow}
        title={en.portal.workerTitle}
        body={en.portal.workerBody}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={jobs.profile.verificationState === "VERIFIED" ? "success" : "accent"}>
              {jobs.profile.verificationState === "VERIFIED"
                ? en.portal.verifiedPro
                : jobs.profile.verificationState}
            </Badge>
            <span className="text-body-sm text-ink-2">{jobs.profile.displayName}</span>
            <span className="text-caption text-muted">
              {jobs.profile.completedJobs} {en.portal.jobsDone.toLowerCase()}
            </span>
          </div>
        }
        actions={
          <Link href="/worker/availability" className={buttonClasses("secondary", "sm")}>
            {en.portal.editAvailability}
          </Link>
        }
      />

      <div className="container-page py-8">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <PortalStat
            label={en.portal.today}
            value={String(jobs.today.length)}
            hint={`${jobs.upcoming.length} upcoming`}
          />
          <PortalStat
            label={en.portal.openOffers}
            value={String(jobs.offers.length)}
            hint={jobs.offers.length > 0 ? "Respond within 15 minutes" : "No action needed"}
          />
          <PortalStat
            label={en.portal.netEarnings}
            value={earnings ? formatNpr(earnings.netPaisa) : "—"}
            hint={earnings ? `${earnings.jobs} completed jobs` : "No ledger yet"}
          />
          <PortalStat
            label={en.portal.rating}
            value={rating}
            hint={`${jobs.profile.ratingCount} reviews`}
          />
        </dl>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_320px]">
          <div className="flex min-w-0 flex-col gap-8">
            {jobs.offers.length > 0 ? (
              <section className="flex flex-col gap-3">
                <AutoRefresh seconds={20} />
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 className="font-display text-[24px] font-semibold text-ink">
                    {en.worker.offersTitle}
                  </h2>
                  <span className="mono-label text-muted">{jobs.offers.length} waiting</span>
                </div>
                <ul className="flex flex-col gap-3">
                  {jobs.offers.map((job) => (
                    <li key={job.id}>
                      <WorkerJobCard job={job} offer />
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 className="font-display text-[24px] font-semibold text-ink">
                  {en.worker.today}
                </h2>
                <span className="mono-label text-muted">{jobs.today.length} jobs</span>
              </div>
              {jobs.today.length === 0 ? (
                <EmptyState title={en.worker.noJobs} body="Accepted jobs for today appear here." />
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
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 className="font-display text-[24px] font-semibold text-ink">
                  {en.worker.upcoming}
                </h2>
                <span className="mono-label text-muted">{jobs.upcoming.length} scheduled</span>
              </div>
              {jobs.upcoming.length === 0 ? (
                <EmptyState title={en.worker.noJobs} body="New accepted jobs will appear here." />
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

            {quoteRequests.length > 0 ? (
              <section className="flex flex-col gap-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 className="font-display text-[24px] font-semibold text-ink">
                    {en.quotes.requestsTitle}
                  </h2>
                  <span className="mono-label text-muted">{quoteRequests.length} open</span>
                </div>
                <ul className="flex flex-col gap-3">
                  {quoteRequests.map((quote) => (
                    <li key={quote.id}>
                      <Card className="flex flex-col gap-2 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="mono-label text-muted">{quote.serviceName}</p>
                            <h3 className="font-display text-[18px] font-semibold text-ink">
                              {quote.title}
                            </h3>
                          </div>
                          <span className="text-caption text-ink-2">
                            {formatSlotRange(new Date(quote.slotStart), new Date(quote.slotEnd))}
                          </span>
                        </div>
                        <p className="text-body-sm text-ink-2">{quote.description}</p>
                        <p className="text-caption text-muted">{quote.addressText}</p>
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

            {jobs.history.length > 0 ? (
              <details className="flex flex-col gap-3">
                <summary className="flex min-h-11 cursor-pointer items-center font-display text-[20px] font-semibold text-ink">
                  {en.worker.history} ({jobs.history.length})
                </summary>
                <ul className="mt-3 flex flex-col gap-3">
                  {jobs.history.map((job) => (
                    <li key={job.id}>
                      <WorkerJobCard job={job} />
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>

          <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
            <div className="rounded-card bg-brand-900 p-5 text-white">
              <p className="mono-label text-brick-300">{en.portal.netEarnings}</p>
              <p className="mt-1 font-display text-[38px] leading-none font-semibold text-white">
                {earnings ? formatNpr(earnings.netPaisa) : "—"}
              </p>
              <p className="mt-2 text-body-sm text-white/70">
                {earnings
                  ? `${formatNpr(earnings.commissionDuePaisa)} commission due`
                  : "Complete a job to start your ledger."}
              </p>
              <Link
                href="/worker/earnings"
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-pill bg-brick-300 px-4 text-body-sm font-semibold text-brand-900"
              >
                {en.portal.viewEarnings}
              </Link>
            </div>

            <Card className="flex flex-col gap-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-[18px] font-semibold text-ink">
                  {en.portal.availability}
                </h2>
                <Link
                  href="/worker/availability"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center px-1 text-caption text-brand-700 underline underline-offset-4"
                >
                  Edit
                </Link>
              </div>
              <p className="text-body-sm text-ink-2">
                Mon–Sat, 8:00–18:00. Jobs are offered only inside your saved windows.
              </p>
              <Link href="/worker/profile" className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4">
                {en.portal.viewProfile}
              </Link>
            </Card>

            <Card className="flex flex-col gap-2 p-4">
              <h2 className="font-display text-[18px] font-semibold text-ink">{en.portal.support}</h2>
              <p className="text-body-sm text-ink-2">
                Office help with a job, a customer or a payout.
              </p>
              <Link
                href="/support"
                className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4"
              >
                Open support
              </Link>
            </Card>
          </aside>
        </div>
      </div>
    </div>
  );
}
