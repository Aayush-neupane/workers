import { z } from "zod";

export const favoriteSchema = z.object({
  workerId: z.string().uuid("Choose a pro."),
});

/** A pro cannot favorite themselves. Pure so the rule is unit-testable. */
export function isSelfFavorite(customerId: string, workerUserId: string): boolean {
  return customerId.length > 0 && customerId === workerUserId;
}
