import { couponDeactivateSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { deactivateCoupon } from "@/features/admin/coupons";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("coupons.manage", request);
    const { id } = await params;
    const parsed = couponDeactivateSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Give a reason.", parsed.error.flatten().fieldErrors);
    }
    const result = await deactivateCoupon({
      couponId: id,
      reason: parsed.data.reason,
      actorUserId: actor.userId,
    });
    return ok({ deactivated: !result.alreadyInactive, alreadyInactive: result.alreadyInactive });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
