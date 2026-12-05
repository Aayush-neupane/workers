import { timingSafeEqual } from "node:crypto";
import { processAnniversaries } from "@/features/rewards/anniversaries";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

function assertCron(request: Request): void {
  const secret = getEnv().CRON_SECRET;
  const header = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret) throw new AppError("INTERNAL", "CRON_SECRET is not configured.", 500);
  const expected = Buffer.from(secret);
  const received = Buffer.from(header);
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    throw new AppError("UNAUTHORIZED", "Invalid cron secret.", 401);
  }
}

export async function POST(request: Request) {
  try {
    assertCron(request);
    return ok(await processAnniversaries());
  } catch (error) {
    return handleRouteError(error, request);
  }
}
