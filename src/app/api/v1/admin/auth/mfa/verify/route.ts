import { mfaConfirmSchema } from "@/contracts/auth";
import { auditMfaFailure, confirmMfa, requireOfficeForMfaSetup } from "@/features/auth/mfa";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";
import { limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireOfficeForMfaSetup(request);
    const parsed = mfaConfirmSchema.safeParse(await readJson(request));

    if (!parsed.success) {
      return fail(422, "VALIDATION", "Enter the 6-digit code.");
    }

    // Persistent 5-attempt MFA lockout lives in confirmMfa; this per-user limiter is secondary.
    const limited = limiter.check(`mfa-confirm:${actor.userId}`, 10, 10 * 60_000);
    if (!limited.allowed) {
      return fail(429, "RATE_LIMITED", "Too many attempts. Try again in a few minutes.");
    }

    try {
      await confirmMfa(actor.userId, parsed.data.token, { keepSessionId: actor.sessionId });
    } catch (error) {
      await auditMfaFailure(actor.userId, "setup_confirm");
      throw error;
    }
    return ok({ enabled: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
