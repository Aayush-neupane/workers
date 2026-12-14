import { auditMfaFailure, beginMfaSetup, requireOfficeForMfaSetup } from "@/features/auth/mfa";
import { assertSameOrigin, clientIp, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Office TOTP shell: returns the pending secret and otpauth URI once. */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireOfficeForMfaSetup(request);

    let body: { token?: unknown; otpCode?: unknown } = {};
    try {
      body = (await readJson(request)) as { token?: unknown; otpCode?: unknown };
    } catch {
      body = {};
    }

    try {
      const result = await beginMfaSetup(actor.userId, {
        totpToken: typeof body.token === "string" ? body.token.trim() : null,
        otpCode: typeof body.otpCode === "string" ? body.otpCode.trim() : null,
        ip: clientIp(request),
        keepSessionId: actor.sessionId,
      });
      return ok(result);
    } catch (error) {
      await auditMfaFailure(actor.userId, "setup_begin");
      throw error;
    }
  } catch (error) {
    return handleRouteError(error, request);
  }
}
