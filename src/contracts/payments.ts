import { z } from "zod";

export const initiatePaymentSchema = z.object({
  bookingId: z.string().uuid(),
  method: z.enum(["ESEWA", "KHALTI"]),
});

export const paymentWebhookSchema = z.object({
  reference: z.string().min(3).max(120),
  status: z.enum(["PAID", "FAILED"]),
  amountPaisa: z.number().int().positive(),
  /** Provider event-id for idempotency logging; providerRef stays the dedupe key. */
  eventId: z.string().min(1).max(120).optional(),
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
  amountPaisa: z.number().int().positive(),
  reason: z.string().trim().min(3, "Give a reason.").max(200),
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
