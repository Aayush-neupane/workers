import type { BookingStatus } from "@prisma/client";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { en } from "@/i18n/en";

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

export function StatusBadge({ status }: { status: BookingStatus }) {
  return <Badge tone={toneFor(status)}>{en.admin.status[status]}</Badge>;
}
