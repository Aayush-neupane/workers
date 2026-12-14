import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { randomToken } from "@/lib/crypto";
import { createUploadTicket, MAX_UPLOAD_BYTES } from "@/lib/storage";
import type { BookingPhotoKind } from "@prisma/client";

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const UPLOADABLE_STATUSES = ["CONFIRMED", "EN_ROUTE", "IN_PROGRESS", "AWAITING_CONFIRMATION", "COMPLETED"];
const MAX_PHOTOS_PER_BOOKING = 10;
const COMPLETED_UPLOAD_WINDOW_MS = 24 * 60 * 60_000;

export async function requestBookingPhotoUpload(input: {
  userId: string;
  bookingId: string;
  kind: BookingPhotoKind;
  contentType: string;
  sizeBytes: number;
}): Promise<{ photoId: string; uploadUrl: string; method: "PUT" }> {
  if (!PHOTO_TYPES.includes(input.contentType) || input.sizeBytes <= 0 || input.sizeBytes > MAX_UPLOAD_BYTES) {
    throw new AppError("VALIDATION", "Upload a JPEG, PNG or WebP up to 5 MB.", 422);
  }

  const prisma = getPrisma();
  const profile = await prisma.workerProfile.findUnique({
    where: { userId: input.userId },
    select: { id: true, isActive: true, verificationState: true },
  });
  if (!profile || !profile.isActive || profile.verificationState !== "VERIFIED") {
    throw new AppError("FORBIDDEN", "Only verified pros can upload job photos.", 403);
  }

  const booking = await prisma.booking.findFirst({
    where: { id: input.bookingId, workerId: profile.id },
    select: { id: true, status: true, completedAt: true },
  });
  if (!booking) throw new AppError("NOT_FOUND", "That job is not yours.", 404);
  if (!UPLOADABLE_STATUSES.includes(booking.status)) {
    throw new AppError("CONFLICT", "Photos cannot be added at this stage.", 409);
  }
  if (input.kind === "BEFORE" && booking.status === "COMPLETED") {
    throw new AppError("CONFLICT", "Before photos are taken before the job is finished.", 409);
  }
  if (booking.status === "COMPLETED") {
    const completedAt = booking.completedAt?.getTime();
    if (!completedAt || Date.now() - completedAt > COMPLETED_UPLOAD_WINDOW_MS) {
      throw new AppError("CONFLICT", "Photos can only be added within 24 hours of completion.", 409);
    }
  }

  const existing = await prisma.bookingPhoto.count({ where: { bookingId: booking.id } });
  if (existing >= MAX_PHOTOS_PER_BOOKING) {
    throw new AppError("CONFLICT", "That job already has its photos.", 409);
  }

  const key = `photos/${profile.id}/${booking.id}/${randomToken(12)}.bin`;
  const ticket = createUploadTicket({
    key,
    contentType: input.contentType,
    sizeBytes: input.sizeBytes,
    actorId: input.userId,
  });
  const photo = await prisma.bookingPhoto.create({
    data: {
      bookingId: booking.id,
      workerId: profile.id,
      kind: input.kind,
      storageKey: key,
      contentType: input.contentType,
    },
    select: { id: true },
  });

  const encodedKey = key.split("/").map(encodeURIComponent).join("/");
  return {
    photoId: photo.id,
    uploadUrl: `/api/v1/uploads/${encodedKey}?token=${encodeURIComponent(ticket.token)}`,
    method: "PUT",
  };
}
