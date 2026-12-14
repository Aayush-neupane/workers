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
  const photoId = randomUUID();
  // Recount + insert in one tx under the booking row lock, so parallel
  // tickets cannot both slip past the 3-photo cap.
  const key = await prisma.$transaction(async (tx) => {
    const review = await tx.review.findFirst({
      where: { id: input.reviewId, customerId: input.customerId },
      select: { id: true, status: true, bookingId: true },
    });
    if (!review) throw new AppError("NOT_FOUND", "That review does not exist.", 404);
    if (review.status === "REJECTED") {
      throw new AppError("CONFLICT", "That review is closed.", 409);
    }
    await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${review.bookingId} FOR UPDATE`;
    const count = await tx.reviewPhoto.count({ where: { reviewId: review.id } });
    if (count >= MAX_REVIEW_PHOTOS) {
      throw new AppError("CONFLICT", "Three photos per review is the limit.", 409);
    }
    const k = photoKey(review.id, photoId);
    await tx.reviewPhoto.create({
      data: {
        id: photoId,
        reviewId: review.id,
        storageKey: k,
        contentType: input.contentType,
        sizeBytes: input.sizeBytes,
      },
    });
    return k;
  });
  const ticket = createUploadTicket({
    key,
    contentType: input.contentType,
    sizeBytes: input.sizeBytes,
    actorId: input.customerId,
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
