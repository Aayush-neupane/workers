import "server-only";
import { randomUUID } from "node:crypto";
import { MAX_REVIEW_PHOTOS, ALLOWED_PHOTO_TYPES } from "./photo-rules";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import {
  MAX_UPLOAD_BYTES,
  createUploadTicket,
  signedReadUrl,
} from "@/lib/storage";

export type ReviewPhotoView = { id: string; url: string };

function photoKey(reviewId: string, photoId: string): string {
  return `reviews/${reviewId}/${photoId}.bin`;
}

/** Ticket for one photo on the customer's own review. Max 3 per review. */
export async function requestReviewPhotoTicket(input: {
  reviewId: string;
  customerId: string;
  contentType: string;
  sizeBytes: number;
}): Promise<{ photoId: string; uploadUrl: string; method: "PUT" }> {
  if (!ALLOWED_PHOTO_TYPES.includes(input.contentType as (typeof ALLOWED_PHOTO_TYPES)[number])) {
    throw new AppError("VALIDATION", "Upload a JPEG, PNG or WebP photo up to 5 MB.", 422);
  }
  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes <= 0 || input.sizeBytes > MAX_UPLOAD_BYTES) {
    throw new AppError("VALIDATION", "Upload a JPEG, PNG or WebP photo up to 5 MB.", 422);
  }

  const prisma = getPrisma();
  const review = await prisma.review.findFirst({
    where: { id: input.reviewId, customerId: input.customerId },
    select: { id: true, photos: { select: { id: true } } },
  });
  if (!review) throw new AppError("NOT_FOUND", "That review does not exist.", 404);
  if (review.photos.length >= MAX_REVIEW_PHOTOS) {
    throw new AppError("CONFLICT", "Three photos per review is the limit.", 409);
  }

  const photoId = randomUUID();
  const key = photoKey(review.id, photoId);
  const ticket = createUploadTicket({ key, contentType: input.contentType, sizeBytes: input.sizeBytes });

  await prisma.reviewPhoto.create({
    data: {
      id: photoId,
      reviewId: review.id,
      storageKey: key,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
    },
  });

  const encodedKey = key.split("/").map(encodeURIComponent).join("/");
  return {
    photoId,
    uploadUrl: `/api/v1/uploads/${encodedKey}?token=${encodeURIComponent(ticket.token)}`,
    method: "PUT",
  };
}

export function toPhotoViews(rows: { id: string; storageKey: string }[]): ReviewPhotoView[] {
  return rows.map((row) => ({ id: row.id, url: signedReadUrl(row.storageKey) }));
}
