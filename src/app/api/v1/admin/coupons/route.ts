import { couponCreateSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { createCoupon, listCoupons } from "@/features/admin/coupons";
import { parseRupeesToPaisa } from "@/lib/money";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requirePermission("coupons.manage", request);
    return ok({ coupons: await listCoupons() });
  } catch (error) {
    return handleRouteError(error, request);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("coupons.manage", request);
    const parsed = couponCreateSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the coupon.", parsed.error.flatten().fieldErrors);
    }

    let amountPaisa: number;
    try {
      amountPaisa = parseRupeesToPaisa(parsed.data.amountRupees);
    } catch (parseError) {
      return fail(422, "VALIDATION", parseError instanceof Error ? parseError.message : "Check the amount.", {
        amountRupees: ["Enter a whole-rupee amount like 250."],
      });
    }

    const result = await createCoupon({
      code: parsed.data.code,
      amountPaisa,
      maxUses: parsed.data.maxUses,
      expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
      reason: parsed.data.reason,
      actorUserId: actor.userId,
    });
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
