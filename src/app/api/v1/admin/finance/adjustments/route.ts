import { adjustmentSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { recordManualAdjustment } from "@/features/admin/finance";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Structured manual ledger correction (e.g. commission already settled). */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("finance.settle", request);
    const limited = limiter.check(`admin:money:${actor.userId}`, LIMITS.adminApi.limit, LIMITS.adminApi.windowMs);
    if (!limited.allowed) {
      return fail(429, "RATE_LIMITED", "Too many office actions. Try again in a minute.");
    }
    const key = request.headers.get("idempotency-key")?.trim() ?? "";
    if (key && (key.length < 8 || key.length > 128)) {
      return fail(400, "VALIDATION", "Send a valid Idempotency-Key header.");
    }
    const parsed = adjustmentSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the adjustment.", parsed.error.flatten().fieldErrors);
    }
    const result = await recordManualAdjustment({
      bookingId: parsed.data.bookingId,
      amountPaisa: parsed.data.amountPaisa,
      reason: parsed.data.reason,
      actorUserId: actor.userId,
      idempotencyKey: key || undefined,
      actorRoles: actor.roles,
    });
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
