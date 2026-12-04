import type { Metadata } from "next";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { listWorkerReviews } from "@/features/reviews/reviews";
import { en } from "@/i18n/en";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Reviews", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WorkerReviewsPage() {
  const actor = await getActor();
  if (!actor) {
    return (
      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{en.worker.reviewsTitle}</h1>
        <EmptyState
          title={en.account.signIn}
          body={en.worker.notWorker}
          action={{ href: "/signin?next=/worker/reviews", label: en.account.signIn }}
        />
      </div>
    );
  }

  const { profile, reviews } = await listWorkerReviews(actor.userId);
  if (!profile) {
    return (
      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{en.worker.reviewsTitle}</h1>
        <EmptyState title={en.worker.reviewsTitle} body={en.worker.notWorker} />
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={en.worker.navReviews}
        title={en.worker.reviewsTitle}
        body={
          profile.ratingCount > 0 && profile.ratingAvg != null
            ? `★ ${profile.ratingAvg.toFixed(1)} · ${profile.ratingCount} reviews`
            : en.worker.reviewsEmpty
        }
      />
      <div className="container-page flex max-w-[42rem] flex-col gap-3 py-8">
        {reviews.length === 0 ? (
          <EmptyState title={en.worker.reviewsTitle} body={en.worker.reviewsEmpty} />
        ) : (
          <ul className="flex flex-col gap-3">
            {reviews.map((review) => (
              <li key={review.id}>
                <Card className="flex flex-col gap-1">
                  <p className="text-[22px] text-gold" aria-label={`${review.rating} / 5`}>
                    {"★".repeat(review.rating)}
                    <span className="text-line">{"★".repeat(5 - review.rating)}</span>
                  </p>
                  <p className="text-body-sm font-medium text-ink">
                    {review.serviceName} · {review.bookingNo}
                  </p>
                  {review.text ? (
                    <p className="text-body-sm text-ink-2">{review.text}</p>
                  ) : null}
                  <p className="text-caption text-muted">
                    {review.customerName} · {formatDateTime(new Date(review.createdAt))}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
