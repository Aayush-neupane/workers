import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AssignWorkerForm } from "@/components/admin/assign-worker-form";
import { BookingOfficeActions } from "@/components/admin/booking-office-actions";
import { MessageThread } from "@/components/booking/message-thread";
import { RefundPaymentForm } from "@/components/admin/refund-payment-form";
import { RescheduleDecision } from "@/components/admin/reschedule-decision";
import { StatusBadge } from "@/components/admin/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  canOverrideComplete,
  getAdminBooking,
  listAssignableWorkersFor,
} from "@/features/admin/bookings";
import { pageActor } from "@/features/admin/guard";
import { getAdminSettings } from "@/features/admin/settings";
import { can } from "@/features/admin/permissions";
import { effectiveCommissionPaisa } from "@/features/admin/settlement";
import { canTransition } from "@/features/booking/state";
import { dict } from "@/i18n/server";
import { directionsUrl } from "@/lib/maps";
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
  const t = await dict();
  const actor = await pageActor("bookings.view");
  if (!actor) return <AdminForbidden title={t.admin.bookingsTitle} />;

  const { id } = await params;
  const [booking, settings] = await Promise.all([getAdminBooking(id), getAdminSettings()]);
  if (!booking) notFound();

  const canAssign =
    can(actor.roles, "bookings.assign") &&
    (booking.status === "AWAITING_WORKER" || booking.status === "CONFIRMED");
  const reassigning = booking.status === "CONFIRMED";
  const workers = canAssign
    ? ((
        await listAssignableWorkersFor([
          {
            id: booking.id,
            serviceId: booking.serviceId,
            slotStart: new Date(booking.slotStart),
            slotEnd: new Date(booking.slotEnd),
          },
        ])
      ).get(booking.id) ?? []).filter((worker) => worker.id !== booking.worker?.id)
    : [];
  // Completed jobs bill the final amount; others show the estimate. The
  // detail fetch has finalPaisa (discountPaisa fallback is feature glue).
  const amountPaisa =
    booking.status === "COMPLETED"
      ? (booking.finalPaisa ?? booking.estimatePaisa)
      : booking.estimatePaisa;
  const derivedCommissionPaisa = Math.round((amountPaisa * booking.commissionBps) / 10_000);
  const canFinance = can(actor.roles, "finance.view");
  const canDecideReschedule = can(actor.roles, "bookings.assign");
  const canCancel = can(actor.roles, "bookings.cancel") && canTransition(booking.status, "CANCELLED");
  const canNoShow =
    can(actor.roles, "bookings.cancel") &&
    canTransition(booking.status, "NO_SHOW") &&
    booking.status !== "AWAITING_WORKER";
  const canOverride =
    can(actor.roles, "bookings.override") && canOverrideComplete(booking.status);
  const canRefund = can(actor.roles, "refunds.create");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link href="/admin/bookings" className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4">
          {t.admin.detailBack}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-display-lg text-ink">{booking.bookingNo}</h1>
          <StatusBadge status={booking.status} />
          {booking.urgency === "SAME_DAY" ? (
            <Badge tone="accent">{t.booking.urgencyBadge}</Badge>
          ) : null}
          {booking.company ? (
            <Badge tone="info">
              {booking.company.name} ·{" "}
              {booking.company.billingMode === "MONTHLY"
                ? t.booking.companyMonthly
                : t.booking.companyCash}
            </Badge>
          ) : null}
        </div>
        <p className="text-body-sm text-ink-2">
          {booking.serviceName} · {formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))}
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-4">
          <Card>
            <h2 className="mb-2 font-display text-heading text-ink">{t.admin.bookingDetails}</h2>
            <dl>
              <Row label={t.admin.tableCustomer}>
                {booking.customerName || "—"}
                <span className="block text-caption text-muted">{booking.customerPhone}</span>
              </Row>
              <Row label={t.admin.detailPro}>
                {booking.worker ? (
                  <Link
                    href={`/admin/workers/${booking.worker.id}` as never}
                    className="inline-flex min-h-11 items-center underline underline-offset-4"
                  >
                    {booking.worker.name}
                  </Link>
                ) : (
                  t.admin.unassigned
                )}
              </Row>
              {booking.requestedWorker ? (
                <Row label={t.admin.recommendedPro}>{booking.requestedWorker.name}</Row>
              ) : null}
              <Row label={t.admin.detailAddress}>
                {booking.addressText}{" "}
                <a
                  href={directionsUrl(booking.addressText, settings.city.name)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4"
                >
                  {t.booking.directions}
                </a>
              </Row>
              <Row label={t.admin.detailNote}>{booking.customerNote || "—"}</Row>
              <Row label={t.admin.detailPayment}>
                {booking.paymentMethod === "CASH"
                  ? t.booking.paymentCash
                  : `${
                      booking.paymentMethod === "ESEWA"
                        ? t.booking.paymentEsewa
                        : booking.paymentMethod === "KHALTI"
                          ? t.booking.paymentKhalti
                          : booking.paymentMethod
                    } · ${
                      t.booking.paymentStatusLabels[
                        booking.paymentStatus as keyof typeof t.booking.paymentStatusLabels
                      ] ?? booking.paymentStatus
                    }`}
              </Row>
              <Row label={t.admin.detailAmount}>{formatNpr(amountPaisa)}</Row>
              {booking.parts.length > 0 ? (
                <Row label={t.booking.partsTitle}>
                  <span className="flex flex-col gap-1">
                    {booking.parts.map((part) => (
                      <span key={part.id}>
                        {part.name} · {formatNpr(part.amountPaisa)} ·{" "}
                        {part.status === "APPROVED"
                          ? t.booking.partStatusApproved
                          : part.status === "DECLINED"
                            ? t.booking.partStatusDeclined
                            : t.booking.partStatusRequested}
                      </span>
                    ))}
                  </span>
                </Row>
              ) : null}
              <Row label={t.admin.detailCommission}>
                {booking.ledger
                  ? `${formatNpr(booking.ledger.commissionPaisa)} (${booking.commissionBps / 100}%)`
                  : `${formatNpr(derivedCommissionPaisa)} (${booking.commissionBps / 100}%) · ${t.admin.commissionEstimate}`}
              </Row>
              <Row label={t.admin.detailCode}>
                {booking.completionCodeSet ? t.admin.codeSet : "—"}
              </Row>
              <Row label={t.admin.auditWhen}>{formatDateTime(new Date(booking.createdAt))}</Row>
            </dl>
          </Card>

          <Card className="flex flex-col gap-3">
            <h2 className="font-display text-heading text-ink">{t.admin.detailEvents}</h2>
            {booking.events.length === 0 ? (
              <p className="text-body-sm text-muted">{t.admin.eventsEmpty}</p>
            ) : (
              <ol className="flex flex-col">
                {booking.events.map((event) => (
                  <li key={event.id} className="flex gap-3 border-l border-line pb-3 pl-4 last:pb-0">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-body-sm text-ink">{t.booking.eventLabels[event.type] ?? event.type}</span>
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

          <Card className="flex flex-col gap-3">
            <h2 className="font-display text-heading text-ink">{t.booking.messagesTitle}</h2>
            <MessageThread
              bookingId={booking.id}
              summary={{
                title: t.booking.chatAmount,
                lines: [
                  `${formatNpr(amountPaisa)} · ${booking.paymentMethod} · ${booking.paymentStatus.toLowerCase()}`,
                ],
                href: { path: `/admin/bookings/${booking.id}`, label: booking.bookingNo },
              }}
            />
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="flex flex-col gap-2">
              <h2 className="font-display text-heading text-ink">{t.admin.detailOffers}</h2>
              {booking.offers.length === 0 ? (
                <p className="text-body-sm text-muted">{t.admin.offersEmpty}</p>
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
              <h2 className="font-display text-heading text-ink">{t.admin.detailLedger}</h2>
              {booking.ledger ? (
                <div className="flex flex-col gap-1">
                  <span className="font-mono tabular text-price text-ink">
                    {formatNpr(
                      effectiveCommissionPaisa(
                        booking.ledger.commissionPaisa,
                        booking.ledger.adjustmentPaisa,
                      ),
                    )}
                  </span>
                  {booking.ledger.adjustmentPaisa < 0 ? (
                    <span className="text-caption text-muted">
                      {t.admin.paymentRefunded} {formatNpr(-booking.ledger.adjustmentPaisa)} ·{" "}
                      {formatNpr(booking.ledger.commissionPaisa)}
                    </span>
                  ) : booking.ledger.adjustmentPaisa > 0 ? (
                    <span className="text-caption text-muted">
                      {t.admin.adjustmentTitle} +{formatNpr(booking.ledger.adjustmentPaisa)} ·{" "}
                      {formatNpr(booking.ledger.commissionPaisa)}
                    </span>
                  ) : null}
                  <span className="text-caption text-muted">
                    {booking.ledger.isSettled ? t.admin.ledgerSettled : t.admin.ledgerOpen}
                    {booking.ledger.settledAt
                      ? ` · ${formatDateTime(new Date(booking.ledger.settledAt))}`
                      : ""}
                  </span>
                </div>
              ) : (
                <p className="text-body-sm text-muted">{t.admin.ledgerEmpty}</p>
              )}
            </Card>
          </div>

          <Card className="flex flex-col gap-3">
            <h2 className="font-display text-heading text-ink">{t.admin.paymentsTitle}</h2>
            {booking.payments.length === 0 ? (
              <p className="text-body-sm text-muted">{t.admin.paymentsEmpty}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {booking.payments.map((payment) => {
                  const remaining = payment.amountPaisa - payment.refundedPaisa;
                  const refundable =
                    canRefund &&
                    payment.method !== "CASH" &&
                    ["PAID", "PARTIALLY_REFUNDED"].includes(payment.status) &&
                    remaining > 0;
                  return (
                    <li key={payment.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-body-sm font-medium text-ink">
                            {payment.method} · {formatNpr(payment.amountPaisa)}
                          </span>
                          {canFinance ? (
                            <span className="font-mono text-caption text-muted">{payment.providerRef}</span>
                          ) : null}
                        </div>
                        <Badge
                          tone={
                            ["PAID"].includes(payment.status)
                              ? "success"
                              : ["REFUNDED", "PARTIALLY_REFUNDED"].includes(payment.status)
                                ? "neutral"
                                : "accent"
                          }
                        >
                          {t.booking.paymentStatusLabels[
                            payment.status as keyof typeof t.booking.paymentStatusLabels
                          ] ?? payment.status}
                        </Badge>
                      </div>
                      {payment.refunds.length > 0 ? (
                        <ul className="flex flex-col gap-1">
                          {payment.refunds.map((refund) => (
                            <li key={refund.id} className="text-caption text-muted">
                              {t.admin.paymentRefunded} {formatNpr(refund.amountPaisa)} · {refund.reason}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {refundable ? (
                        <RefundPaymentForm paymentId={payment.id} remainingPaisa={remaining} />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          {booking.reschedule ? (
            <Card className="flex flex-col gap-2 border-brick-300 bg-brick-100">
              <h2 className="font-display text-heading text-ink">{t.admin.rescheduleTitle}</h2>
              <p className="text-body-sm text-ink-2">
                {booking.reschedule.requestedByName} ·{" "}
                {formatSlotRange(
                  new Date(booking.reschedule.slotStart),
                  new Date(booking.reschedule.slotEnd),
                )}
              </p>
              <p className="text-body-sm text-ink-2">{booking.reschedule.reason}</p>
              {canDecideReschedule ? (
                <RescheduleDecision bookingId={booking.id} requestId={booking.reschedule.id} />
              ) : null}
            </Card>
          ) : null}

          {canAssign ? (
            <Card className="flex flex-col gap-3">
              <h2 className="font-display text-heading text-ink">
                {reassigning ? t.admin.reassignTitle : t.admin.assign}
              </h2>
              {reassigning ? (
                <>
                  <p className="text-body-sm text-ink-2">{t.admin.reassignIntro}</p>
                  {booking.worker ? (
                    <p className="text-caption text-muted">
                      {t.admin.currentPro}: {booking.worker.name}
                    </p>
                  ) : null}
                </>
              ) : null}
              <AssignWorkerForm
                bookingId={booking.id}
                workers={workers}
                mode={reassigning ? "reassign" : "assign"}
                recommendedId={booking.requestedWorker?.id ?? null}
              />
            </Card>
          ) : null}

          {canCancel || canOverride || canNoShow ? (
            <BookingOfficeActions
              bookingId={booking.id}
              canCancel={canCancel}
              canOverride={canOverride}
              canNoShow={canNoShow}
            />
          ) : !canAssign ? (
            <EmptyState title={t.admin.detailActions} body={t.admin.noActions} />
          ) : null}
        </div>
      </div>
    </div>
  );
}
