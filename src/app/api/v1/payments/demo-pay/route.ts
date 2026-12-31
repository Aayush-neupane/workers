import { randomUUID } from "node:crypto";
import { z } from "zod";
import { confirmPayment } from "@/features/payments/payments";
import { verifyCheckoutParams } from "@/features/payments/webhook";
import { clientIp, handleRouteError, ok, readJson } from "@/lib/api";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const checkoutSchema = z.object({
  reference: z.string().min(3).max(120),
  amountPaisa: z.string().regex(/^\d+$/),
  booking: z.string().min(1).max(60),
  method: z.enum(["ESEWA", "KHALTI"]),
  signature: z.string().regex(/^[0-9a-f]{64}$/i),
});

/**
 * Demo gateway callback for the signed HMAC checkout. The checkout link is
 * HMAC-signed by the server; this endpoint confirms that payment through the
 * same confirmPayment path as a real provider webhook.
 */
export async function POST(request: Request) {
  try {
    const env = getEnv();
    if (env.PAYMENT_DRIVER !== "hmac" || !env.PAYMENT_WEBHOOK_SECRET) {
      throw new AppError("NOT_FOUND", "Demo checkout is not enabled.", 404);
    }

    const ip = clientIp(request) ?? "unknown";
    const limited = limiter.check(`demo-pay:${ip}`, LIMITS.webhook.limit, LIMITS.webhook.windowMs);
    if (!limited.allowed) {
      throw new AppError("RATE_LIMITED", "Too many attempts. Try again shortly.", 429);
    }

    const parsed = checkoutSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      throw new AppError("VALIDATION", "Invalid checkout request.", 422);
    }
    const checkout = parsed.data;
    verifyCheckoutParams(
      {
        reference: checkout.reference,
        amountPaisa: checkout.amountPaisa,
        booking: checkout.booking,
        method: checkout.method,
        signature: checkout.signature,
      },
      env.PAYMENT_WEBHOOK_SECRET,
    );

    const amountPaisa = Number(checkout.amountPaisa);
    if (!Number.isSafeInteger(amountPaisa) || amountPaisa <= 0) {
      throw new AppError("VALIDATION", "Invalid checkout amount.", 422);
    }

    const result = await confirmPayment({
      reference: checkout.reference,
      status: "PAID",
      amountPaisa,
      eventId: `demo_${randomUUID()}`,
      provider: "hmac",
      method: checkout.method,
      currency: "NPR",
    });
    return ok({ bookingId: result.bookingId, alreadyPaid: result.alreadyPaid });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
