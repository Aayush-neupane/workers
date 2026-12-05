import { z } from "zod";

export const createReviewSchema = z.object({
  rating: z.number().int("Choose a rating.").min(1, "Choose a rating.").max(5),
  text: z.string().trim().max(500, "Keep it under 500 characters.").optional(),
});

export const reviewDecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
});

export const reviewPhotoTicketSchema = z.object({
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  sizeBytes: z.number().int().positive().max(5 * 1024 * 1024),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
