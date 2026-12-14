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
import { dict } from "@/i18n/server";
import { formatNpr } from "@/lib/money";
import { formatSlotRange } from "@/lib/time";

export const metadata: Metadata = { title: "Jobs", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WorkerJobsPage() {
  const t = await dict();
  const actor = await getActor();

  if (!actor) {
    return (
      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{t.worker.heading}</h1>
        <EmptyState
          title={t.account.signIn}
          body={t.worker.notWorker}
          action={{ href: "/signin?next=/worker/jobs", label: t.account.signIn }}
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
        <h1 className="font-display text-display-lg text-ink">{t.worker.heading}</h1>
        <EmptyState title={t.worker.heading} body={t.worker.notWorker} />
        <Link href="/services" className={buttonClasses("secondary", "sm")}>
          {t.catalog.browseAll}
        </Link>
      </div>
    );
  }

  const quoteRequests = settings.featureFlags.quotes
    ? await listWorkerQuoteRequests(actor.userId)
    : [];
  const rating = jobs.profile.ratingAvg ? jobs.profile.ratingAvg.toFixed(1) : "—";
  const noJobs = jobs.today.length === 0 && jobs.upcoming.length === 0;

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={t.portal.workerEyebrow}
        title={t.portal.workerTitle}
        body={t.portal.workerBody}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={jobs.profile.verificationState === "VERIFIED" ? "success" : "accent"}>
              {jobs.profile.verificationState === "VERIFIED"
                ? t.portal.verifiedPro
                : (t.worker.stateLabels[
                    jobs.profile.verificationState as keyof typeof t.worker.stateLabels
                  ] ?? jobs.profile.verificationState)}
            </Badge>
            <span className="text-body-sm text-ink-2">{jobs.profile.displayName}</span>
            <span className="text-caption text-muted">
              {jobs.profile.completedJobs} {t.portal.jobsDone.toLowerCase()}
            </span>
          </div>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/worker/week" className={buttonClasses("secondary", "sm")}>
              {t.worker.weekTitle}
            </Link>
            <Link href="/worker/availability" className={buttonClasses("secondary", "sm")}>
              {t.portal.editAvailability}
            </Link>
          </div>
        }
      />

      <div className="container-page py-8">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
          <PortalStat
            label={t.portal.today}
            value={String(jobs.today.length)}
            hint={t.worker.upcomingCount.replace("{count}", String(jobs.upcoming.length))}
          />
          <PortalStat
            label={t.portal.openOffers}
            value={String(jobs.offers.length)}
            hint={
              jobs.offers.length > 0 ? t.worker.offersRespondHint : t.worker.offersNoneHint
            }
          />
          <PortalStat
            label={t.portal.netEarnings}
            value={earnings ? formatNpr(earnings.netPaisa) : "—"}
            hint={
              earnings
                ? t.worker.completedCount.replace("{count}", String(earnings.jobs))
                : t.worker.noLedgerYet
            }
          />
          <PortalStat
            label={t.portal.rating}
            value={rating}
            hint={t.worker.ratingCount.replace(
              "{count}",
              String(jobs.profile.ratingCount),
            )}
          />
        </dl>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_320px]">
          <div className="flex min-w-0 flex-col gap-8">
            {jobs.offers.length > 0 ? (
              <section className="flex flex-col gap-3">
                <AutoRefresh seconds={20} />
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 className="font-display text-title font-semibold text-ink">
                    {t.worker.offersTitle}
                  </h2>
                  <span className="mono-label text-muted">
                    {jobs.offers.length} {t.admin.reportsOpen}
                  </span>
                </div>
                <ul className="flex flex-col gap-3">
                  {jobs.offers.map((job) => (
                    <li key={job.id}>
                      <WorkerJobCard job={job} offer cityName={settings.city.name} />
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 className="font-display text-title font-semibold text-ink">
                  {t.worker.today}
                </h2>
                <span className="mono-label text-muted">
                  {jobs.today.length} {t.quotes.jobsLabel}
                </span>
              </div>
              {jobs.today.length === 0 ? (
                <EmptyState
                  title={noJobs ? t.worker.dayClear : t.worker.noJobs}
                  body={
                    noJobs
                      ? t.worker.dayClearBody
                      : t.worker.todayEmptyBody
                  }
                  action={{ href: "/worker/availability", label: t.portal.editAvailability }}
                />
              ) : (
                <ul className="flex flex-col gap-3">
                  {jobs.today.map((job) => (
                    <li key={job.id}>
                      <WorkerJobCard job={job} cityName={settings.city.name} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {!noJobs ? (
              <section className="flex flex-col gap-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 className="font-display text-title font-semibold text-ink">
                    {t.worker.upcoming}
                  </h2>
                  <span className="mono-label text-muted">
                  {t.worker.upcomingCount.replace("{count}", String(jobs.upcoming.length))}
                </span>
                </div>
                {jobs.upcoming.length === 0 ? (
                  <EmptyState
                    title={t.worker.noJobs}
                    body={t.worker.upcomingEmptyBody}
                    action={{ href: "/worker/week", label: t.worker.weekTitle }}
                  />
                ) : (
                  <ul className="flex flex-col gap-3">
                    {jobs.upcoming.map((job) => (
                      <li key={job.id}>
                        <WorkerJobCard job={job} cityName={settings.city.name} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ) : null}

            {quoteRequests.length > 0 ? (
              <section className="flex flex-col gap-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 className="font-display text-title font-semibold text-ink">
                    {t.quotes.requestsTitle}
                  </h2>
                  <span className="mono-label text-muted">
                  {quoteRequests.length} {t.admin.filterOpen.toLowerCase()}
                </span>
                </div>
                <ul className="flex flex-col gap-3">
                  {quoteRequests.map((quote) => (
                    <li key={quote.id}>
                      <Card className="flex flex-col gap-2 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="mono-label text-muted">{quote.serviceName}</p>
                            <h3 className="font-display text-heading font-semibold text-ink">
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
{t.quotes.myProposal}: {formatNpr(quote.proposal.pricePaisa)} ·{" "}
                            {quote.proposal.status === "PENDING"
                              ? t.quotes.proposalPending
                              : quote.proposal.status === "APPROVED"
                                ? t.quotes.proposalApproved
                                : quote.proposal.status === "ACCEPTED"
                                  ? t.quotes.status.ACCEPTED
                                  : quote.proposal.status === "REJECTED"
                                    ? t.worker.stateLabels.REJECTED
                                    : quote.proposal.status}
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
              noJobs ? (
                <section className="flex flex-col gap-3">
                  <h2 className="font-display text-title font-semibold text-ink">
                    {t.worker.history} ({jobs.history.length})
                  </h2>
                  <p className="text-caption text-muted">
                    {t.admin.showingLatest.replace("{count}", String(jobs.history.length))}
                  </p>
                  <ul className="flex flex-col gap-3">
                    {jobs.history.map((job) => (
                      <li key={job.id}>
                        <WorkerJobCard job={job} cityName={settings.city.name} />
                      </li>
                    ))}
                  </ul>
                </section>
              ) : (
                <details className="flex flex-col gap-3">
                  <summary className="flex min-h-11 cursor-pointer items-center font-display text-title font-semibold text-ink">
                    {t.worker.history} ({jobs.history.length})
                  </summary>
                  <ul className="mt-3 flex flex-col gap-3">
                    {jobs.history.map((job) => (
                      <li key={job.id}>
                        <WorkerJobCard job={job} cityName={settings.city.name} />
                      </li>
                    ))}
                  </ul>
                </details>
              )
            ) : null}
          </div>

          <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
            <div className="rounded-card bg-brand-900 p-5 text-white">
              <p className="mono-label text-brick-300">{t.portal.netEarnings}</p>
              <p className="mt-1 font-display text-display-xl leading-none font-semibold text-white">
                {earnings ? formatNpr(earnings.netPaisa) : "—"}
              </p>
              <p className="mt-2 text-body-sm text-white/70">
                {earnings
                  ? t.worker.commissionDueShort.replace(
                      "{amount}",
                      formatNpr(earnings.commissionDuePaisa),
                    )
                  : t.worker.startLedger}
              </p>
              <Link
                href="/worker/earnings"
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-pill bg-brick-300 px-4 text-body-sm font-semibold text-brand-900"
              >
                {t.portal.viewEarnings}
              </Link>
            </div>

            <Card className="flex flex-col gap-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-heading font-semibold text-ink">
                  {t.portal.availability}
                </h2>
                <Link
                  href="/worker/availability"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center px-1 text-caption text-brand-700 underline underline-offset-4"
                >
                  {t.admin.edit}
                </Link>
              </div>
              <p className="text-body-sm text-ink-2">{t.worker.availabilityIntro}</p>
              <Link href="/worker/week" className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4">
                {t.worker.weekTitle}
              </Link>
              <Link href="/worker/profile" className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4">
                {t.portal.viewProfile}
              </Link>
            </Card>

            <Card className="flex flex-col gap-2 p-4">
              <h2 className="font-display text-heading font-semibold text-ink">{t.portal.support}</h2>
              <Link
                href="/support"
                className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4"
              >
                {t.portal.support}
              </Link>
            </Card>
          </aside>
        </div>
      </div>
    </div>
  );
}
