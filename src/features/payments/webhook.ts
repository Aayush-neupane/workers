import { createHmac, timingSafeEqual } from "node:crypto";
import { paymentWebhookSchema, type PaymentWebhookInput } from "../../contracts/payments.ts";
import { AppError } from "../../lib/errors.ts";

/** Signature check for provider callbacks. Kept pure so it can be unit tested. */
export function verifyWebhookSignature(
  rawBody: string,
  signature: string | null,
  secret: string,
): void {
  if (!signature) throw new AppError("UNAUTHORIZED", "Missing payment signature.", 401);

  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const received = Buffer.from(signature, "hex");
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    throw new AppError("UNAUTHORIZED", "Invalid payment signature.", 401);
  }
}

/** Canonical `key=value&…` (sorted keys) signed for checkout query params. */
export function canonicalCheckoutParams(params: Record<string, string>): string {
  return Object.entries(params)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
}

export function signCheckoutParams(params: Record<string, string>, secret: string): string {
  return createHmac("sha256", secret).update(canonicalCheckoutParams(params)).digest("hex");
}

export function parsePaymentWebhook(rawBody: string): PaymentWebhookInput {
  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    throw new AppError("VALIDATION", "Send valid payment JSON.", 400);
  }

  const parsed = paymentWebhookSchema.safeParse(body);
  if (!parsed.success) {
    throw new AppError("VALIDATION", "Invalid payment event.", 422);
  }
  return parsed.data;
}
