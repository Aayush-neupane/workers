import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { appOrigin } from "@/lib/api";
import type { PaymentWebhookInput } from "@/contracts/payments";
import { parsePaymentWebhook, signCheckoutParams, verifyWebhookSignature } from "./webhook";
import { ESEWA_URLS, esewaPaisa, esewaStatusUrl, parseEsewaReturn } from "./esewa";
import { KHALTI_URLS, khaltiInitiateBody, khaltiOutcome } from "./khalti";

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
    /** Server-generated ref already persisted on the payment row. */
    providerRef?: string;
  }): Promise<InitiatedPayment>;
  verifyWebhook(rawBody: string, signature: string | null): PaymentWebhookInput;
  /** Browser return from a hosted checkout. Null means nothing is confirmed yet. */
  verifyReturn(input: { method: "ESEWA" | "KHALTI"; query: URLSearchParams }): Promise<PaymentWebhookInput | null>;
}

/**
 * Provider-neutral signed checkout. The hosted checkout signs its callback
 * with PAYMENT_WEBHOOK_SECRET; this keeps the core testable without sandbox
 * credentials.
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
    providerRef?: string;
  }): Promise<InitiatedPayment> {
    const providerRef = input.providerRef ?? `sd_${randomUUID()}`;
    if (!this.checkoutUrl) return { providerRef, redirectUrl: null };

    const params = {
      reference: providerRef,
      amountPaisa: String(input.amountPaisa),
      booking: input.bookingNo,
      method: input.method,
    };
    const url = new URL(this.checkoutUrl);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    // Signed so checkout params cannot be tampered with in the browser.
    url.searchParams.set("signature", signCheckoutParams(params, this.secret));
    return { providerRef, redirectUrl: url.toString() };
  }

  verifyWebhook(rawBody: string, signature: string | null): PaymentWebhookInput {
    verifyWebhookSignature(rawBody, signature, this.secret);
    return parsePaymentWebhook(rawBody);
  }

  async verifyReturn(): Promise<PaymentWebhookInput | null> {
    throw new AppError("NOT_FOUND", "Unknown payment return.", 404);
  }
}

class DisabledPaymentDriver implements PaymentDriver {
  readonly name = "disabled";

  async initiate(): Promise<InitiatedPayment> {
    throw new AppError("CONFLICT", "Live payment driver not configured (set PAYMENT_DRIVER=hmac for test or live for eSewa/Khalti).", 503);
  }

  verifyWebhook(): PaymentWebhookInput {
    throw new AppError("CONFLICT", "Live payment driver not configured (webhook has no live adapter).", 503);
  }

  async verifyReturn(): Promise<PaymentWebhookInput | null> {
    throw new AppError("CONFLICT", "Live payment driver not configured.", 503);
  }
}

export function esewaSettings(): { productCode: string; secret: string; urls: { form: string; status: string } } {
  const env = getEnv();
  const productCode = env.ESEWA_PRODUCT_CODE?.trim();
  const secret = env.ESEWA_SECRET_KEY?.trim();
  if (!productCode || !secret) {
    throw new AppError("CONFLICT", "eSewa is not configured yet.", 503);
  }
  return { productCode, secret, urls: ESEWA_URLS[env.ESEWA_ENV ?? "sandbox"] };
}

function khaltiSettings(): { secret: string; base: string } {
  const env = getEnv();
  const secret = env.KHALTI_SECRET_KEY?.trim();
  if (!secret) throw new AppError("CONFLICT", "Khalti is not configured yet.", 503);
  return { secret, base: KHALTI_URLS[env.KHALTI_ENV ?? "sandbox"] };
}

async function providerJson(url: string, init: RequestInit): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new AppError("CONFLICT", "The payment provider did not respond. Try again.", 502);
  }
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    // Provider bodies can echo customer details; keep only the status.
    throw new AppError("CONFLICT", "The payment provider did not accept that request.", 502);
  }
  return data;
}

/**
 * Hosted eSewa and Khalti checkout. eSewa: the browser posts a signed form and
 * returns with a signed `data` payload, confirmed by the status API. Khalti:
 * the server starts a payment (pidx) and confirms it by lookup. Money is only
 * marked paid through confirmPayment with the amount the provider reports.
 */
class LivePaymentDriver implements PaymentDriver {
  readonly name = "live";

  async initiate(input: {
    bookingNo: string;
    method: "ESEWA" | "KHALTI";
    amountPaisa: number;
    providerRef?: string;
  }): Promise<InitiatedPayment> {
    const providerRef = input.providerRef ?? `sd_${randomUUID()}`;
    const origin = appOrigin();

    if (input.method === "ESEWA") {
      // eSewa transaction ids allow letters, digits and hyphens only.
      const ref = providerRef.replace(/_/g, "-");
      esewaSettings();
      return { providerRef: ref, redirectUrl: `/payments/esewa/${ref}` };
    }

    const khalti = khaltiSettings();
    const data = await providerJson(`${khalti.base}/epayment/initiate/`, {
      method: "POST",
      headers: { authorization: `Key ${khalti.secret}`, "content-type": "application/json" },
      body: JSON.stringify(
        khaltiInitiateBody({
          returnUrl: `${origin}/api/v1/payments/return/khalti`,
          websiteUrl: origin,
          amountPaisa: input.amountPaisa,
          purchaseOrderId: providerRef,
          purchaseOrderName: `Sajilo DMK booking ${input.bookingNo}`,
        }),
      ),
    });
    if (typeof data.pidx !== "string" || typeof data.payment_url !== "string") {
      throw new AppError("CONFLICT", "The payment provider did not start the payment.", 502);
    }
    return { providerRef: data.pidx, redirectUrl: data.payment_url };
  }

  verifyWebhook(): PaymentWebhookInput {
    throw new AppError("NOT_FOUND", "Unknown payment provider.", 404);
  }

  async verifyReturn(input: { method: "ESEWA" | "KHALTI"; query: URLSearchParams }): Promise<PaymentWebhookInput | null> {
    if (input.method === "ESEWA") {
      const settings = esewaSettings();
      const data = input.query.get("data");
      if (!data) throw new AppError("VALIDATION", "eSewa did not return a payment.", 400);
      const signed = parseEsewaReturn(data, settings.secret);
      const status = await providerJson(
        esewaStatusUrl(settings.urls.status, {
          productCode: settings.productCode,
          amountPaisa: esewaPaisa(signed.totalAmount),
          transactionUuid: signed.transactionUuid,
        }),
        { method: "GET" },
      );
      if (status.status !== "COMPLETE") return null;
      return {
        reference: signed.transactionUuid,
        status: "PAID",
        amountPaisa: esewaPaisa(signed.totalAmount),
        provider: "esewa",
        method: "ESEWA",
        currency: "NPR",
      };
    }

    const khalti = khaltiSettings();
    const pidx = input.query.get("pidx");
    if (!pidx) throw new AppError("VALIDATION", "Khalti did not return a payment.", 400);
    const lookup = await providerJson(`${khalti.base}/epayment/lookup/`, {
      method: "POST",
      headers: { authorization: `Key ${khalti.secret}`, "content-type": "application/json" },
      body: JSON.stringify({ pidx }),
    });
    if (khaltiOutcome(String(lookup.status)) !== "PAID") return null;
    const amountPaisa = Number(lookup.total_amount);
    if (!Number.isSafeInteger(amountPaisa) || amountPaisa <= 0) {
      throw new AppError("CONFLICT", "The payment provider sent an amount we cannot read.", 502);
    }
    return {
      reference: pidx,
      status: "PAID",
      amountPaisa,
      provider: "khalti",
      method: "KHALTI",
      currency: "NPR",
    };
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
  if (env.PAYMENT_DRIVER === "live") return new LivePaymentDriver();
  return new DisabledPaymentDriver();
}

export function signPaymentWebhook(rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}
