import { timingSafeEqual } from "node:crypto";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";

/** Cron routes authenticate with `Authorization: Bearer $CRON_SECRET`. */
export function assertCron(request: Request): void {
  const secret = getEnv().CRON_SECRET;
  const header = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret) throw new AppError("INTERNAL", "CRON_SECRET is not configured.", 500);

  const expected = Buffer.from(secret);
  const received = Buffer.from(header);
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    throw new AppError("UNAUTHORIZED", "Invalid cron secret.", 401);
  }
}
