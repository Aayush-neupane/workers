import { z } from "zod";

export const phoneSchema = z
  .string()
  .trim()
  // Canonical form is the 10-digit local number: a leading country code
  // (13 digits total) is stripped, anything else must already be 10 digits.
  .transform((value) => {
    const digits = value.replace(/[^\d]/g, "");
    return digits.length === 13 && digits.startsWith("977") ? digits.slice(3) : digits;
  })
  .refine((digits) => /^9[6-8]\d{8}$/.test(digits), {
    message: "Enter a 10-digit Nepali mobile number.",
  });

export const otpRequestSchema = z.object({
  phone: phoneSchema,
  purpose: z.enum(["LOGIN", "WORKER_INVITE", "PHONE_CHANGE"]).optional(),
});

export const otpVerifySchema = z.object({
  phone: phoneSchema,
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code."),
  // Optional for backwards compatibility: omitted means LOGIN, as before.
  purpose: z.enum(["LOGIN", "WORKER_INVITE", "PHONE_CHANGE"]).optional(),
  // Explicit Log in / Sign up mode from the entry screen. Omitted = auto
  // (create the account on first code, sign in afterwards).
  intent: z.enum(["login", "signup"]).optional(),
  channel: z.enum(["web", "mobile"]).default("web"),
});

export const profileUpdateSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your name.").max(80).optional(),
    email: z.string().trim().email("Enter a valid email.").max(160).optional(),
  })
  .refine((value) => value.name !== undefined || value.email !== undefined, {
    message: "Nothing to update.",
  });

export const wardSchema = z
  .number()
  .int("Ward must be a whole number.")
  .min(1, "Enter a ward number.")
  // Hard cap aligns with Damak coverage (max ward 10); the server also
  // checks the ward against settings-served coverage.
  .max(10, "Enter a ward number.");

export const addressSchema = z.object({
  label: z.string().trim().min(2, "Give this address a name.").max(40),
  contactName: z.string().trim().min(2, "Enter a contact name.").max(80),
  contactPhone: phoneSchema,
  ward: wardSchema,
  street: z.string().trim().min(3, "Enter the street or tole.").max(120),
  landmark: z.string().trim().max(120).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  isDefault: z.boolean().optional(),
});

export const addressUpdateSchema = addressSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: "Nothing to update." },
);

export const consentSchema = z.object({
  kind: z.enum(["TERMS", "PRIVACY", "MARKETING"]),
  version: z.string().trim().min(1).max(20),
  granted: z.boolean(),
});

export const mfaConfirmSchema = z.object({
  token: z.string().regex(/^\d{6}$/, "Enter the 6-digit code."),
});

export const mfaChallengeSchema = mfaConfirmSchema.extend({
  ticket: z.string().max(2000).optional(),
  channel: z.enum(["web", "mobile"]).default("web"),
});

export type AddressInput = z.infer<typeof addressSchema>;
