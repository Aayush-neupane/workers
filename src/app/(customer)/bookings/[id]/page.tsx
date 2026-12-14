import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PushOptIn } from "@/components/app/push-opt-in";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { CancelBooking } from "@/components/booking/cancel-booking";
import { ReportProblem } from "@/components/booking/report-problem";
import { PartsList } from "@/components/booking/parts-list";
import { FavoriteButton } from "@/components/favorites/favorite-button";
import { LiveStatus } from "@/components/booking/live-status";
import { MessageThread } from "@/components/booking/message-thread";
import { RepeatBookingButton } from "@/components/booking/repeat-booking-button";
import { PayOnline } from "@/components/booking/pay-online";
import { RevealCompletionCode } from "@/components/booking/reveal-completion-code";
import { ReviewForm } from "@/components/booking/review-form";
import { ReviewPhotoUpload } from "@/components/booking/review-photo-upload";
import { RescheduleForm } from "@/components/booking/reschedule-form";
import { getActor } from "@/features/auth/session";
import { getAdminSettings } from "@/features/admin/settings";
import { getBookingForViewer } from "@/features/booking/booking";
import { isFavorite } from "@/features/favorites/favorites";
import { STATUS_LABEL_KEYS } from "@/features/booking/state";
import { dict } from "@/i18n/server";
import { getEnv } from "@/lib/env";
import { formatNpr } from "@/lib/money";
import { formatDateTime, formatSlotRange } from "@/lib/time";

export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

export const metadata: Metadata = { title: "Booking", robots: { index: false, follow: false } };

const TONE: Record<string, "neutral" | "accent" | "success" | "info"> = {
  COMPLETED: "success",
  CANCELLED: "neutral",
  EXPIRED: "neutral",
  CONFIRMED: "accent",
  EN_ROUTE: "accent",
  AWAITING_CONFIRMATION: "accent",
};

export default async function TrackBookingPage({ params }: { params: Params }) {
  const t = await dict();
  const { id } = await params;
  const actor = await getActor();
  if (!actor) notFound();

  const found = await getBookingForViewer({ bookingId: id, userId: actor.userId, roles: actor.roles });
  if (!found) notFound();

  const { booking, role } = found;
  const favorite =
    role === "customer" && booking.worker
      ? await isFavorite(actor.userId, booking.worker.id)
      : false;
  const statusLabel =
    t.booking.status[STATUS_LABEL_KEYS[booking.status] as keyof typeof t.booking.status];
  const settings = await getAdminSettings();
  const env = getEnv();
  const paymentStatusLabel =
    t.booking.paymentStatusLabels[
      booking.paymentStatus as keyof typeof t.booking.paymentStatusLabels
    ] ?? booking.paymentStatus;
  const canPayOnline =
    role === "customer" &&
    settings.featureFlags.online_payments &&
    env.PAYMENT_DRIVER !== "disabled" &&
    booking.paymentMethod !== "CASH" &&
    ["UNPAID", "FAILED"].includes(booking.paymentStatus) &&
    !["COMPLETED", "CANCELLED", "EXPIRED", "NO_SHOW"].includes(booking.status);
  const pushKey = settings.featureFlags.push ? env.VAPID_PUBLIC_KEY : undefined;
  const paymentMethodLabel =
    booking.paymentMethod === "ESEWA"
      ? t.booking.paymentEsewa
      : booking.paymentMethod === "KHALTI"
        ? t.booking.paymentKhalti
        : t.booking.paymentCash;

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={t.booking.liveJob}
        title={booking.service.name}
        body={`${booking.bookingNo} · ${formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))}`}
        meta={
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone={TONE[booking.status] ?? "info"}>{statusLabel}</Badge>
            <span className="text-body-sm text-ink-2">{booking.addressText}</span>
          </div>
        }
        actions={
          <Link href="/bookings" className={buttonClasses("secondary", "sm")}>
            {t.bookings.heading}
          </Link>
        }
      />

      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <LiveStatus bookingId={booking.id} status={booking.status} />

      {booking.status === "AWAITING_WORKER" ? (
        <Card className="flex flex-col gap-1">
          <h2 className="font-display text-heading text-ink">{statusLabel}</h2>
          <p className="text-body-sm text-ink-2">{t.booking.findingPro}</p>
          {booking.events.some((event) => event.type === "ESCALATED") ? (
            <p className="text-body-sm text-ink-2">{t.booking.escalatedNote}</p>
          ) : null}
        </Card>
      ) : null}

      {booking.status === "AWAITING_CONFIRMATION" ? (
        <Card className="flex flex-col gap-2 border-brick-300 bg-brick-100">
          <h2 className="font-display text-heading text-ink">{t.booking.codeWaitingTitle}</h2>
          <p className="text-body-sm text-ink-2">{t.booking.codeWaitingBody}</p>
          {booking.canRevealCode ? (
            <RevealCompletionCode bookingId={booking.id} />
          ) : (
            <p className="text-body-sm text-ink-2">{t.booking.codeAlreadyShown}</p>
          )}
        </Card>
      ) : null}

      {role === "customer" && booking.reschedule ? (
        <Card className="flex flex-col gap-1 border-brick-300 bg-brick-100">
          <h2 className="font-display text-heading text-ink">{t.booking.rescheduleTitle}</h2>
          <p className="text-body-sm text-ink-2">
            {booking.reschedule.requestedByUserId === actor.userId
              ? t.booking.reschedulePending.replace(
                  "{when}",
                  formatSlotRange(
                    new Date(booking.reschedule.slotStart),
                    new Date(booking.reschedule.slotEnd),
                  ),
                )
              : t.booking.rescheduleRequestedByPro.replace(
                  "{when}",
                  formatSlotRange(
                    new Date(booking.reschedule.slotStart),
                    new Date(booking.reschedule.slotEnd),
                  ),
                )}
          </p>
        </Card>
      ) : role === "customer" && booking.canReschedule ? (
        <Card className="flex flex-col gap-3">
          <h2 className="font-display text-heading text-ink">{t.booking.rescheduleTitle}</h2>
          <RescheduleForm bookingId={booking.id} serviceSlug={booking.service.slug} />
        </Card>
      ) : null}

      {booking.worker ? (
        <Card className="flex flex-col gap-1">
          <p className="mono-label">{t.booking.workerTitle}</p>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-heading text-ink">{booking.worker.name}</h2>
            {booking.worker.ratingCount > 0 ? (
              <span role="img" aria-label={`${booking.worker.ratingAvg?.toFixed(1)} / 5`} className="text-body-sm text-ink-2">
                ★ {booking.worker.ratingAvg?.toFixed(1)} ({booking.worker.ratingCount})
              </span>
            ) : null}
          </div>
          <p className="text-body-sm text-ink-2">
            {booking.worker.completedJobs === 1
              ? t.booking.workerJobOne
              : booking.worker.completedJobs > 1
                ? t.booking.workerJobs.replace("{count}", String(booking.worker.completedJobs))
                : t.home.trust[1]}
          </p>
          {role === "customer" ? (
            <div className="pt-1">
              <FavoriteButton workerId={booking.worker.id} initialSaved={favorite} />
            </div>
          ) : null}
        </Card>
      ) : null}

      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-heading text-ink">{t.booking.stepSchedule}</h2>
        <dl className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-4">
            <dt className="text-body-sm text-ink-2">{t.booking.slotLabelFull}</dt>
            <dd className="text-right text-body-sm font-medium text-ink">
              {formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4">
            <dt className="text-body-sm text-ink-2">{t.booking.addressTitle}</dt>
            <dd className="max-w-[65%] text-right text-body-sm font-medium text-ink">
              {booking.addressText}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4">
            <dt className="text-body-sm text-ink-2">{t.booking.paymentLabel}</dt>
            <dd className="text-right text-body-sm font-medium text-ink">
              {booking.company?.billingMode === "MONTHLY"
                ? t.booking.companyMonthly
                : booking.paymentMethod === "CASH"
                  ? t.booking.paymentCash
                  : `${paymentMethodLabel} · ${paymentStatusLabel}`}
            </dd>
          </div>
          {booking.paymentMethod !== "CASH" ? (
            <div className="flex items-start justify-between gap-4">
              <dt className="text-body-sm text-ink-2">{t.booking.paymentStatus}</dt>
              <dd className="text-right text-body-sm font-medium text-ink">{paymentStatusLabel}</dd>
            </div>
          ) : null}
          {booking.company ? (
            <div className="flex items-start justify-between gap-4">
              <dt className="text-body-sm text-ink-2">{t.booking.companyRow}</dt>
              <dd className="max-w-[60%] text-right text-body-sm font-medium text-ink">
                {booking.company.name}
                <span className="block text-caption text-muted">
                  {booking.company.billingMode === "MONTHLY"
                    ? t.booking.companyMonthly
                    : t.booking.companyCash}
                </span>
              </dd>
            </div>
          ) : null}
          {booking.surchargePaisa > 0 ? (
            <div className="flex items-start justify-between gap-4">
              <dt className="text-body-sm text-ink-2">{t.booking.urgencySurcharge}</dt>
              <dd className="text-right text-body-sm font-medium text-ink">
                +{formatNpr(booking.surchargePaisa)}
              </dd>
            </div>
          ) : null}
          {booking.discountPaisa > 0 ? (
            <div className="flex items-start justify-between gap-4">
              <dt className="text-body-sm text-ink-2">{t.booking.rewardsDiscount}</dt>
              <dd className="text-right text-body-sm font-medium text-success">
                −{formatNpr(booking.discountPaisa)}
              </dd>
            </div>
          ) : null}
          <div className="flex items-start justify-between gap-4 border-t border-line pt-2">
            <dt className="text-body font-medium text-ink">{t.booking.totalLabel}</dt>
            <dd className="font-mono tabular text-price text-ink">
              {formatNpr(Math.max(0, booking.estimatePaisa - booking.discountPaisa))}
            </dd>
          </div>
        </dl>
        <PartsList
          bookingId={booking.id}
          parts={booking.parts}
          canDecide={role === "customer" && !["COMPLETED", "CANCELLED", "EXPIRED", "NO_SHOW", "DISPUTED"].includes(booking.status)}
        />
        {booking.customerNote ? (
          <p className="rounded-control bg-surface-2 p-3 text-body-sm text-ink-2">{booking.customerNote}</p>
        ) : null}
      </Card>

      {role === "customer" && !booking.seriesId &&
      ["AWAITING_WORKER", "CONFIRMED", "EN_ROUTE", "IN_PROGRESS", "AWAITING_CONFIRMATION"].includes(
        booking.status,
      ) ? (
        <Card className="flex flex-col gap-2">
          <h2 className="font-display text-heading text-ink">{t.booking.repeatTitle}</h2>
          <RepeatBookingButton bookingId={booking.id} />
        </Card>
      ) : null}
      {role === "customer" && booking.seriesId ? (
        <Card className="flex flex-col gap-1">
          <h2 className="font-display text-heading text-ink">{t.booking.repeatTitle}</h2>
          <p className="text-body-sm text-ink-2">{t.booking.repeatActive}</p>
        </Card>
      ) : null}

      {booking.worker &&
      ["CONFIRMED", "EN_ROUTE", "IN_PROGRESS", "AWAITING_CONFIRMATION", "DISPUTED"].includes(
        booking.status,
      ) ? (
        <Card className="flex flex-col gap-3">
          <h2 className="font-display text-heading text-ink">{t.booking.messagesTitle}</h2>
          <MessageThread
            bookingId={booking.id}
            summary={{
              title: t.booking.chatAmount,
              lines: [
                `${formatNpr(Math.max(0, booking.estimatePaisa - booking.discountPaisa))} · ${
                  booking.paymentMethod === "CASH" ? t.booking.chatCash : paymentMethodLabel
                }`,
              ],
              href: { path: `/bookings/${booking.id}`, label: t.booking.chatReceipt },
            }}
          />
        </Card>
      ) : null}

      {canPayOnline ? (
        <Card className="flex flex-col gap-2">
          <h2 className="font-display text-heading text-ink">{t.booking.payOnlineTitle}</h2>
          <PayOnline
            bookingId={booking.id}
            amountPaisa={Math.max(0, booking.estimatePaisa - booking.discountPaisa)}
          />
        </Card>
      ) : null}

      {pushKey && role === "customer" ? (
        <Card className="flex flex-col gap-2">
          <h2 className="font-display text-heading text-ink">{t.alerts.pushTitle}</h2>
          <PushOptIn publicKey={pushKey} />
        </Card>
      ) : null}

      {role === "customer" && booking.review ? (
        <Card className="flex flex-col gap-2">
          <h2 className="font-display text-heading text-ink">{t.booking.reviewYour}</h2>
          {booking.review.status === "APPROVED" ? (
            <p role="img" className="text-title text-gold" aria-label={`${booking.review.rating} / 5`}>
              {"★".repeat(booking.review.rating)}
              <span className="text-line">{"★".repeat(5 - booking.review.rating)}</span>
            </p>
          ) : null}
          {booking.review.status === "APPROVED" && booking.review.text ? (
            <p className="text-body-sm text-ink-2">{booking.review.text}</p>
          ) : booking.review.status === "PENDING" ? (
            <p className="text-body-sm text-ink-2">{t.booking.reviewPending}</p>
          ) : (
            <p className="text-body-sm text-ink-2">{t.booking.reviewRejected}</p>
          )}
          {booking.review.status !== "REJECTED" ? (
            <ReviewPhotoUpload
              reviewId={booking.review.id}
              existing={booking.review.photos}
              canAdd={booking.review.canAddPhoto}
            />
          ) : null}
        </Card>
      ) : role === "customer" && booking.canReview ? (
        <Card className="flex flex-col gap-2">
          <h2 className="font-display text-heading text-ink">{t.booking.reviewCardTitle}</h2>
          <ReviewForm bookingId={booking.id} />
        </Card>
      ) : null}

      {booking.photos.length > 0 ? (
        <Card className="flex flex-col gap-3">
          <h2 className="font-display text-heading text-ink">{t.booking.photosTitle}</h2>
          <div className="grid grid-cols-2 gap-3">
            {booking.photos.map((photo) => (
              <figure key={photo.id} className="flex flex-col gap-1">
                <div className="relative aspect-[4/3] overflow-hidden rounded-card border border-line bg-surface-2">
                  <Image
                    src={photo.url}
                    alt={photo.kind === "BEFORE" ? t.booking.photosBefore : t.booking.photosAfter}
                    fill
                    sizes="(max-width: 640px) 45vw, 20rem"
                    className="object-cover"
                    unoptimized
                  />
                </div>
                <figcaption className="text-caption text-muted">
                  {photo.kind === "BEFORE" ? t.booking.photosBefore : t.booking.photosAfter}
                </figcaption>
              </figure>
            ))}
          </div>
        </Card>
      ) : null}

      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-heading text-ink">{t.booking.timelineTitle}</h2>
        <ol className="flex flex-col gap-3">
          {booking.events.map((event, index) => (
            <li key={`${event.type}-${index}`} className="flex gap-3">
              <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-brick-500" />
              <div className="flex flex-col">
                <span className="text-body-sm font-medium text-ink">
                  {t.booking.eventLabels[event.type]}
                </span>
                <span className="text-caption text-muted">{formatDateTime(new Date(event.createdAt))}</span>
                {role === "admin" && event.note ? <span className="text-caption text-ink-2">{event.note}</span> : null}
              </div>
            </li>
          ))}
        </ol>
      </Card>

      {role === "customer" && booking.status === "DISPUTED" ? (
        <Card className="flex flex-col gap-2 border-brick-300 bg-brick-100">
          <h2 className="font-display text-heading text-ink">{t.booking.reportTitle}</h2>
          <p className="text-body-sm text-ink-2">{t.booking.reportBody}</p>
          <Link href="/support" className={buttonClasses("secondary", "sm")}>
            {t.booking.reportSupportCta}
          </Link>
        </Card>
      ) : null}

      {role === "customer" && booking.canCancel ? <CancelBooking bookingId={booking.id} /> : null}
      {role === "customer" && booking.status === "COMPLETED" ? (
        <div className="flex flex-wrap items-center gap-3">
          {booking.worker ? (
            <Link
              href={`/book/${booking.service.slug}?pro=${booking.worker.id}`}
              className={buttonClasses("primary", "sm")}
            >
              {t.booking.bookProAgain.replace("{name}", booking.worker.name)}
            </Link>
          ) : null}
          <ReportProblem bookingId={booking.id} />
        </div>
      ) : null}

        <p className="text-caption text-muted">{t.booking.supportNote}</p>
      </div>
    </div>
  );
}
