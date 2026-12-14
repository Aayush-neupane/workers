import { requireActor } from "@/features/auth/session";
import { can } from "@/features/admin/permissions";
import { ALLOWED_UPLOAD_TYPES, MAX_UPLOAD_BYTES, putObject, verifyUploadToken } from "@/lib/storage";
import { assertSameOrigin, fail, handleRouteError } from "@/lib/api";
import { getPrisma } from "@/lib/db";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ key: string[] }> };

/**
 * Signed, single-use-in-practice upload target. The ticket binds key, type and
 * size; the body must match all three. KYC objects are never public.
 */
export async function PUT(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { key: parts } = await params;
    const key = parts.map(decodeURIComponent).join("/");

    if (key.startsWith("support/")) {
      const [, ownerId, ticketId] = key.split("/");
      const ticket = await getPrisma().supportTicket.findFirst({
        where: { id: ticketId ?? "" },
        select: { id: true, customerId: true },
      });
      const allowed =
        ticket &&
        ownerId === ticket.customerId &&
        (ticket.customerId === actor.userId || can(actor.roles, "support.reply"));
      if (!allowed) {
        return fail(403, "FORBIDDEN", "That upload link is not yours.");
      }
    } else if (key.startsWith("reviews/")) {
      const photo = await getPrisma().reviewPhoto.findFirst({
        where: { storageKey: key },
        select: { id: true, review: { select: { customerId: true } } },
      });
      if (!photo || photo.review.customerId !== actor.userId) {
        return fail(403, "FORBIDDEN", "That upload link is not yours.");
      }
    } else {
      const workerId = key.split("/")[1] ?? "";
      const profile = await getPrisma().workerProfile.findUnique({
        where: { userId: actor.userId },
        select: { id: true },
      });
      if (!profile || profile.id !== workerId) {
        if (!can(actor.roles, "workers.verify")) {
          return fail(403, "FORBIDDEN", "That upload link is not yours.");
        }
      }
    }

    const contentType = request.headers.get("content-type") ?? "";
    const declaredSize = Number(request.headers.get("content-length") ?? "0");
    const token = new URL(request.url).searchParams.get("token") ?? "";

    if (!Number.isFinite(declaredSize) || declaredSize <= 0) {
      return fail(422, "VALIDATION", "The file is empty.");
    }

    // Re-checked here, not just when the ticket was issued.
    if (!ALLOWED_UPLOAD_TYPES.includes(contentType)) {
      return fail(422, "VALIDATION", "Upload a JPEG, PNG, WebP or PDF file.");
    }
    if (declaredSize > MAX_UPLOAD_BYTES) {
      return fail(413, "VALIDATION", "Files must be 5 MB or smaller.");
    }

    verifyUploadToken({ key, contentType, sizeBytes: declaredSize, token });

    if (key.startsWith("photos/")) {
      const photo = await getPrisma().bookingPhoto.findFirst({
        where: { storageKey: key },
        select: { contentType: true },
      });
      if (!photo || photo.contentType !== contentType) {
        return fail(404, "NOT_FOUND", "That upload link is not valid.");
      }
    }

    if (key.startsWith("reviews/")) {
      const photo = await getPrisma().reviewPhoto.findFirst({
        where: { storageKey: key },
        select: { contentType: true },
      });
      if (!photo || photo.contentType !== contentType) {
        return fail(404, "NOT_FOUND", "That upload link is not valid.");
      }
    }

    const body = new Uint8Array(await request.arrayBuffer());
    if (body.byteLength !== declaredSize) {
      return fail(422, "VALIDATION", "The upload did not match its declared size.");
    }
    if (body.byteLength > MAX_UPLOAD_BYTES) {
      return fail(413, "VALIDATION", "Files must be 5 MB or smaller.");
    }

    await putObject(key, body);
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
