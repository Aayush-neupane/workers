import { formatDay, nepalDateKey } from "../../lib/time.ts";
import { formatNpr } from "../../lib/money.ts";

/** Text sent to a company when its invoice is marked sent. No address or phone. */
export function companyInvoiceMessage(input: {
  invoiceNo: string;
  totalPaisa: number;
  periodStart: Date;
  periodEnd: Date;
  dueAt: Date;
}): string {
  const period = `${formatDay(nepalDateKey(input.periodStart), "long")} to ${formatDay(nepalDateKey(input.periodEnd), "long")}`;
  return `Sajilo DMK invoice ${input.invoiceNo}: ${formatNpr(input.totalPaisa)} for ${period}. Please pay by ${formatDay(nepalDateKey(input.dueAt), "long")}. Questions: call the office.`;
}
