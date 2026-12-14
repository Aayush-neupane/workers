import { z } from "zod";
import { phoneSchema } from "./auth.ts";

export const inviteSchema = z.object({
  name: z.string().trim().min(2, "Enter the pro's name.").max(80),
  phone: phoneSchema,
  categorySlug: z.string().trim().min(2).max(80),
});

export const acceptInviteSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((value) => value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase())
    .refine((value) => /^[A-Z0-9]{8}$/.test(value), {
      message: "Enter the 8-character invite code.",
    }),
});

/** eSewa/Khalti accounts are Nepali mobiles; bank accounts are 8–25 alphanumerics. */
const MOBILE_ACCOUNT_PATTERN = /^9[678]\d{8}$/;
const BANK_ACCOUNT_PATTERN = /^[A-Za-z0-9]{8,25}$/;

export function isValidPayoutAccountNo(
  method: string | null | undefined,
  accountNo: string,
): boolean {
  const value = accountNo.trim();
  if (method === "ESEWA" || method === "KHALTI") return MOBILE_ACCOUNT_PATTERN.test(value);
  if (method === "BANK") return BANK_ACCOUNT_PATTERN.test(value);
  // Stored method unknown (account-only patch): accept either house format.
  return MOBILE_ACCOUNT_PATTERN.test(value) || BANK_ACCOUNT_PATTERN.test(value);
}

export const workerProfileSchema = z
  .object({
    displayName: z.string().trim().min(2, "Enter the name customers will see.").max(40).optional(),
    payoutMethod: z.enum(["BANK", "ESEWA", "KHALTI"]).optional(),
    payoutAccountName: z.string().trim().min(2).max(80).optional(),
    payoutAccountNo: z.string().trim().max(40).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "Nothing to update." })
  .superRefine((value, ctx) => {
    if (
      value.payoutAccountNo !== undefined &&
      !isValidPayoutAccountNo(value.payoutMethod, value.payoutAccountNo)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["payoutAccountNo"],
        message:
          value.payoutMethod === "BANK"
            ? "Enter the bank account number (8–25 letters or digits)."
            : "Enter the 10-digit mobile number for this payout account.",
      });
    }
  });

export const documentSchema = z.object({
  kind: z.enum(["CITIZENSHIP", "PAN", "TRADE_CERTIFICATE", "PROFILE_PHOTO"]),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  sizeBytes: z.number().int().positive().max(5 * 1024 * 1024),
});

export const documentReviewSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  note: z.string().trim().max(300).optional(),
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
