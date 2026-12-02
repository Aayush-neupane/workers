import { z } from "zod";
import { phoneSchema } from "@/contracts/auth";

export const inviteSchema = z.object({
  name: z.string().trim().min(2, "Enter the pro's name.").max(80),
  phone: phoneSchema,
  serviceSlug: z.string().trim().min(2).max(80),
});

export const acceptInviteSchema = z.object({
  token: z.string().trim().min(16).max(200),
});

export const workerProfileSchema = z
  .object({
    displayName: z.string().trim().min(2, "Enter the name customers will see.").max(40).optional(),
    payoutMethod: z.enum(["BANK", "ESEWA", "KHALTI"]).optional(),
    payoutAccountName: z.string().trim().min(2).max(80).optional(),
    payoutAccountNo: z.string().trim().min(5).max(40).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "Nothing to update." });

export const documentSchema = z.object({
  kind: z.enum(["CITIZENSHIP", "PAN", "TRADE_CERTIFICATE", "PROFILE_PHOTO"]),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  sizeBytes: z.number().int().positive().max(5 * 1024 * 1024),
});

export const availabilitySchema = z.object({
  rows: z
    .array(
      z.object({
        weekday: z.number().int().min(0).max(6),
        startMinute: z.number().int().min(0).max(1440),
        endMinute: z.number().int().min(0).max(1440),
      }),
    )
    .max(7)
    .refine(
      (rows) =>
        new Set(rows.map((row) => row.weekday)).size === rows.length &&
        rows.every((row) => row.startMinute < row.endMinute),
      { message: "Each day needs one valid time range." },
    ),
});

export const verifyDecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  note: z.string().trim().max(300).optional(),
});

export type WorkerProfileInput = z.infer<typeof workerProfileSchema>;
