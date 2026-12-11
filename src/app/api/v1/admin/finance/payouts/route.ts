import { payoutSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { createMonthlyPayout } from "@/features/admin/finance";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Records the external payout for a pro's open monthly-company jobs. */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("finance.settle", request);
    const parsed = payoutSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the payout.", parsed.error.flatten().fieldErrors);
    }
    const result = await createMonthlyPayout({
      workerId: parsed.data.workerId,
      note: parsed.data.note,
      actorUserId: actor.userId,
    });
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
