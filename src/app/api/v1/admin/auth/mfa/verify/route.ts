import { mfaConfirmSchema } from "@/contracts/auth";
import { confirmMfa } from "@/features/auth/mfa";
import { can } from "@/features/admin/permissions";
import { requireActor } from "@/features/auth/session";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";
import { AppError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    if (!can(actor.roles, "support.view") && !can(actor.roles, "workers.verify")) {
      throw new AppError("FORBIDDEN", "Only office accounts can set up two-factor sign-in.", 403);
    }
    const parsed = mfaConfirmSchema.safeParse(await readJson(request));

    if (!parsed.success) {
      return fail(422, "VALIDATION", "Enter the 6-digit code.");
    }

    await confirmMfa(actor.userId, parsed.data.token);
    return ok({ enabled: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
