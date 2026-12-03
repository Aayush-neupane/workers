import { requireActor } from "@/features/auth/session";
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
    const key = parts.map(decodeURIComponent).join("/");

    const url = new URL(request.url);
    verifyReadSignature(key, url.searchParams.get("exp") ?? "", url.searchParams.get("sig") ?? "");

    const prisma = getPrisma();
    const canReview = actor.roles.some((role) =>
      ["VERIFICATION", "ADMIN", "SUPERADMIN", "SUPPORT"].includes(role),
    );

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
        canReview ||
        photo.worker.userId === actor.userId ||
        photo.booking.customerId === actor.userId;
      if (!allowed) return fail(404, "NOT_FOUND", "That file does not exist.");
      return serve(photo.contentType, key);
    }

    const workerId = key.split("/")[1] ?? "";
    if (!canReview) {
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

async function serve(contentType: string, key: string): Promise<Response> {
  const body = await readObject(key);
  return new Response(new Uint8Array(body), {
    headers: {
      "content-type": contentType,
      "cache-control": "private, no-store",
      "content-disposition": "inline",
      "x-content-type-options": "nosniff",
    },
  });
}
