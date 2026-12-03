import { z } from "zod";
import { requireActor } from "@/features/auth/session";
import { redeemReferralCode } from "@/features/rewards/rewards";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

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
    await redeemReferralCode({ userId: actor.userId, rawCode: parsed.data.code });
    return ok({ redeemed: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
