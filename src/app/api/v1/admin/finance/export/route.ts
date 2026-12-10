import { requirePermission } from "@/features/auth/session";
import { listLedger } from "@/features/admin/finance";
import { handleRouteError } from "@/lib/api";
import { toCsv } from "@/lib/csv";
import { nepalDateKey } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requirePermission("finance.view", request);
    const rows = await listLedger(1000);

    const csv = toCsv([
      ["booking_no", "worker", "gross_paisa", "commission_paisa", "settled", "completed_at", "settled_at"],
      ...rows.map((row) => [
        row.bookingNo,
        row.workerName,
        row.grossPaisa,
        row.commissionPaisa,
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
