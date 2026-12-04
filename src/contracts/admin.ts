import { z } from "zod";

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

export const supportReplySchema = z.object({
  body: z.string().trim().min(1, "Write a reply.").max(2000),
  attachmentKey: z.string().max(300).optional(),
});

export const supportResolveSchema = z.object({
  note: z.string().trim().min(5, "Add a resolution note.").max(300),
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

export const settingsUpdateSchema = z
  .object({
    commissionBps: z.number().int().min(0).max(5000).optional(),
    quoteThresholdPaisa: z.number().int().min(0).max(100_000_000).optional(),
    featureFlags: featureFlagsSchema.optional(),
    reason,
  })
  .refine(
    (value) =>
      value.commissionBps !== undefined ||
      value.quoteThresholdPaisa !== undefined ||
      value.featureFlags !== undefined,
    { message: "Nothing to update." },
  );

export type CategoryCreateInput = z.infer<typeof categoryCreateSchema>;
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;
export type ServiceCreateInput = z.infer<typeof serviceCreateSchema>;
export type ServiceUpdateInput = z.infer<typeof serviceUpdateSchema>;
export type SettingsUpdateInput = z.infer<typeof settingsUpdateSchema>;
