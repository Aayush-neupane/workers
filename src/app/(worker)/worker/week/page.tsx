import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { getWorkerOnboarding } from "@/features/worker/onboarding";
import { listWorkerWeek } from "@/features/worker/week";
import { dict, locale } from "@/i18n/server";
import { formatSlotRange } from "@/lib/time";

export const metadata: Metadata = { title: "Week", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WorkerWeekPage() {
  const t = await dict();
  const lang = await locale();
  const actor = await getActor();
  if (!actor) redirect("/signin?next=/worker/week");

  const profile = await getWorkerOnboarding(actor.userId);
  if (!profile) {
    return (
      <div className="container-page flex max-w-[46rem] flex-col gap-5 py-10">
        <h1 className="font-display text-display-lg text-ink">{t.worker.weekTitle}</h1>
        <EmptyState title={t.worker.weekTitle} body={t.worker.notWorker} />
      </div>
    );
  }

  const days = await listWorkerWeek(actor.userId, lang);

  return (
    <div className="container-page flex max-w-[46rem] flex-col gap-5 py-10">
      <div>
        <h1 className="font-display text-display-lg text-ink">{t.worker.weekTitle}</h1>
        <p className="text-body-sm text-ink-2">{t.worker.weekIntro}</p>
      </div>

      {days.every((day) => day.jobs.length === 0) ? (
        <EmptyState title={t.worker.weekTitle} body={t.worker.weekEmpty} />
      ) : (
        <ol className="flex flex-col gap-3">
          {days.map((day) => (
            <li key={day.date}>
              <Card className="flex flex-col gap-2">
                <h2 className="font-display text-heading text-ink">
                  {day.isToday ? t.worker.today : day.weekday}
                  <span className="ml-2 font-mono text-caption font-normal text-muted">
                    {day.jobs.length}
                    <span className="sr-only"> {t.quotes.jobsLabel}</span>
                  </span>
                </h2>
                {day.jobs.length === 0 ? (
                  <p className="text-body-sm text-muted">{t.worker.weekFree}</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-line">
                    {day.jobs.map((job) => (
                      <li key={job.id}>
                        <Link
                          href="/worker/jobs"
                          className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-1 text-body-sm text-ink"
                        >
                          <span>{formatSlotRange(new Date(job.slotStart), new Date(job.slotEnd))}</span>
                          <span className="text-ink-2">
                            {job.serviceName} · {t.worker.wardShort} {job.ward}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
