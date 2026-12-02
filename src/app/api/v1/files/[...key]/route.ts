import { requireActor } from "@/features/auth/session";
import { getPrisma } from "@/lib/db";
import { readObject, verifyReadSignature } from "@/lib/storage";
import { fail, handleRouteError } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ key: string[] }> };

/**
 * Private file reads. The signed URL must be valid and the caller must be the
 * owning pro, a verification officer or an admin.
 */
export async function GET(request: Request, { params }: Params) {
  try {
    const actor = await requireActor(request);
    const { key: parts } = await params;
    const key = parts.map(decodeURIComponent).join("/");

    const url = new URL(request.url);
    verifyReadSignature(key, url.searchParams.get("exp") ?? "", url.searchParams.get("sig") ?? "");

    const workerId = key.split("/")[1] ?? "";
    const canReview = actor.roles.some((role) =>
      ["VERIFICATION", "ADMIN", "SUPERADMIN", "SUPPORT"].includes(role),
    );

    if (!canReview) {
      const profile = await getPrisma().workerProfile.findUnique({
        where: { userId: actor.userId },
        select: { id: true },
      });
      if (!profile || profile.id !== workerId) {
        return fail(404, "NOT_FOUND", "That file does not exist.");
      }
    }

    const document = await getPrisma().workerDocument.findFirst({
      where: { storageKey: key },
      select: { contentType: true },
    });
    if (!document) return fail(404, "NOT_FOUND", "That file does not exist.");

    const body = await readObject(key);
    return new Response(new Uint8Array(body), {
      headers: {
        "content-type": document.contentType,
        "cache-control": "private, no-store",
        "content-disposition": "inline",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
