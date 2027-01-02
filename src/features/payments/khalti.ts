import { AppError } from "../../lib/errors.ts";

/** Khalti ePayment (KPG-2): server initiates, customer pays, server confirms by pidx. */
export const KHALTI_URLS = {
  sandbox: "https://dev.khalti.com/api/v2",
  live: "https://khalti.com/api/v2",
} as const;

export const KHALTI_MIN_PAISA = 1000;

export function khaltiInitiateBody(input: {
  returnUrl: string;
  websiteUrl: string;
  amountPaisa: number;
  purchaseOrderId: string;
  purchaseOrderName: string;
}): Record<string, unknown> {
  if (!Number.isSafeInteger(input.amountPaisa) || input.amountPaisa < KHALTI_MIN_PAISA) {
    throw new AppError("VALIDATION", "Khalti payments start at Rs 10.", 422, {
      amountPaisa: ["Khalti payments start at Rs 10."],
    });
  }
  return {
    return_url: input.returnUrl,
    website_url: input.websiteUrl,
    amount: input.amountPaisa,
    purchase_order_id: input.purchaseOrderId,
    purchase_order_name: input.purchaseOrderName,
  };
}

export function khaltiOutcome(status: string): "PAID" | "FAILED" | "PENDING" {
  if (status === "Completed") return "PAID";
  if (status === "Expired" || status === "User canceled") return "FAILED";
  return "PENDING";
}
