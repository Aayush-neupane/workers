import { inviteSchema } from "@/contracts/worker";
import { requirePermission } from "@/features/auth/session";
import { createWorkerInvite } from "@/features/worker/onboarding";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("workers.invite", request);
    const parsed = inviteSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the invite details.", parsed.error.flatten().fieldErrors);
    }

    const invite = await createWorkerInvite({
      adminUserId: actor.userId,
      name: parsed.data.name,
      phone: parsed.data.phone,
      categorySlug: parsed.data.categorySlug,
    });

    return ok(
      { code: invite.code, expiresAt: invite.expiresAt.toISOString() },
      { status: 201 },
    );
  } catch (error) {
    return handleRouteError(error, request);
  }
}
