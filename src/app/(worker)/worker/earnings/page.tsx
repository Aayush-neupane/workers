import type { Metadata } from "next";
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
      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{en.worker.earningsTitle}</h1>
        <EmptyState
          title={en.account.signIn}
          body={en.worker.notWorker}
          action={{ href: "/signin?next=/worker/earnings", label: en.account.signIn }}
        />
      </div>
    );
  }

  const earnings = await getWorkerEarnings(actor.userId);
  if (!earnings) {
    return (
      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{en.worker.earningsTitle}</h1>
        <EmptyState title={en.worker.earningsTitle} body={en.worker.notWorker} />
      </div>
    );
  }

  const stats = [
    { label: en.worker.grossTotal, value: formatNpr(earnings.grossPaisa) },
    { label: en.worker.commissionTotal, value: formatNpr(earnings.commissionPaisa) },
    { label: en.worker.netTotal, value: formatNpr(earnings.netPaisa) },
    { label: en.worker.unsettled, value: formatNpr(earnings.commissionDuePaisa) },
    { label: en.worker.settled, value: formatNpr(earnings.commissionSettledPaisa) },
    { label: en.worker.jobsDone, value: String(earnings.jobs) },
  ];

  return (
    <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-display-lg text-ink">{en.worker.earningsTitle}</h1>
        <p className="text-body-sm text-ink-2">{en.worker.earningsIntro}</p>
      </div>

      {earnings.jobs === 0 ? (
        <EmptyState title={en.worker.earningsTitle} body={en.worker.noEarnings} />
      ) : (
        <dl className="grid grid-cols-2 gap-3">
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-col gap-1 rounded-card border border-line bg-surface p-3">
              <dt className="text-caption text-muted">{stat.label}</dt>
              <dd className="font-mono tabular text-price text-ink">{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <Card className="flex flex-col gap-1">
        <p className="text-caption text-muted">{en.worker.payoutTitle}</p>
        <p className="text-body-sm text-ink-2">
          {earnings.commissionDuePaisa > 0
            ? `${formatNpr(earnings.commissionDuePaisa)} ${en.worker.payoutNextNote}`
            : en.worker.payoutAllPaid}
        </p>
      </Card>
    </div>
  );
}
