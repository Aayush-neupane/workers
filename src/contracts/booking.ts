import { z } from "zod";

export const createBookingSchema = z.object({
  serviceSlug: z.string().trim().min(2).max(80),
  addressId: z.string().uuid("Choose a saved address."),
  /** Optional saved pro the customer asked for; they get the first offer. */
  requestedWorkerId: z.string().uuid("Choose a saved pro.").optional(),
  /** Optional company account this job is billed to. */
  companyId: z.string().uuid("Choose a company.").optional(),
  /** Optional festival coupon code. */
  couponCode: z
    .string()
    .trim()
    .transform((value) => value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase())
    .refine((value) => value === "" || /^[A-Z0-9]{4,12}$/.test(value), {
      message: "Check the coupon code.",
    })
    .optional(),
  /** ISO instant that must sit on a published two-hour window. */
  slotStart: z.string().datetime({ offset: true }),
  /** Same-day dispatch adds a 25% surcharge and is only for today's slots. */
  urgency: z.enum(["STANDARD", "SAME_DAY"]).default("STANDARD"),
  customerNote: z.string().trim().max(300).optional(),
  paymentMethod: z.enum(["CASH", "ESEWA", "KHALTI"]).default("CASH"),
  useRewards: z.boolean().default(false),
});

export const cancelBookingSchema = z.object({
  reason: z.string().trim().min(3, "Tell us why.").max(200),
});

export const reportProblemSchema = z.object({
  subject: z.string().trim().min(4, "Add a subject.").max(120),
  message: z.string().trim().min(4, "Tell us what happened.").max(2000),
});

export const workerStatusSchema = z.object({
  action: z.enum(["en_route", "start", "finish"]),
});

export const rescheduleRequestSchema = z.object({
  slotStart: z.string().datetime({ offset: true }),
  reason: z.string().trim().min(3, "Tell us why.").max(200),
});

export const rescheduleDecisionSchema = z.object({
  requestId: z.string().uuid(),
  action: z.enum(["approve", "reject"]),
  note: z.string().trim().max(200).optional(),
});

export type RescheduleRequestInput = z.infer<typeof rescheduleRequestSchema>;
export type RescheduleDecisionInput = z.infer<typeof rescheduleDecisionSchema>;

export const declineOfferSchema = z.object({
  reason: z.string().trim().min(3, "Tell us why.").max(200),
});

export const completeJobSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code."),
});

export const bookingPhotoSchema = z.object({
  kind: z.enum(["BEFORE", "AFTER"]),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  sizeBytes: z.number().int().positive().max(5 * 1024 * 1024),
});

export const chatMessageSchema = z.object({
  body: z.string().trim().min(1, "Write a message.").max(500, "Keep it under 500 characters."),
});

export const draftBeaconSchema = z.object({
  serviceSlug: z.string().trim().min(2).max(80),
  /** ISO instant on the published two-hour grid. */
  slotStart: z.string().datetime({ offset: true }),
});

export const seriesCreateSchema = z.object({
  bookingId: z.string().uuid("Choose a booking to repeat."),
  /** 1, 2 or 4 weeks between visits. */
  intervalWeeks: z.union([z.literal(1), z.literal(2), z.literal(4)]).default(1),
});

export const partRequestSchema = z.object({
  name: z.string().trim().min(2, "Name the part.").max(80),
  amountPaisa: z.number().int().positive("Enter a price above zero.").max(10_000_000),
});

export const partDecisionSchema = z.object({
  partId: z.string().uuid(),
  action: z.enum(["approve", "decline"]),
});

export const assignBookingSchema = z.object({
  workerId: z.string().uuid("Choose a worker."),
  note: z.string().trim().max(200).optional(),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
