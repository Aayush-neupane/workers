import { requireActor } from "@/features/auth/session";
import { putObject, verifyUploadToken } from "@/lib/storage";
import { fail, handleRouteError } from "@/lib/api";
import { getPrisma } from "@/lib/db";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ key: string[] }> };

/**
 * Signed, single-use-in-practice upload target. The ticket binds key, type and
 * size; the body must match all three. KYC objects are never public.
 */
export async function PUT(request: Request, { params }: Params) {
  try {
    const actor = await requireActor(request);
    const { key: parts } = await params;
    const key = parts.map(decodeURIComponent).join("/");

    const workerId = key.split("/")[1] ?? "";
    const profile = await getPrisma().workerProfile.findUnique({
      where: { userId: actor.userId },
      select: { id: true },
    });
    if (!profile || profile.id !== workerId) {
      return fail(403, "FORBIDDEN", "That upload link is not yours.");
    }

    const contentType = request.headers.get("content-type") ?? "";
    const declaredSize = Number(request.headers.get("content-length") ?? "0");
    const token = new URL(request.url).searchParams.get("token") ?? "";

    if (!Number.isFinite(declaredSize) || declaredSize <= 0) {
      return fail(422, "VALIDATION", "The file is empty.");
    }

    verifyUploadToken({ key, contentType, sizeBytes: declaredSize, token });

    const body = new Uint8Array(await request.arrayBuffer());
    if (body.byteLength !== declaredSize) {
      return fail(422, "VALIDATION", "The upload did not match its declared size.");
    }

    await putObject(key, body);
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
