import { confirmPayment } from "@/features/payments/payments";
import { getPaymentDriver } from "@/features/payments/provider";
import { clientIp, handleRouteError, ok } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ provider: string }> };

const MAX_WEBHOOK_BYTES = 64 * 1024;

/** Reads the body with a hard cap, aborting as soon as it is exceeded. */
async function readCappedBody(request: Request): Promise<string> {
  const declared = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > MAX_WEBHOOK_BYTES) {
    throw new AppError("VALIDATION", "Payment payload too large.", 413);
  }
  if (!request.body) {
    throw new AppError("VALIDATION", "Send a payment event body.", 400);
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_WEBHOOK_BYTES) {
      await reader.cancel();
      throw new AppError("VALIDATION", "Payment payload too large.", 413);
    }
    chunks.push(value);
  }
  const buffer = new Uint8Array(total);
  let position = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, position);
    position += chunk.byteLength;
  }
  return new TextDecoder().decode(buffer);
}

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

    const rawBody = await readCappedBody(request);
    // Signature verifies over the raw body before anything is parsed.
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
