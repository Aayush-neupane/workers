import { requirePermission } from "@/features/auth/session";
import { listLedger } from "@/features/admin/finance";
import { handleRouteError } from "@/lib/api";
import { fail } from "@/lib/api";
import { toCsv } from "@/lib/csv";
import { nepalDateKey } from "@/lib/time";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requirePermission("finance.view", request);
    const limited = limiter.check(`admin:export:${actor.userId}`, LIMITS.adminApi.limit, LIMITS.adminApi.windowMs);
    if (!limited.allowed) {
      return fail(429, "RATE_LIMITED", "Too many office actions. Try again in a minute.");
    }
    const url = new URL(request.url);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 1000), 1), 5000);
    const offset = Math.max(Number(url.searchParams.get("offset") ?? 0), 0);
    const fromParam = url.searchParams.get("from");
    const toParam = url.searchParams.get("to");
    const from = fromParam ? new Date(fromParam) : undefined;
    const to = toParam ? new Date(toParam) : undefined;
    if ((fromParam && Number.isNaN(from?.getTime())) || (toParam && Number.isNaN(to?.getTime()))) {
      return fail(422, "VALIDATION", "Use ISO dates for from/to.");
    }
    const rows = await listLedger(limit, { offset, from, to });

    const csv = toCsv([
      ["booking_no", "worker", "gross_paisa", "commission_paisa", "adjustment_paisa", "effective_commission_paisa", "settled", "completed_at", "settled_at"],
      ...rows.map((row) => [
        row.bookingNo,
        row.workerName,
        row.grossPaisa,
        row.commissionPaisa,
        row.adjustmentPaisa,
        Math.max(0, row.commissionPaisa + row.adjustmentPaisa),
        row.isSettled ? "yes" : "no",
        row.createdAt,
        row.settledAt ?? "",
      ]),
    ]);

    return new Response(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="sajilo-dmk-ledger-${nepalDateKey(new Date())}.csv"`,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
