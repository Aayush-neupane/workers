import type { Metadata } from "next";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ReviewDecisionCard } from "@/components/admin/review-decision-card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageActor } from "@/features/admin/guard";
import { listReviewQueue } from "@/features/reviews/reviews";
import { dict } from "@/i18n/server";

export const metadata: Metadata = { title: "Reviews", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ReviewsPage() {
  const t = await dict();
  const actor = await pageActor("reviews.moderate");
  if (!actor) return <AdminForbidden title={t.admin.reviewsTitle} />;

  const queue = await listReviewQueue();

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={t.admin.reviewsTitle} intro={t.admin.reviewsIntro} />

      {queue.length === 0 ? (
        <EmptyState title={t.admin.allCaughtUp} body={t.admin.reviewsEmpty} />
      ) : (
        <>
          <p className="text-caption text-muted">
            {t.admin.showingLatest.replace("{count}", String(queue.length))}
          </p>
          <ul className="flex flex-col gap-3">
          {queue.map((review) => (
            <li key={review.id}>
              <ReviewDecisionCard review={review} />
            </li>
          ))}
          </ul>
        </>
      )}
    </div>
  );
}
