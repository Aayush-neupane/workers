import { z } from "zod";

export const initiatePaymentSchema = z.object({
  bookingId: z.string().uuid(),
  method: z.enum(["ESEWA", "KHALTI"]),
});

export const paymentWebhookSchema = z.object({
  reference: z.string().min(3).max(120),
  status: z.enum(["PAID", "FAILED"]),
  amountPaisa: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  /** Provider event-id for idempotency logging; providerRef stays the dedupe key. */
  eventId: z.string().min(1).max(120).optional(),
  /** Optional provider/method/currency/timestamp; validated against the payment row when present. */
  provider: z.string().trim().min(1).max(40).optional(),
  method: z.enum(["ESEWA", "KHALTI"]).optional(),
  currency: z.string().trim().length(3).optional(),
  timestamp: z
    .union([z.string().datetime({ offset: true }), z.number().int().nonnegative()])
    .optional(),
});

export const paymentStatusSchema = z.enum([
  "UNPAID",
  "PENDING_VERIFICATION",
  "PAID",
  "FAILED",
  "PARTIALLY_REFUNDED",
  "REFUNDED",
]);

export const refundSchema = z.object({
  amountPaisa: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  reason: z.string().trim().min(3, "Give a reason.").max(200),
  /** Manual payout evidence (provider txn ref) until Refund gains a status column. */
  paidVia: z.string().trim().min(3, "Give the payout reference.").max(120),
});

export const pushSubscribeSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(16),
    auth: z.string().min(8),
  }),
});

export const pushUnsubscribeSchema = z.object({
  endpoint: z.string().url(),
});

export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;
export type PaymentWebhookInput = z.infer<typeof paymentWebhookSchema>;
export type RefundInput = z.infer<typeof refundSchema>;
