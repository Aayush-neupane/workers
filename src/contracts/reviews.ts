import { z } from "zod";

export const createReviewSchema = z.object({
  rating: z.number().int("Choose a rating.").min(1, "Choose a rating.").max(5),
  text: z.string().trim().max(500, "Keep it under 500 characters.").optional(),
});

export const reviewDecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
