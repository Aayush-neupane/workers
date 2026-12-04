import { z } from "zod";

export const favoriteSchema = z.object({
  workerId: z.string().uuid("Choose a pro."),
});
