import { beginMfaSetup } from "@/features/auth/mfa";
import { can } from "@/features/admin/permissions";
import { requireActor } from "@/features/auth/session";
import { assertSameOrigin, handleRouteError, ok } from "@/lib/api";
import { AppError } from "@/lib/errors";

export const dynamic = "force-dynamic";

/** Office TOTP shell: returns the secret and otpauth URI once. */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    // SUPPORT enrolls via support.*, VERIFICATION via workers.verify; ADMIN
    // and SUPERADMIN hold every permission, so they pass either check.
    const actor = await requireActor(request);
    if (!can(actor.roles, "support.view") && !can(actor.roles, "workers.verify")) {
      throw new AppError("FORBIDDEN", "Only office accounts can set up two-factor sign-in.", 403);
    }
    return ok(await beginMfaSetup(actor.userId));
  } catch (error) {
    return handleRouteError(error, request);
  }
}
