import { z } from "zod";
import { phoneSchema } from "@/contracts/auth";

const reason = z.string().trim().min(5, "Give a reason of at least 5 characters.").max(300);
const slug = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens.");

export const adminCancelSchema = z.object({ reason });

export const overrideCompleteSchema = z.object({ reason });

export const suspendWorkerSchema = z.object({
  suspend: z.boolean(),
  reason,
});

export const settlementSchema = z.object({
  workerId: z.string().uuid("Choose a pro."),
  amountPaisa: z.number().int().positive("Enter an amount above zero."),
  note: z.string().trim().min(5, "Add a settlement note.").max(300),
});

export const supportTicketSchema = z.object({
  subject: z.string().trim().min(4, "Add a subject.").max(120),
  message: z.string().trim().min(4, "Tell us what happened.").max(2000),
  bookingId: z.string().uuid().optional(),
});

export const staffUpdateSchema = z.object({
  userId: z.string().uuid("Choose an account."),
  roles: z
    .array(z.enum(["SUPPORT", "VERIFICATION", "ADMIN", "SUPERADMIN"]))
    .max(4, "Too many roles."),
});

export const staffCreateSchema = z.object({
  phone: phoneSchema,
  name: z.string().trim().max(80).default(""),
  role: z.enum(["SUPPORT", "VERIFICATION", "ADMIN", "SUPERADMIN"]),
});

export const staffStatusSchema = z.object({
  action: z.enum(["suspend", "restore", "remove"]),
  reason: z.string().trim().min(5, "Give a reason of at least 5 characters.").max(300),
});

export const supportReplySchema = z.object({
  body: z.string().trim().min(1, "Write a reply.").max(2000),
  attachmentKey: z.string().max(300).optional(),
});

export const supportResolveSchema = z.object({
  note: z.string().trim().min(5, "Add a resolution note.").max(300),
});

const companyBase = z.object({
  name: z.string().trim().min(2, "Name the company.").max(120),
  panVat: z.string().trim().max(20).optional(),
  contactName: z.string().trim().min(2, "Add a contact name.").max(80),
  contactPhone: phoneSchema,
  contactEmail: z.union([z.string().trim().email(), z.literal("")]).optional(),
  addressText: z.string().trim().max(200).default(""),
  billingMode: z.enum(["CASH", "MONTHLY"]).default("CASH"),
  paymentTermDays: z.number().int().min(0).max(90).default(7),
});

export const companyCreateSchema = companyBase;

export const companyUpdateSchema = companyBase
  .partial()
  .extend({ isActive: z.boolean().optional() })
  .refine((value) => Object.keys(value).length > 0, { message: "Nothing to update." });

export const companyMemberSchema = z.object({
  phone: phoneSchema,
  role: z.enum(["OWNER", "MEMBER"]).default("MEMBER"),
});

export const companyMemberRemoveSchema = z.object({ userId: z.string().uuid() });

export const companyInvoiceSchema = z.object({
  periodStart: z.string().datetime({ offset: true }),
  periodEnd: z.string().datetime({ offset: true }),
  note: z.string().trim().max(300).optional(),
});

export const companyInvoiceStatusSchema = z.object({
  invoiceId: z.string().uuid(),
  action: z.enum(["send", "pay", "void"]),
});

/** Monthly company payout to a pro; the office pays externally. */
export const payoutSchema = z.object({
  workerId: z.string().uuid(),
  note: z.string().trim().min(5, "Add a payout note.").max(200),
  /** Partial payout: settle only these ledger rows. Default = all open rows. */
  ledgerIds: z.array(z.string().uuid()).min(1).max(500).optional(),
});

/** Structured manual ledger correction for cases the refund flow blocks. */
export const adjustmentSchema = z.object({
  bookingId: z.string().uuid(),
  amountPaisa: z.number().int().refine((value) => value !== 0, "Give a non-zero amount."),
  reason: z.string().trim().min(5, "Give a reason.").max(200),
});

export const categoryCreateSchema = z.object({
  slug,
  name: z.string().trim().min(2).max(60),
  nameNe: z.string().trim().max(60).optional(),
  summary: z.string().trim().min(2).max(240),
  commissionBps: z.number().int().min(0).max(5000).nullable().optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});

export const categoryUpdateSchema = categoryCreateSchema
  .omit({ slug: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: "Nothing to update." });

const stringList = z.array(z.string().trim().min(1).max(160)).max(20);

export const serviceCreateSchema = z.object({
  slug,
  categoryId: z.string().uuid("Choose a category."),
  name: z.string().trim().min(2).max(80),
  nameNe: z.string().trim().max(80).optional(),
  summary: z.string().trim().min(2).max(240),
  description: z.string().trim().min(2).max(4000),
  pricingModel: z.enum(["FIXED", "STARTING", "HOURLY", "INSPECTION_QUOTE", "CUSTOM_QUOTE"]),
  basePricePaisa: z.number().int().min(0).max(100_000_000),
  durationMinutes: z.number().int().min(15).max(480),
  inclusions: stringList.optional(),
  exclusions: stringList.optional(),
  requiredItems: stringList.optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});

export const serviceUpdateSchema = serviceCreateSchema
  .omit({ slug: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: "Nothing to update." });

const featureFlagsSchema = z.object({
  quotes: z.boolean(),
  rewards: z.boolean(),
  assistant: z.boolean(),
  online_payments: z.boolean(),
  push: z.boolean(),
});

export const couponCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((value) => value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase())
    .refine((value) => /^[A-Z0-9]{4,12}$/.test(value), {
      message: "Codes are 4–12 letters and numbers.",
    }),
  amountRupees: z.string().trim().min(1, "Enter an amount."),
  maxUses: z.number().int().min(1).max(10_000).default(100),
  expiresAt: z.string().datetime({ offset: true }).optional(),
  reason,
});

export const couponDeactivateSchema = z.object({ reason });

export const broadcastSchema = z.object({
  audience: z.enum(["customers", "pros", "everyone"]),
  title: z.string().trim().min(3, "Add a title.").max(80),
  body: z.string().trim().min(3, "Write the message.").max(400),
  href: z
    .string()
    .trim()
    .max(200)
    .refine((value) => value === "" || (value.startsWith("/") && !value.startsWith("//")), {
      message: "Use an in-app path such as /bookings.",
    })
    .default(""),
});

export const settingsUpdateSchema = z
  .object({
    commissionBps: z.number().int().min(0).max(5000).optional(),
    quoteThresholdPaisa: z.number().int().min(0).max(100_000_000).optional(),
    featureFlags: featureFlagsSchema.optional(),
    coverage: z
      .object({
        name: z.string().trim().min(2, "Name the city.").max(80),
        wards: z.array(z.number().int().min(1).max(99)).min(1, "Pick at least one ward.").max(99),
      })
      .optional(),
    reason,
  })
  .refine(
    (value) =>
      value.commissionBps !== undefined ||
      value.quoteThresholdPaisa !== undefined ||
      value.featureFlags !== undefined ||
      value.coverage !== undefined,
    { message: "Nothing to update." },
  );

export type CategoryCreateInput = z.infer<typeof categoryCreateSchema>;
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;
export type ServiceCreateInput = z.infer<typeof serviceCreateSchema>;
export type ServiceUpdateInput = z.infer<typeof serviceUpdateSchema>;
export type SettingsUpdateInput = z.infer<typeof settingsUpdateSchema>;
export type CompanyCreateInput = z.infer<typeof companyCreateSchema>;
export type CompanyUpdateInput = z.infer<typeof companyUpdateSchema>;
export type CompanyMemberInput = z.infer<typeof companyMemberSchema>;
export type CompanyInvoiceInput = z.infer<typeof companyInvoiceSchema>;
