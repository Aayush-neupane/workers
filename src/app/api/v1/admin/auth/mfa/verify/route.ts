import { mfaConfirmSchema } from "@/contracts/auth";
import { confirmMfa } from "@/features/auth/mfa";
import { requireRole } from "@/features/auth/session";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireRole("ADMIN", request);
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
