import type { Metadata } from "next";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ReviewDecisionCard } from "@/components/admin/review-decision-card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageActor } from "@/features/admin/guard";
import { listReviewQueue } from "@/features/reviews/reviews";
import { en } from "@/i18n/en";

export const metadata: Metadata = { title: "Reviews", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ReviewsPage() {
  const actor = await pageActor("reviews.moderate");
  if (!actor) return <AdminForbidden title={en.admin.reviewsTitle} />;

  const queue = await listReviewQueue();

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={en.admin.reviewsTitle} intro={en.admin.reviewsIntro} />

      {queue.length === 0 ? (
        <EmptyState title={en.admin.allCaughtUp} body={en.admin.reviewsEmpty} />
      ) : (
        <ul className="flex flex-col gap-3">
          {queue.map((review) => (
            <li key={review.id}>
              <ReviewDecisionCard review={review} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
