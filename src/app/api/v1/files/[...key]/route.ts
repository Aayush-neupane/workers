import { requireActor } from "@/features/auth/session";
import { can } from "@/features/admin/permissions";
import { getPrisma } from "@/lib/db";
import { readObject, verifyReadSignature } from "@/lib/storage";
import { fail, handleRouteError } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ key: string[] }> };

/**
 * Private file reads. The signed URL must be valid. KYC files are limited to
 * the owning pro or office staff; job photos to the customer, pro or staff.
 */
export async function GET(request: Request, { params }: Params) {
  try {
    const actor = await requireActor(request);
    const { key: parts } = await params;
    let key: string;
    try {
      key = parts.map(decodeURIComponent).join("/");
    } catch {
      return fail(400, "VALIDATION", "That file link is not valid.");
    }

    const url = new URL(request.url);
    verifyReadSignature(key, url.searchParams.get("exp") ?? "", url.searchParams.get("sig") ?? "");

    const prisma = getPrisma();
    // Participant-or-permission, never a bare role list. The signature above
    // is necessary but not sufficient.
    const officeReview =
      can(actor.roles, "reviews.moderate") ||
      can(actor.roles, "bookings.view") ||
      can(actor.roles, "finance.view");
    const officeBooking = can(actor.roles, "bookings.view") || can(actor.roles, "finance.view");

    const photo = await prisma.bookingPhoto.findFirst({
      where: { storageKey: key },
      select: {
        contentType: true,
        worker: { select: { userId: true } },
        booking: { select: { customerId: true } },
      },
    });

    if (photo) {
      const allowed =
        officeBooking ||
        photo.worker.userId === actor.userId ||
        photo.booking.customerId === actor.userId;
      if (!allowed) return fail(404, "NOT_FOUND", "That file does not exist.");
      return serve(photo.contentType, key);
    }

    const reviewPhoto = await prisma.reviewPhoto.findFirst({
      where: { storageKey: key },
      select: {
        contentType: true,
        review: {
          select: {
            status: true,
            customerId: true,
            worker: { select: { userId: true } },
          },
        },
      },
    });
    if (reviewPhoto) {
      // Photos follow the review owner/pro, or office with a relevant
      // permission. An unrelated signed-in user never gets an approved photo
      // just for holding a valid signature.
      const allowed =
        officeReview ||
        reviewPhoto.review.customerId === actor.userId ||
        reviewPhoto.review.worker.userId === actor.userId;
      if (!allowed) return fail(404, "NOT_FOUND", "That file does not exist.");
      return serve(reviewPhoto.contentType, key);
    }

    const supportMessage = await prisma.supportMessage.findFirst({
      where: { attachmentKey: key },
      select: { ticket: { select: { customerId: true } } },
    });
    if (supportMessage) {
      const officeSupport = can(actor.roles, "support.reply") || can(actor.roles, "bookings.view");
      if (!officeSupport && supportMessage.ticket.customerId !== actor.userId) {
        return fail(404, "NOT_FOUND", "That file does not exist.");
      }
      // Support uploads do not store a content type; download instead of render.
      return serve("application/octet-stream", key, "attachment");
    }

    const workerId = key.split("/")[1] ?? "";
    if (!can(actor.roles, "workers.verify")) {
      const profile = await prisma.workerProfile.findUnique({
        where: { userId: actor.userId },
        select: { id: true },
      });
      if (!profile || profile.id !== workerId) {
        return fail(404, "NOT_FOUND", "That file does not exist.");
      }
    }

    const document = await prisma.workerDocument.findFirst({
      where: { storageKey: key },
      select: { contentType: true },
    });
    if (!document) return fail(404, "NOT_FOUND", "That file does not exist.");

    return serve(document.contentType, key);
  } catch (error) {
    return handleRouteError(error, request);
  }
}

async function serve(
  contentType: string,
  key: string,
  disposition: "inline" | "attachment" = "inline",
): Promise<Response> {
  const body = await readObject(key);
  // PDFs always download; images may render inline, sandboxed either way.
  const finalDisposition =
    contentType === "application/pdf" ? "attachment" : disposition;
  return new Response(new Uint8Array(body), {
    headers: {
      "content-type": contentType,
      "cache-control": "private, no-store",
      "content-disposition": finalDisposition,
      "content-security-policy": "default-src 'none'; sandbox",
      "x-content-type-options": "nosniff",
    },
  });
}
