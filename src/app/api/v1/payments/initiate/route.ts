import { initiatePaymentSchema } from "@/contracts/payments";
import { requireActor } from "@/features/auth/session";
import { initiatePayment } from "@/features/payments/payments";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);

    const limited = limiter.check(
      `payment:${actor.userId}`,
      LIMITS.paymentInitiate.limit,
      LIMITS.paymentInitiate.windowMs,
    );
    if (!limited.allowed) {
      throw new AppError("RATE_LIMITED", "Too many payment attempts. Try again later.", 429);
    }

    const key = request.headers.get("idempotency-key")?.trim() ?? "";
    if (key.length < 8 || key.length > 128) {
      throw new AppError("VALIDATION", "Send an Idempotency-Key header.", 400);
    }

    const parsed = initiatePaymentSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Choose a payment method.", parsed.error.flatten().fieldErrors);
    }

    const payment = await initiatePayment({
      actorUserId: actor.userId,
      bookingId: parsed.data.bookingId,
      method: parsed.data.method,
      idempotencyKey: key,
    });

    return ok({ payment }, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
