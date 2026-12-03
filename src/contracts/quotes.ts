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

export const quoteDecisionSchema = z.object({
  action: z.enum(["approve", "reject"]),
  note: z.string().trim().max(200).optional(),
});

export const acceptQuoteSchema = z.object({
  proposalId: z.string().uuid(),
});

export type CreateQuoteInput = z.infer<typeof createQuoteSchema>;
export type QuoteProposalInput = z.infer<typeof quoteProposalSchema>;
export type QuoteDecisionInput = z.infer<typeof quoteDecisionSchema>;
