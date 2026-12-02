import { z } from "zod";

/** Shared API contract for catalog reads. Web and future apps use the same shape. */

export const pricingModelSchema = z.enum([
  "FIXED",
  "STARTING",
  "HOURLY",
  "INSPECTION_QUOTE",
  "CUSTOM_QUOTE",
]);

export const categorySchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  nameNe: z.string().nullable(),
  summary: z.string(),
});

export const serviceSummarySchema = categorySchema.extend({
  description: z.string(),
  pricingModel: pricingModelSchema,
  basePricePaisa: z.number().int().nonnegative(),
  durationMinutes: z.number().int().positive(),
  inclusions: z.array(z.string()),
  exclusions: z.array(z.string()),
  requiredItems: z.array(z.string()),
  category: categorySchema,
});

export const serviceListResponseSchema = z.object({
  data: z.array(serviceSummarySchema),
});

export const categoryListResponseSchema = z.object({
  data: z.array(categorySchema),
});

export const serviceQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.string().trim().max(60).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export type ServiceSummaryDto = z.infer<typeof serviceSummarySchema>;
export type CategoryDto = z.infer<typeof categorySchema>;
