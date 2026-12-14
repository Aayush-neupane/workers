import { refundSchema } from "@/contracts/payments";
import { requirePermission } from "@/features/auth/session";
import { refundPayment } from "@/features/payments/payments";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("refunds.create", request);
    const limited = limiter.check(`admin:money:${actor.userId}`, LIMITS.adminApi.limit, LIMITS.adminApi.windowMs);
    if (!limited.allowed) {
      return fail(429, "RATE_LIMITED", "Too many office actions. Try again in a minute.");
    }
    const { id } = await params;

    const key = request.headers.get("idempotency-key")?.trim() ?? "";
    if (key.length < 8 || key.length > 128) {
      return fail(400, "VALIDATION", "Send an Idempotency-Key header.");
    }

    const parsed = refundSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the refund details.", parsed.error.flatten().fieldErrors);
    }

    const refund = await refundPayment({
      paymentId: id,
      amountPaisa: parsed.data.amountPaisa,
      reason: parsed.data.reason,
      paidVia: parsed.data.paidVia,
      idempotencyKey: key,
      actorUserId: actor.userId,
      actorRoles: actor.roles,
    });

    return ok({ refund }, { status: refund.replayed ? 200 : 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
