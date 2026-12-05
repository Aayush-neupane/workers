"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import type { ReviewQueueItem } from "@/features/reviews/reviews";
import { formatDateTime } from "@/lib/time";

export function ReviewDecisionCard({ review }: { review: ReviewQueueItem }) {
  const t = useDict();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: "approve" | "reject") {
    setBusy(true);
    setError(null);
    const result = await postJson<{ decided: boolean }>(
      `/api/v1/admin/reviews/${review.id}/decision`,
      { decision },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-heading text-ink">
            {"★".repeat(review.rating)}
            <span className="text-line">{"★".repeat(5 - review.rating)}</span>
            <span className="sr-only">{`${review.rating} / 5`}</span>
          </h2>
          <p className="text-body-sm text-ink-2">
            {review.workerName} · {review.serviceName} · {review.bookingNo}
          </p>
        </div>
        <span className="shrink-0 text-caption text-muted">
          {formatDateTime(new Date(review.createdAt))}
        </span>
      </div>

      {review.text ? <p className="text-body-sm text-ink">{review.text}</p> : null}
      {review.photos.length > 0 ? (
        <div className="grid grid-cols-3 gap-2">
          {review.photos.map((photo) => (
            <div
              key={photo.id}
              className="relative aspect-square overflow-hidden rounded-control border border-line bg-surface-2"
            >
              <Image src={photo.url} alt="" fill sizes="30vw" className="object-cover" unoptimized />
            </div>
          ))}
        </div>
      ) : null}
      <p className="text-caption text-muted">
        {t.admin.reviewBy} {review.customerName}
      </p>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button size="sm" disabled={busy} onClick={() => void decide("approve")}>
          {t.admin.reviewApprove}
        </Button>
        <Button variant="danger" size="sm" disabled={busy} onClick={() => void decide("reject")}>
          {t.admin.reviewReject}
        </Button>
      </div>
    </Card>
  );
}
