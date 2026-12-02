import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AssignWorkerForm } from "@/components/admin/assign-worker-form";
import { BookingOfficeActions } from "@/components/admin/booking-office-actions";
import { StatusBadge } from "@/components/admin/status-badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  canOverrideComplete,
  getAdminBooking,
  listAssignableWorkers,
} from "@/features/admin/bookings";
import { pageActor } from "@/features/admin/guard";
import { can } from "@/features/admin/permissions";
import { canTransition } from "@/features/booking/state";
import { en } from "@/i18n/en";
import { formatNpr } from "@/lib/money";
import { formatDateTime, formatSlotRange } from "@/lib/time";

export const metadata: Metadata = { title: "Booking", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 border-b border-line py-2 last:border-b-0 sm:grid-cols-[10rem_1fr]">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className="text-body-sm text-ink">{children}</dd>
    </div>
  );
}

export default async function AdminBookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await pageActor("bookings.view");
  if (!actor) return <AdminForbidden title={en.admin.bookingsTitle} />;

  const { id } = await params;
  const booking = await getAdminBooking(id);
  if (!booking) notFound();

  const canAssign = can(actor.roles, "bookings.assign") && booking.status === "AWAITING_WORKER";
  const workers = canAssign ? await listAssignableWorkers(booking.serviceId) : [];
  const commissionPaisa = Math.round((booking.estimatePaisa * booking.commissionBps) / 10_000);
  const canCancel = can(actor.roles, "bookings.cancel") && canTransition(booking.status, "CANCELLED");
  const canOverride =
    can(actor.roles, "bookings.override") && canOverrideComplete(booking.status);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link href="/admin/bookings" className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4">
          {en.admin.detailBack}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-display-lg text-ink">{booking.bookingNo}</h1>
          <StatusBadge status={booking.status} />
        </div>
        <p className="text-body-sm text-ink-2">
          {booking.serviceName} · {formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))}
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-4">
          <Card>
            <h2 className="mb-2 font-display text-heading text-ink">{en.admin.bookingDetails}</h2>
            <dl>
              <Row label={en.admin.tableCustomer}>
                {booking.customerName || "—"}
                <span className="block text-caption text-muted">{booking.customerPhone}</span>
              </Row>
              <Row label={en.admin.detailPro}>
                {booking.worker ? (
                  <Link href={`/admin/workers/${booking.worker.id}` as never} className="underline underline-offset-4">
                    {booking.worker.name}
                  </Link>
                ) : (
                  en.admin.unassigned
                )}
              </Row>
              <Row label={en.admin.detailAddress}>
                {booking.addressText}
              </Row>
              <Row label={en.admin.detailNote}>{booking.customerNote || "—"}</Row>
              <Row label={en.admin.detailPayment}>{booking.paymentMethod}</Row>
              <Row label={en.admin.detailAmount}>{formatNpr(booking.estimatePaisa)}</Row>
              <Row label={en.admin.detailCommission}>
                {formatNpr(commissionPaisa)} ({booking.commissionBps / 100}%)
              </Row>
              <Row label={en.admin.detailCode}>
                {booking.completionCodeSet ? en.admin.codeSet : "—"}
              </Row>
              <Row label={en.admin.auditWhen}>{formatDateTime(new Date(booking.createdAt))}</Row>
            </dl>
          </Card>

          <Card className="flex flex-col gap-3">
            <h2 className="font-display text-heading text-ink">{en.admin.detailEvents}</h2>
            {booking.events.length === 0 ? (
              <p className="text-body-sm text-muted">{en.admin.eventsEmpty}</p>
            ) : (
              <ol className="flex flex-col">
                {booking.events.map((event) => (
                  <li key={event.id} className="flex gap-3 border-l border-line pb-3 pl-4 last:pb-0">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-body-sm text-ink">{en.booking.eventLabels[event.type]}</span>
                      {event.note ? <span className="text-body-sm text-ink-2">{event.note}</span> : null}
                      <span className="text-caption text-muted">
                        {formatDateTime(new Date(event.createdAt))}
                        {event.actorName ? ` · ${event.actorName}` : ""}
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="flex flex-col gap-2">
              <h2 className="font-display text-heading text-ink">{en.admin.detailOffers}</h2>
              {booking.offers.length === 0 ? (
                <p className="text-body-sm text-muted">{en.admin.offersEmpty}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-line">
                  {booking.offers.map((offer) => (
                    <li key={offer.id} className="flex flex-col gap-0.5 py-2">
                      <span className="text-body-sm text-ink">
                        {offer.workerName} · {offer.status}
                      </span>
                      <span className="text-caption text-muted">
                        {formatDateTime(new Date(offer.expiresAt))}
                        {offer.reason ? ` · ${offer.reason}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="flex flex-col gap-2">
              <h2 className="font-display text-heading text-ink">{en.admin.detailLedger}</h2>
              {booking.ledger ? (
                <div className="flex flex-col gap-1">
                  <span className="font-mono tabular text-price text-ink">
                    {formatNpr(booking.ledger.commissionPaisa)}
                  </span>
                  <span className="text-caption text-muted">
                    {booking.ledger.isSettled ? en.admin.ledgerSettled : en.admin.ledgerOpen}
                    {booking.ledger.settledAt
                      ? ` · ${formatDateTime(new Date(booking.ledger.settledAt))}`
                      : ""}
                  </span>
                </div>
              ) : (
                <p className="text-body-sm text-muted">{en.admin.ledgerEmpty}</p>
              )}
            </Card>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {canAssign ? (
            <Card className="flex flex-col gap-3">
              <h2 className="font-display text-heading text-ink">{en.admin.assign}</h2>
              <AssignWorkerForm bookingId={booking.id} workers={workers} />
            </Card>
          ) : null}

          {canCancel || canOverride ? (
            <BookingOfficeActions
              bookingId={booking.id}
              canCancel={canCancel}
              canOverride={canOverride}
            />
          ) : !canAssign ? (
            <EmptyState title={en.admin.detailActions} body={en.admin.noActions} />
          ) : null}
        </div>
      </div>
    </div>
  );
}
