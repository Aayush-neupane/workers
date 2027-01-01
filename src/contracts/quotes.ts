import { z } from "zod";

export const createQuoteSchema = z.object({
  serviceSlug: z.string().trim().min(2).max(80),
  addressId: z.string().uuid("Choose a saved address."),
  title: z.string().trim().min(4, "Add a short title.").max(100),
  description: z.string().trim().min(10, "Describe the job.").max(1500),
  slotStart: z.string().datetime({ offset: true }),
});

export const quoteProposalSchema = z.object({
  pricePaisa: z.number().int().positive("Enter a price above zero.").max(10_000_000),
  scope: z.string().trim().max(500).default(""),
  availability: z.string().trim().max(200).default(""),
});

export const officeQuoteSchema = quoteProposalSchema.extend({
  workerId: z.string().uuid("Choose a pro."),
});

export const quoteDecisionSchema = z.object({
  action: z.enum(["approve", "reject"]),
  note: z.string().trim().max(200).optional(),
});

export const acceptQuoteSchema = z.object({
  proposalId: z.string().uuid(),
});

/**
 * Conservative PII scrub for descriptions shown to workers before hire:
 * hides emails and digit runs of 7+ (phone-shaped) with [hidden]. Words
 * like "ward"/"tole" alone are left alone to avoid mangling job prose.
 */
export function scrubPII(text: string): string {
  return text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[hidden]")
    .replace(/\+?\d[\d\s-]{5,}\d/g, (m) => (m.replace(/\D/g, "").length >= 7 ? "[hidden]" : m));
}

export type CreateQuoteInput = z.infer<typeof createQuoteSchema>;
export type QuoteProposalInput = z.infer<typeof quoteProposalSchema>;
export type OfficeQuoteInput = z.infer<typeof officeQuoteSchema>;
export type QuoteDecisionInput = z.infer<typeof quoteDecisionSchema>;
