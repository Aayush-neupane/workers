import type { Metadata } from "next";
import Link from "next/link";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { PortalStat } from "@/components/portal/portal-stat";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { getWorkerEarnings } from "@/features/worker/onboarding";
import { dict } from "@/i18n/server";
import { formatNpr } from "@/lib/money";

export const metadata: Metadata = { title: "Earnings", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WorkerEarningsPage() {
  const t = await dict();
  const actor = await getActor();

  if (!actor) {
    return (
      <div className="flex flex-col">
        <PortalPageHero
          eyebrow={t.portal.workerEyebrow}
          title={t.worker.earningsTitle}
          body={t.worker.earningsIntro}
        />
        <div className="container-page max-w-[42rem] py-8">
          <EmptyState
            title={t.account.signIn}
            body={t.worker.notWorker}
            action={{ href: "/signin?next=/worker/earnings", label: t.account.signIn }}
          />
        </div>
      </div>
    );
  }

  const earnings = await getWorkerEarnings(actor.userId);
  if (!earnings) {
    return (
      <div className="flex flex-col">
        <PortalPageHero
          eyebrow={t.portal.workerEyebrow}
          title={t.worker.earningsTitle}
          body={t.worker.earningsIntro}
        />
        <div className="container-page max-w-[42rem] py-8">
          <EmptyState title={t.worker.earningsTitle} body={t.worker.notWorker} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={t.portal.workerEyebrow}
        title={t.worker.earningsTitle}
        body={t.worker.earningsIntro}
        actions={
          <Link href="/worker/jobs" className={buttonClasses("secondary", "sm")}>
            {t.portal.today}
          </Link>
        }
      />

      <div className="container-page max-w-[860px] py-8">
        {earnings.jobs === 0 ? (
          <EmptyState title={t.worker.earningsTitle} body={t.worker.noEarnings} />
        ) : (
          <>
            <div className="rounded-card bg-brand-900 p-5 text-white md:p-6">
              <p className="mono-label text-brick-300">{t.portal.netEarnings}</p>
              <p className="mt-1 font-display text-display-xl leading-none font-semibold text-white">
                {formatNpr(earnings.netPaisa)}
              </p>
              <p className="mt-3 max-w-[52ch] text-body-sm text-white/70">
                {earnings.payoutDuePaisa > 0
                  ? t.worker.payoutDueNote.replace(
                      "{amount}",
                      formatNpr(earnings.payoutDuePaisa),
                    )
                  : null}
                {earnings.payoutDuePaisa > 0 && earnings.commissionDuePaisa > 0 ? " " : null}
                {earnings.commissionDuePaisa > 0
                  ? t.worker.commissionDueNote.replace(
                      "{amount}",
                      formatNpr(earnings.commissionDuePaisa),
                    )
                  : earnings.payoutDuePaisa === 0
                    ? t.worker.commissionSettledNote
                    : null}
              </p>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-3">
              <PortalStat label={t.worker.grossTotal} value={formatNpr(earnings.grossPaisa)} />
              <PortalStat label={t.worker.commissionTotal} value={formatNpr(earnings.commissionPaisa)} />
              <PortalStat label={t.worker.settled} value={formatNpr(earnings.commissionSettledPaisa)} />
              <PortalStat label={t.worker.unsettled} value={formatNpr(earnings.commissionDuePaisa)} />
              <PortalStat label={t.worker.payoutDueStat} value={formatNpr(earnings.payoutDuePaisa)} />
              <PortalStat label={t.worker.payoutPaidStat} value={formatNpr(earnings.payoutPaidPaisa)} />
              <PortalStat label={t.worker.jobsDone} value={String(earnings.jobs)} />
              <PortalStat
                label={t.worker.averagePerJob}
                hint={`(${t.worker.grossTotal})`}
                value={formatNpr(Math.round(earnings.grossPaisa / Math.max(1, earnings.jobs)))}
              />
            </dl>

            <Card className="mt-4 flex flex-col gap-1 p-4">
              <p className="mono-label text-muted">{t.worker.payoutTitle}</p>
              <p className="text-body-sm text-ink-2">
                {earnings.commissionDuePaisa > 0
                  ? `${formatNpr(earnings.commissionDuePaisa)} ${t.worker.payoutNextNote}`
                  : t.worker.payoutAllPaid}
              </p>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
