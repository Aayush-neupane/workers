import { generateDueMonthlyInvoices } from "@/features/admin/companies";
import { assertCron } from "@/lib/cron";
import { handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Cron: draft invoices for every monthly company for last Nepal month. */
export async function POST(request: Request) {
  try {
    assertCron(request);
    return ok(await generateDueMonthlyInvoices());
  } catch (error) {
    return handleRouteError(error, request);
  }
}
