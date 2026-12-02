import { beginMfaSetup } from "@/features/auth/mfa";
import { requireRole } from "@/features/auth/session";
import { assertSameOrigin, handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Admin TOTP shell: returns the secret and otpauth URI once. */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireRole("ADMIN", request);
    return ok(await beginMfaSetup(actor.userId));
  } catch (error) {
    return handleRouteError(error, request);
  }
}
