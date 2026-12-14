import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import type { PaymentWebhookInput } from "@/contracts/payments";
import { parsePaymentWebhook, verifyWebhookSignature } from "./webhook";

export type InitiatedPayment = {
  providerRef: string;
  redirectUrl: string | null;
};

export interface PaymentDriver {
  readonly name: string;
  initiate(input: {
    bookingNo: string;
    method: "ESEWA" | "KHALTI";
    amountPaisa: number;
  }): Promise<InitiatedPayment>;
  verifyWebhook(rawBody: string, signature: string | null): PaymentWebhookInput;
}

/**
 * Provider-neutral signed checkout. The hosted checkout signs its callback
 * with PAYMENT_WEBHOOK_SECRET; this keeps the core testable without sandbox
 * credentials. eSewa/Khalti adapters plug into the same interface in M7.
 */
class HmacPaymentDriver implements PaymentDriver {
  readonly name = "hmac";
  private readonly secret: string;
  private readonly checkoutUrl: string | null;

  constructor(secret: string, checkoutUrl: string | null) {
    this.secret = secret;
    this.checkoutUrl = checkoutUrl;
  }

  async initiate(input: {
    bookingNo: string;
    method: "ESEWA" | "KHALTI";
    amountPaisa: number;
  }): Promise<InitiatedPayment> {
    const providerRef = `sd_${randomUUID()}`;
    if (!this.checkoutUrl) return { providerRef, redirectUrl: null };

    const url = new URL(this.checkoutUrl);
    url.searchParams.set("reference", providerRef);
    url.searchParams.set("amountPaisa", String(input.amountPaisa));
    url.searchParams.set("booking", input.bookingNo);
    url.searchParams.set("method", input.method);
    return { providerRef, redirectUrl: url.toString() };
  }

  verifyWebhook(rawBody: string, signature: string | null): PaymentWebhookInput {
    verifyWebhookSignature(rawBody, signature, this.secret);
    return parsePaymentWebhook(rawBody);
  }
}

class DisabledPaymentDriver implements PaymentDriver {
  readonly name = "disabled";

  async initiate(): Promise<InitiatedPayment> {
    throw new AppError("CONFLICT", "Live payment driver not configured (set PAYMENT_DRIVER=hmac for test or wire eSewa/Khalti).", 503);
  }

  verifyWebhook(): PaymentWebhookInput {
    throw new AppError("CONFLICT", "Live payment driver not configured (webhook has no live adapter).", 503);
  }
}

export function getPaymentDriver(): PaymentDriver {
  const env = getEnv();
  if (env.PAYMENT_DRIVER === "hmac") {
    if (!env.PAYMENT_WEBHOOK_SECRET) {
      throw new AppError("INTERNAL", "Payment webhook secret is not configured.", 500);
    }
    return new HmacPaymentDriver(
      env.PAYMENT_WEBHOOK_SECRET,
      env.PAYMENT_CHECKOUT_URL || null,
    );
  }
  return new DisabledPaymentDriver();
}

export function signPaymentWebhook(rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}
