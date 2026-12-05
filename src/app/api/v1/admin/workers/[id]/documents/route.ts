import { documentSchema } from "@/contracts/worker";
import { requirePermission } from "@/features/auth/session";
import { adminRequestDocumentUpload } from "@/features/worker/onboarding";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("workers.verify", request);
    const { id } = await params;
    const parsed = documentSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the file.", parsed.error.flatten().fieldErrors);
    }

    const ticket = await adminRequestDocumentUpload({
      workerId: id,
      actorUserId: actor.userId,
      kind: parsed.data.kind,
      contentType: parsed.data.contentType,
      sizeBytes: parsed.data.sizeBytes,
    });

    return ok(ticket, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
