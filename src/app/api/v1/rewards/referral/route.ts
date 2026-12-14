import { z } from "zod";
import { requireActor } from "@/features/auth/session";
import { redeemReferralCode } from "@/features/rewards/rewards";
import { clientIp, assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";
import { isAppError } from "@/lib/errors";
import { createLogger } from "@/lib/logger";
import { limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const schema = z.object({
  code: z.string().trim().min(4, "Enter a referral code.").max(20),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const parsed = schema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the code.", parsed.error.flatten().fieldErrors);
    }
    const ip = clientIp(request) ?? "unknown";
    if (!limiter.check(`referral:${actor.userId}:${ip}`, 5, 60 * 60_000).allowed) {
      return fail(429, "RATE_LIMITED", "Too many tries. Try again later.");
    }
    try {
      await redeemReferralCode({ userId: actor.userId, rawCode: parsed.data.code });
    } catch (error) {
      // Uniform client failure: never reveal which check failed (code
      // enumeration). The internal reason code stays in the server log only.
      if (isAppError(error) && error.status < 500) {
        createLogger(request.headers.get("x-request-id") ?? undefined).warn("referral.redeem_failed", {
          reasonCode: error.code,
        });
        return fail(422, "VALIDATION", "That referral code could not be redeemed.");
      }
      throw error;
    }
    return ok({ redeemed: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
