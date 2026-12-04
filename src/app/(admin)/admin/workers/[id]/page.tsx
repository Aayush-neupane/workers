import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { StatusBadge } from "@/components/admin/status-badge";
import { VerificationCard } from "@/components/admin/verification-card";
import { WorkerSuspensionActions } from "@/components/admin/worker-suspension-actions";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { pageActor } from "@/features/admin/guard";
import { can } from "@/features/admin/permissions";
import { getAdminWorker } from "@/features/admin/workers";
import { dict } from "@/i18n/server";
import { formatNpr } from "@/lib/money";
import { formatDateTime, formatSlotRange } from "@/lib/time";

export const metadata: Metadata = { title: "Pro", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const PAYOUT_LABELS: Record<string, string> = {
  ESEWA: "eSewa",
  KHALTI: "Khalti",
  BANK: "Bank transfer",
};

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function stateLabel(state: string): string {
  const text = state.replaceAll("_", " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function minutesLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const clock = `${String(hours).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
  return clock;
}

export default async function AdminWorkerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const t = await dict();
  const actor = await pageActor("workers.view");
  if (!actor) return <AdminForbidden title={t.admin.workersTitle} />;

  const { id } = await params;
  const worker = await getAdminWorker(id);
  if (!worker) notFound();

  const suspended = worker.state === "SUSPENDED";
  const canReview = can(actor.roles, "workers.verify") && ["UNDER_REVIEW", "REJECTED"].includes(worker.state);
  const canSuspend = can(actor.roles, "workers.suspend") && (worker.state === "VERIFIED" || suspended);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link href="/admin/workers" className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4">
          {t.admin.workerBack}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-display-lg text-ink">{worker.name}</h1>
          <Badge tone={worker.state === "VERIFIED" ? "success" : suspended ? "accent" : "neutral"}>
            {stateLabel(worker.state)}
          </Badge>
        </div>
        <p className="text-body-sm text-ink-2">
          {worker.phone} · {worker.services.join(", ") || "—"}
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-4">
          <Card>
            <h2 className="mb-2 font-display text-heading text-ink">{t.admin.workerDetails}</h2>
            <dl>
              <div className="grid gap-1 border-b border-line py-2 sm:grid-cols-[10rem_1fr]">
                <dt className="text-caption text-muted">{t.admin.workerPayout}</dt>
                <dd className="text-body-sm text-ink">
                  {worker.payoutMethod ? (PAYOUT_LABELS[worker.payoutMethod] ?? worker.payoutMethod) : "—"}
                  {worker.payoutAccountNoMasked ? ` · ${worker.payoutAccountNoMasked}` : ""}
                </dd>
              </div>
              <div className="grid gap-1 border-b border-line py-2 sm:grid-cols-[10rem_1fr]">
                <dt className="text-caption text-muted">{t.admin.workerSubmitted}</dt>
                <dd className="text-body-sm text-ink">
                  {worker.submittedAt ? formatDateTime(new Date(worker.submittedAt)) : "—"}
                </dd>
              </div>
              <div className="grid gap-1 border-b border-line py-2 sm:grid-cols-[10rem_1fr]">
                <dt className="text-caption text-muted">{t.admin.workerVerified}</dt>
                <dd className="text-body-sm text-ink">
                  {worker.verifiedAt ? formatDateTime(new Date(worker.verifiedAt)) : "—"}
                </dd>
              </div>
              <div className="grid gap-1 border-b border-line py-2 sm:grid-cols-[10rem_1fr]">
                <dt className="text-caption text-muted">{t.admin.workerReviewNote}</dt>
                <dd className="text-body-sm text-ink">{worker.reviewNote ?? "—"}</dd>
              </div>
              <div className="grid gap-1 py-2 sm:grid-cols-[10rem_1fr]">
                <dt className="text-caption text-muted">{t.admin.workerCommissionDue}</dt>
                <dd className="font-mono tabular text-price text-ink">{formatNpr(worker.openCommissionPaisa)}</dd>
              </div>
            </dl>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="flex flex-col gap-2">
              <h2 className="font-display text-heading text-ink">{t.admin.workerAvailability}</h2>
              {worker.availability.length === 0 ? (
                <p className="text-body-sm text-muted">—</p>
              ) : (
                <ul className="flex flex-col gap-1 text-body-sm text-ink-2">
                  {worker.availability.map((row) => (
                    <li key={row.weekday}>
                      {DAYS[row.weekday]}: {minutesLabel(row.startMinute)}–{minutesLabel(row.endMinute)}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="flex flex-col gap-2">
              <h2 className="font-display text-heading text-ink">{t.admin.workerDocuments}</h2>
              {worker.documents.length === 0 ? (
                <p className="text-body-sm text-muted">{t.worker.noDocuments}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {worker.documents.map((document) => (
                    <li key={document.id}>
                      {document.url ? (
                        <a
                          href={document.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex min-h-11 items-center text-body-sm text-ink underline underline-offset-4"
                        >
                          {stateLabel(document.kind)}
                        </a>
                      ) : (
                        <span className="text-body-sm text-muted">{stateLabel(document.kind)}</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card className="flex flex-col gap-2">
            <h2 className="font-display text-heading text-ink">{t.admin.workerRecent}</h2>
            {worker.recentBookings.length === 0 ? (
              <p className="text-body-sm text-muted">{t.admin.workerNoRecent}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {worker.recentBookings.map((booking) => (
                  <li key={booking.id}>
                    <Link
                      href={`/admin/bookings/${booking.id}` as never}
                      className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <span className="flex flex-col gap-0.5">
                        <span className="mono-label">{booking.bookingNo}</span>
                        <span className="text-caption text-muted">
                          {formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))}
                        </span>
                      </span>
                      <StatusBadge status={booking.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          {canReview ? (
            <VerificationCard
              worker={{
                ...worker,
                workerId: worker.workerId,
                phone: worker.phone,
                name: worker.name,
                services: worker.services,
              }}
            />
          ) : null}
          {canSuspend ? <WorkerSuspensionActions workerId={worker.workerId} suspended={suspended} /> : null}
        </div>
      </div>
    </div>
  );
}
