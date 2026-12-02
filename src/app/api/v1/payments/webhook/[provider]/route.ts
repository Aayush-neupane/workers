import { confirmPayment } from "@/features/payments/payments";
import { getPaymentDriver } from "@/features/payments/provider";
import { clientIp, handleRouteError, ok } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ provider: string }> };

/** Provider callback. Signature is the proof; the redirect never marks paid. */
export async function POST(request: Request, { params }: Params) {
  try {
    const { provider } = await params;
    if (provider !== "hmac") {
      throw new AppError("NOT_FOUND", "Unknown payment provider.", 404);
    }

    const ip = clientIp(request) ?? "unknown";
    const limited = limiter.check(`webhook:${ip}`, LIMITS.webhook.limit, LIMITS.webhook.windowMs);
    if (!limited.allowed) {
      throw new AppError("RATE_LIMITED", "Too many callbacks.", 429);
    }

    const rawBody = await request.text();
    const event = getPaymentDriver().verifyWebhook(
      rawBody,
      request.headers.get("x-payment-signature"),
    );
    const result = await confirmPayment(event);

    return ok({ received: true, alreadyPaid: result.alreadyPaid });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
