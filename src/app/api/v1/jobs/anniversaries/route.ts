import { processAnniversaries } from "@/features/rewards/anniversaries";
import { assertCron } from "@/lib/cron";
import { handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertCron(request);
    return ok(await processAnniversaries());
  } catch (error) {
    return handleRouteError(error, request);
  }
}
