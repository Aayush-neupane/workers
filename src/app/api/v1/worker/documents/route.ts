import { documentSchema } from "@/contracts/worker";
import { requireActor } from "@/features/auth/session";
import { requestDocumentUpload } from "@/features/worker/onboarding";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const parsed = documentSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the file.", parsed.error.flatten().fieldErrors);
    }

    const ticket = await requestDocumentUpload({
      userId: actor.userId,
      kind: parsed.data.kind,
      contentType: parsed.data.contentType,
      sizeBytes: parsed.data.sizeBytes,
    });

    return ok(ticket, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
