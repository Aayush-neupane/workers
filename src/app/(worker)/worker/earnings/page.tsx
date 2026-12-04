import type { Metadata } from "next";
import Link from "next/link";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { PortalStat } from "@/components/portal/portal-stat";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { getWorkerEarnings } from "@/features/worker/onboarding";
import { en } from "@/i18n/en";
import { formatNpr } from "@/lib/money";

export const metadata: Metadata = { title: "Earnings", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WorkerEarningsPage() {
  const actor = await getActor();

  if (!actor) {
    return (
      <div className="flex flex-col">
        <PortalPageHero
          eyebrow={en.portal.workerEyebrow}
          title={en.worker.earningsTitle}
          body={en.worker.earningsIntro}
        />
        <div className="container-page max-w-[42rem] py-8">
          <EmptyState
            title={en.account.signIn}
            body={en.worker.notWorker}
            action={{ href: "/signin?next=/worker/earnings", label: en.account.signIn }}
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
          eyebrow={en.portal.workerEyebrow}
          title={en.worker.earningsTitle}
          body={en.worker.earningsIntro}
        />
        <div className="container-page max-w-[42rem] py-8">
          <EmptyState title={en.worker.earningsTitle} body={en.worker.notWorker} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={en.portal.workerEyebrow}
        title={en.worker.earningsTitle}
        body={en.worker.earningsIntro}
        actions={
          <Link href="/worker/jobs" className={buttonClasses("secondary", "sm")}>
            {en.portal.today}
          </Link>
        }
      />

      <div className="container-page max-w-[860px] py-8">
        {earnings.jobs === 0 ? (
          <EmptyState title={en.worker.earningsTitle} body={en.worker.noEarnings} />
        ) : (
          <>
            <div className="rounded-card bg-brand-900 p-5 text-white md:p-6">
              <p className="mono-label text-brick-300">{en.portal.netEarnings}</p>
              <p className="mt-1 font-display text-[44px] leading-none font-semibold text-white md:text-[52px]">
                {formatNpr(earnings.netPaisa)}
              </p>
              <p className="mt-3 max-w-[52ch] text-body-sm text-white/70">
                {earnings.commissionDuePaisa > 0
                  ? `${formatNpr(earnings.commissionDuePaisa)} commission is still due to the office.`
                  : "Commission is fully settled."}
              </p>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
              <PortalStat label={en.worker.grossTotal} value={formatNpr(earnings.grossPaisa)} />
              <PortalStat label={en.worker.commissionTotal} value={formatNpr(earnings.commissionPaisa)} />
              <PortalStat label={en.worker.settled} value={formatNpr(earnings.commissionSettledPaisa)} />
              <PortalStat label={en.worker.unsettled} value={formatNpr(earnings.commissionDuePaisa)} />
              <PortalStat label={en.worker.jobsDone} value={String(earnings.jobs)} />
              <PortalStat label="Average per job" value={formatNpr(Math.round(earnings.grossPaisa / Math.max(1, earnings.jobs)))} />
            </dl>

            <Card className="mt-4 flex flex-col gap-1 p-4">
              <p className="mono-label text-muted">{en.worker.payoutTitle}</p>
              <p className="text-body-sm text-ink-2">
                {earnings.commissionDuePaisa > 0
                  ? `${formatNpr(earnings.commissionDuePaisa)} ${en.worker.payoutNextNote}`
                  : en.worker.payoutAllPaid}
              </p>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
