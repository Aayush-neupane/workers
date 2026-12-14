import type { Metadata } from "next";
import Image from "next/image";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { listWorkerReviews } from "@/features/reviews/reviews";
import { dict } from "@/i18n/server";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Reviews", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WorkerReviewsPage() {
  const t = await dict();
  const actor = await getActor();
  if (!actor) {
    return (
      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{t.worker.reviewsTitle}</h1>
        <EmptyState
          title={t.account.signIn}
          body={t.worker.notWorker}
          action={{ href: "/signin?next=/worker/reviews", label: t.account.signIn }}
        />
      </div>
    );
  }

  const { profile, reviews } = await listWorkerReviews(actor.userId);
  if (!profile) {
    return (
      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{t.worker.reviewsTitle}</h1>
        <EmptyState title={t.worker.reviewsTitle} body={t.worker.notWorker} />
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={t.worker.navReviews}
        title={t.worker.reviewsTitle}
        body={
          profile.ratingCount > 0 && profile.ratingAvg != null
            ? `★ ${profile.ratingAvg.toFixed(1)} · ${t.worker.ratingCount.replace(
                "{count}",
                String(profile.ratingCount),
              )}`
            : t.worker.reviewsEmpty
        }
      />
      <div className="container-page flex max-w-[42rem] flex-col gap-3 py-8">
        {reviews.length === 0 ? (
          <EmptyState title={t.worker.reviewsTitle} body={t.worker.reviewsEmpty} />
        ) : (
          <>
            <p className="text-caption text-muted">
              {t.admin.showingLatest.replace("{count}", String(reviews.length))}
            </p>
            <ul className="flex flex-col gap-3">
            {reviews.map((review) => (
              <li key={review.id}>
                <Card className="flex flex-col gap-1">
                  <p role="img" className="text-title text-gold" aria-label={`${review.rating} / 5`}>
                    {"★".repeat(review.rating)}
                    <span className="text-line">{"★".repeat(5 - review.rating)}</span>
                  </p>
                  <p className="text-body-sm font-medium text-ink">
                    {review.serviceName} · {review.bookingNo}
                  </p>
                  {review.text ? (
                    <p className="text-body-sm text-ink-2">{review.text}</p>
                  ) : null}
                  {review.photos.length > 0 ? (
                    <div className="grid grid-cols-3 gap-2">
                      {review.photos.map((photo) => (
                        <div
                          key={photo.id}
                          className="relative aspect-square overflow-hidden rounded-control border border-line bg-surface-2"
                        >
                          <Image
                            src={photo.url}
                            alt={
                              review.text
                                ? `${review.serviceName}: ${review.text}`
                                : review.serviceName
                            }
                            fill
                            sizes="30vw"
                            className="object-cover"
                            unoptimized
                          />
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <p className="text-caption text-muted">
                    {review.customerName} · {formatDateTime(new Date(review.createdAt))}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
          </>
        )}
      </div>
    </div>
  );
}
