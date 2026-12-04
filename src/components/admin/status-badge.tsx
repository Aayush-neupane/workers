import type { BookingStatus } from "@prisma/client";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { dict } from "@/i18n/server";

function toneFor(status: BookingStatus): BadgeTone {
  switch (status) {
    case "COMPLETED":
      return "success";
    case "CANCELLED":
    case "NO_SHOW":
    case "EXPIRED":
      return "neutral";
    case "DISPUTED":
      return "accent";
    case "CONFIRMED":
    case "EN_ROUTE":
    case "IN_PROGRESS":
      return "info";
    default:
      return "neutral";
  }
}

export async function StatusBadge({ status }: { status: BookingStatus }) {
  const t = await dict();
  return <Badge tone={toneFor(status)}>{t.admin.status[status]}</Badge>;
}
