import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { randomToken } from "@/lib/crypto";
import { createUploadTicket, MAX_UPLOAD_BYTES } from "@/lib/storage";
import { supportAttachmentPrefix } from "./rules";

const ATTACHMENT_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

export async function requestSupportAttachment(input: {
  userId: string;
  ticketId: string;
  contentType: string;
  sizeBytes: number;
  office?: boolean;
}): Promise<{ key: string; uploadUrl: string; method: "PUT" }> {
  if (
    !ATTACHMENT_TYPES.includes(input.contentType) ||
    !Number.isInteger(input.sizeBytes) ||
    input.sizeBytes <= 0 ||
    input.sizeBytes > MAX_UPLOAD_BYTES
  ) {
    throw new AppError("VALIDATION", "Attach a JPEG, PNG, WebP or PDF up to 5 MB.", 422);
  }

  const ticket = await getPrisma().supportTicket.findFirst({
    where: input.office
      ? { id: input.ticketId }
      : { id: input.ticketId, customerId: input.userId },
    select: { id: true, customerId: true, status: true },
  });
  if (!ticket) throw new AppError("NOT_FOUND", "That ticket does not exist.", 404);
  if (ticket.status !== "OPEN") {
    throw new AppError("CONFLICT", "That ticket is closed.", 409);
  }

  // Per-user quota counted from real attachment messages in the last hour,
  // plus the customer's issued reservations (active unconsumed, and consumed
  // in the window) so issued-but-unused tickets count too.
  const windowStart = new Date(Date.now() - 60 * 60_000);
  const [recentAttachments, reservations] = await Promise.all([
    getPrisma().supportMessage.count({
      where: {
        attachmentKey: { not: null },
        ticket: { customerId: ticket.customerId },
        createdAt: { gt: windowStart },
      },
    }),
    getPrisma().supportAttachment.count({
      where: {
        userId: ticket.customerId,
        OR: [
          { consumedAt: { gt: windowStart } },
          { consumedAt: null, expiresAt: { gt: new Date() } },
        ],
      },
    }),
  ]);
  if (recentAttachments + reservations >= 5) {
    throw new AppError("RATE_LIMITED", "Too many attachments. Try again later.", 429);
  }

  const key = `${supportAttachmentPrefix(ticket.customerId, ticket.id)}${randomToken(12)}.bin`;
  const upload = createUploadTicket({
    key,
    contentType: input.contentType,
    sizeBytes: input.sizeBytes,
    actorId: input.userId,
  });
  await getPrisma().supportAttachment.create({
    data: {
      ticketId: ticket.id,
      userId: input.userId,
      key,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      expiresAt: upload.expiresAt,
    },
  });
  const encodedKey = key.split("/").map(encodeURIComponent).join("/");

  return {
    key,
    uploadUrl: `/api/v1/uploads/${encodedKey}?token=${encodeURIComponent(upload.token)}`,
    method: "PUT",
  };
}
