import { z } from "zod";

export const createBookingSchema = z.object({
  serviceSlug: z.string().trim().min(2).max(80),
  addressId: z.string().uuid("Choose a saved address."),
  /** ISO instant that must sit on a published two-hour window. */
  slotStart: z.string().datetime({ offset: true }),
  customerNote: z.string().trim().max(300).optional(),
  paymentMethod: z.enum(["CASH", "ESEWA", "KHALTI"]).default("CASH"),
});

export const cancelBookingSchema = z.object({
  reason: z.string().trim().min(3, "Tell us why.").max(200),
});

export const workerStatusSchema = z.object({
  action: z.enum(["en_route", "start", "finish"]),
});

export const declineOfferSchema = z.object({
  reason: z.string().trim().min(3, "Tell us why.").max(200),
});

export const completeJobSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code."),
});

export const assignBookingSchema = z.object({
  workerId: z.string().uuid("Choose a worker."),
  note: z.string().trim().max(200).optional(),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
