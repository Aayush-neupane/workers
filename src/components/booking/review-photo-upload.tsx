"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

/** Up to 3 job photos on your own review. Visible once the office approves it. */
export function ReviewPhotoUpload({
  reviewId,
  existing,
  canAdd,
}: {
  reviewId: string;
  existing: { id: string; url: string }[];
  canAdd: boolean;
}) {
  const t = useDict();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const ticket = await postJson<{ photoId: string; uploadUrl: string }>(
        `/api/v1/reviews/${reviewId}/photos`,
        { contentType: file.type, sizeBytes: file.size },
      );
      if (!ticket.ok) {
        setError(ticket.message);
        return;
      }
      const put = await fetch(ticket.data.uploadUrl, {
        method: "PUT",
        headers: { "content-type": file.type },
        body: file,
      });
      if (!put.ok) {
        setError(t.booking.reviewPhotoFailed);
        return;
      }
      router.refresh();
    } catch {
      setError(t.booking.reviewPhotoFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 pt-1">
      {existing.length > 0 ? (
        <div className="grid grid-cols-3 gap-2">
          {existing.map((photo) => (
            <figure
              key={photo.id}
              aria-label="Customer photo"
              className="relative aspect-square overflow-hidden rounded-control border border-line bg-surface-2"
            >
              <Image src={photo.url} alt="" fill sizes="30vw" className="object-cover" unoptimized />
            </figure>
          ))}
        </div>
      ) : null}
      {canAdd ? (
        <label className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control border border-control-line bg-surface-2 px-4 text-body-sm font-medium text-ink focus-within:ring-2 focus-within:ring-brand-700 focus-within:ring-offset-1">
          {busy ? t.booking.reviewPhotoUploading : t.booking.reviewPhotoAdd}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void upload(file);
            }}
          />
        </label>
      ) : null}
      <p className="text-caption text-muted">{t.booking.reviewPhotoHint}</p>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
