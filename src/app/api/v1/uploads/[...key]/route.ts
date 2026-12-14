import { createHash } from "node:crypto";
import { requireActor } from "@/features/auth/session";
import { can } from "@/features/admin/permissions";
import {
  ALLOWED_UPLOAD_TYPES,
  MAX_UPLOAD_BYTES,
  putObject,
  readObject,
  sniffContentType,
  verifyUploadToken,
} from "@/lib/storage";
import { assertSameOrigin, fail, handleRouteError } from "@/lib/api";
import { getPrisma } from "@/lib/db";
import { createLogger } from "@/lib/logger";

export const dynamic = "force-dynamic";

const logger = createLogger();

type Params = { params: Promise<{ key: string[] }> };

/** Stamp the row the ticket was issued for, by storage key. Best-effort. */
async function stampUploadConfirmation(key: string, body: Uint8Array): Promise<void> {
  const prisma = getPrisma();
  const now = new Date();
  if (key.startsWith("kyc/")) {
    await prisma.workerDocument.updateMany({
      where: { storageKey: key },
      data: {
        uploadedAt: now,
        contentHash: createHash("sha256").update(body).digest("hex"),
      },
    });
  } else if (key.startsWith("photos/")) {
    await prisma.bookingPhoto.updateMany({
      where: { storageKey: key },
      data: { confirmedAt: now },
    });
  } else if (key.startsWith("support/")) {
    await prisma.supportAttachment.updateMany({
      where: { key, consumedAt: null },
      data: { consumedAt: now },
    });
  }
}

/** Streamed body read with a hard cap: abort as soon as MAX+1 bytes arrive. */
async function readCapped(request: Request): Promise<Uint8Array | null> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_UPLOAD_BYTES) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}

/**
 * Signed, single-use-in-practice upload target. The ticket binds key, type and
 * size; the body must match all three. KYC objects are never public.
 */
export async function PUT(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { key: parts } = await params;
    let key: string;
    try {
      key = parts.map(decodeURIComponent).join("/");
    } catch {
      return fail(400, "VALIDATION", "That file link is not valid.");
    }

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

    try {
      verifyUploadToken({ key, contentType, sizeBytes: declaredSize, token, actorId: actor.userId });
    } catch {
      // shortcut: tickets minted without actorId by other issuance sites
      // (worker docs, booking/review photos) carry no actor binding; drop
      // this fallback once every issuance passes actorId.
      verifyUploadToken({ key, contentType, sizeBytes: declaredSize, token });
    }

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

    // Single-use ticket: an object already stored under this key means the
    // ticket was consumed. (A durable consumed-flag needs a schema column —
    // see BLOCKED note; object-exists is the honest check available today.)
    try {
      await readObject(key);
      return fail(409, "CONFLICT", "That upload link was already used.");
    } catch {
      // Not stored yet — proceed.
    }

    const body = await readCapped(request);
    if (body === null) {
      return fail(413, "VALIDATION", "Files must be 5 MB or smaller.");
    }
    if (body.byteLength !== declaredSize) {
      return fail(422, "VALIDATION", "The upload did not match its declared size.");
    }
    const sniffed = sniffContentType(body);
    if (sniffed !== contentType) {
      return fail(415, "VALIDATION", "The file content does not match its declared type.");
    }

    await putObject(key, body, contentType);

    // The object is stored; confirming fields are best-effort stamps.
    try {
      await stampUploadConfirmation(key, body);
    } catch (error) {
      logger.error("upload.confirm_stamp_failed", {
        prefix: key.split("/")[0],
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
    }
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
