import { createHash, timingSafeEqual } from "node:crypto";
import { getEnv } from "./env.ts";
import { AppError } from "./errors.ts";

/** Cron routes authenticate with `Authorization: Bearer $CRON_SECRET`. */
export function assertCron(request: Request): void {
  const secret = getEnv().CRON_SECRET;
  const header = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret) throw new AppError("INTERNAL", "CRON_SECRET is not configured.", 500);

  // Compare fixed-length digests so neither the secret's nor the supplied
  // value's length leaks through the comparison.
  const expected = createHash("sha256").update(secret, "utf8").digest();
  const received = createHash("sha256").update(header, "utf8").digest();
  if (!timingSafeEqual(received, expected)) {
    throw new AppError("UNAUTHORIZED", "Invalid cron secret.", 401);
  }
}
