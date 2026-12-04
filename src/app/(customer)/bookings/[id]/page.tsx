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
import { FavoriteButton } from "@/components/favorites/favorite-button";
import { LiveStatus } from "@/components/booking/live-status";
import { PayOnline } from "@/components/booking/pay-online";
import { ReviewForm } from "@/components/booking/review-form";
import { RescheduleForm } from "@/components/booking/reschedule-form";
import { getActor } from "@/features/auth/session";
import { getAdminSettings } from "@/features/admin/settings";
import { getBookingForViewer } from "@/features/booking/booking";
import { isFavorite } from "@/features/favorites/favorites";
import { STATUS_LABEL_KEYS } from "@/features/booking/state";
import { en } from "@/i18n/en";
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
    en.booking.status[STATUS_LABEL_KEYS[booking.status] as keyof typeof en.booking.status];
  const settings = await getAdminSettings();
  const env = getEnv();
  const paymentStatusLabel =
    en.booking.paymentStatusLabels[
      booking.paymentStatus as keyof typeof en.booking.paymentStatusLabels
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
      ? en.booking.paymentEsewa
      : booking.paymentMethod === "KHALTI"
        ? en.booking.paymentKhalti
        : en.booking.paymentCash;

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow="Live job"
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
            {en.bookings.heading}
          </Link>
        }
      />

      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <LiveStatus bookingId={booking.id} status={booking.status} />

      {booking.status === "AWAITING_WORKER" ? (
        <Card className="flex flex-col gap-1">
          <h2 className="font-display text-heading text-ink">{statusLabel}</h2>
          <p className="text-body-sm text-ink-2">{en.booking.findingPro}</p>
          {booking.events.some((event) => event.type === "ESCALATED") ? (
            <p className="text-body-sm text-ink-2">{en.booking.escalatedNote}</p>
          ) : null}
        </Card>
      ) : null}

      {booking.status === "AWAITING_CONFIRMATION" ? (
        <Card className="flex flex-col gap-1 border-brick-300 bg-brick-100">
          <h2 className="font-display text-heading text-ink">{en.booking.codeWaitingTitle}</h2>
          <p className="text-body-sm text-ink-2">{en.booking.codeWaitingBody}</p>
        </Card>
      ) : null}

      {role === "customer" && booking.reschedule ? (
        <Card className="flex flex-col gap-1 border-brick-300 bg-brick-100">
          <h2 className="font-display text-heading text-ink">{en.booking.rescheduleTitle}</h2>
          <p className="text-body-sm text-ink-2">
            {booking.reschedule.requestedByUserId === actor.userId
              ? en.booking.reschedulePending.replace(
                  "{when}",
                  formatSlotRange(
                    new Date(booking.reschedule.slotStart),
                    new Date(booking.reschedule.slotEnd),
                  ),
                )
              : en.booking.rescheduleRequestedByPro.replace(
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
          <h2 className="font-display text-heading text-ink">{en.booking.rescheduleTitle}</h2>
          <RescheduleForm bookingId={booking.id} serviceSlug={booking.service.slug} />
        </Card>
      ) : null}

      {booking.worker ? (
        <Card className="flex flex-col gap-1">
          <p className="mono-label">{en.booking.workerTitle}</p>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-heading text-ink">{booking.worker.name}</h2>
            {booking.worker.ratingCount > 0 ? (
              <span className="text-body-sm text-ink-2">
                ★ {booking.worker.ratingAvg?.toFixed(1)} ({booking.worker.ratingCount})
              </span>
            ) : null}
          </div>
          <p className="text-body-sm text-ink-2">
            {booking.worker.completedJobs === 1
              ? en.booking.workerJobOne
              : booking.worker.completedJobs > 1
                ? en.booking.workerJobs.replace("{count}", String(booking.worker.completedJobs))
                : en.home.trust[1]}
          </p>
          {role === "customer" ? (
            <div className="pt-1">
              <FavoriteButton workerId={booking.worker.id} initialSaved={favorite} />
            </div>
          ) : null}
        </Card>
      ) : null}

      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-heading text-ink">{en.booking.stepSchedule}</h2>
        <dl className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-4">
            <dt className="text-body-sm text-ink-2">{en.booking.slotLabelFull}</dt>
            <dd className="text-right text-body-sm font-medium text-ink">
              {formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4">
            <dt className="text-body-sm text-ink-2">{en.booking.addressTitle}</dt>
            <dd className="max-w-[65%] text-right text-body-sm font-medium text-ink">
              {booking.addressText}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4">
            <dt className="text-body-sm text-ink-2">{en.booking.paymentLabel}</dt>
            <dd className="text-right text-body-sm font-medium text-ink">
              {booking.paymentMethod === "CASH"
                ? en.booking.paymentCash
                : `${paymentMethodLabel} · ${paymentStatusLabel}`}
            </dd>
          </div>
          {booking.paymentMethod !== "CASH" ? (
            <div className="flex items-start justify-between gap-4">
              <dt className="text-body-sm text-ink-2">{en.booking.paymentStatus}</dt>
              <dd className="text-right text-body-sm font-medium text-ink">{paymentStatusLabel}</dd>
            </div>
          ) : null}
          {booking.discountPaisa > 0 ? (
            <div className="flex items-start justify-between gap-4">
              <dt className="text-body-sm text-ink-2">{en.booking.rewardsDiscount}</dt>
              <dd className="text-right text-body-sm font-medium text-success">
                −{formatNpr(booking.discountPaisa)}
              </dd>
            </div>
          ) : null}
          <div className="flex items-start justify-between gap-4 border-t border-line pt-2">
            <dt className="text-body font-medium text-ink">{en.booking.totalLabel}</dt>
            <dd className="font-mono tabular text-price text-ink">
              {formatNpr(Math.max(0, booking.estimatePaisa - booking.discountPaisa))}
            </dd>
          </div>
        </dl>
        {booking.customerNote ? (
          <p className="rounded-control bg-surface-2 p-3 text-body-sm text-ink-2">{booking.customerNote}</p>
        ) : null}
      </Card>

      {canPayOnline ? (
        <Card className="flex flex-col gap-2">
          <h2 className="font-display text-heading text-ink">{en.booking.payOnlineTitle}</h2>
          <PayOnline
            bookingId={booking.id}
            amountPaisa={Math.max(0, booking.estimatePaisa - booking.discountPaisa)}
          />
        </Card>
      ) : null}

      {pushKey && role === "customer" ? (
        <Card className="flex flex-col gap-2">
          <h2 className="font-display text-heading text-ink">{en.alerts.pushTitle}</h2>
          <PushOptIn publicKey={pushKey} />
        </Card>
      ) : null}

      {role === "customer" && booking.review ? (
        <Card className="flex flex-col gap-2">
          <h2 className="font-display text-heading text-ink">{en.booking.reviewYour}</h2>
          {booking.review.status === "APPROVED" ? (
            <p className="text-[22px] text-gold" aria-label={`${booking.review.rating} / 5`}>
              {"★".repeat(booking.review.rating)}
              <span className="text-line">{"★".repeat(5 - booking.review.rating)}</span>
            </p>
          ) : null}
          {booking.review.status === "APPROVED" && booking.review.text ? (
            <p className="text-body-sm text-ink-2">{booking.review.text}</p>
          ) : (
            <p className="text-body-sm text-ink-2">
              {booking.review.status === "PENDING"
                ? en.booking.reviewPending
                : en.booking.reviewRejected}
            </p>
          )}
        </Card>
      ) : role === "customer" && booking.canReview ? (
        <Card className="flex flex-col gap-2">
          <h2 className="font-display text-heading text-ink">{en.booking.reviewCardTitle}</h2>
          <ReviewForm bookingId={booking.id} />
        </Card>
      ) : null}

      {booking.photos.length > 0 ? (
        <Card className="flex flex-col gap-3">
          <h2 className="font-display text-heading text-ink">{en.booking.photosTitle}</h2>
          <div className="grid grid-cols-2 gap-3">
            {booking.photos.map((photo) => (
              <figure key={photo.id} className="flex flex-col gap-1">
                <div className="relative aspect-[4/3] overflow-hidden rounded-card border border-line bg-surface-2">
                  <Image
                    src={photo.url}
                    alt={photo.kind === "BEFORE" ? en.booking.photosBefore : en.booking.photosAfter}
                    fill
                    sizes="(max-width: 640px) 45vw, 20rem"
                    className="object-cover"
                    unoptimized
                  />
                </div>
                <figcaption className="text-caption text-muted">
                  {photo.kind === "BEFORE" ? en.booking.photosBefore : en.booking.photosAfter}
                </figcaption>
              </figure>
            ))}
          </div>
        </Card>
      ) : null}

      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-heading text-ink">{en.booking.timelineTitle}</h2>
        <ol className="flex flex-col gap-3">
          {booking.events.map((event, index) => (
            <li key={`${event.type}-${index}`} className="flex gap-3">
              <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-brick-500" />
              <div className="flex flex-col">
                <span className="text-body-sm font-medium text-ink">
                  {en.booking.eventLabels[event.type]}
                </span>
                <span className="text-caption text-muted">{formatDateTime(new Date(event.createdAt))}</span>
                {event.note ? <span className="text-caption text-ink-2">{event.note}</span> : null}
              </div>
            </li>
          ))}
        </ol>
      </Card>

      {role === "customer" && booking.status === "DISPUTED" ? (
        <Card className="flex flex-col gap-2 border-brick-300 bg-brick-100">
          <h2 className="font-display text-heading text-ink">{en.booking.reportTitle}</h2>
          <p className="text-body-sm text-ink-2">{en.booking.reportBody}</p>
          <Link href="/support" className={buttonClasses("secondary", "sm")}>
            {en.booking.reportSupportCta}
          </Link>
        </Card>
      ) : null}

      {role === "customer" && booking.canCancel ? <CancelBooking bookingId={booking.id} /> : null}
      {role === "customer" && booking.status === "COMPLETED" ? (
        <ReportProblem bookingId={booking.id} />
      ) : null}

        <p className="text-caption text-muted">{en.booking.supportNote}</p>
      </div>
    </div>
  );
}
