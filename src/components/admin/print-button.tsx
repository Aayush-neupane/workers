"use client";

import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";

export function PrintButton() {
  const t = useDict();
  return (
    <Button size="sm" variant="secondary" onClick={() => window.print()}>
      {t.admin.companyPrint}
    </Button>
  );
}
