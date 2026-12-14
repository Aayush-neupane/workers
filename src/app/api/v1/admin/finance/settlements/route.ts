import { settlementSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { createSettlement } from "@/features/admin/finance";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("finance.settle", request);
    const limited = limiter.check(`admin:money:${actor.userId}`, LIMITS.adminApi.limit, LIMITS.adminApi.windowMs);
    if (!limited.allowed) {
      return fail(429, "RATE_LIMITED", "Too many office actions. Try again in a minute.");
    }

    const key = request.headers.get("idempotency-key")?.trim() ?? "";
    if (key.length < 8 || key.length > 128) {
      return fail(400, "VALIDATION", "Send an Idempotency-Key header.");
    }

    const parsed = settlementSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the settlement.", parsed.error.flatten().fieldErrors);
    }

    const settlement = await createSettlement({
      workerId: parsed.data.workerId,
      amountPaisa: parsed.data.amountPaisa,
      note: parsed.data.note,
      actorUserId: actor.userId,
      idempotencyKey: key,
      actorRoles: actor.roles,
    });

    return ok(settlement, { status: settlement.replayed ? 200 : 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
