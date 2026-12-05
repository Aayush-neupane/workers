"use client";

import { useDict } from "@/i18n/client";

/** Shown on the public site while an office account is previewing it. */
export function OfficePreviewBar({ previewing }: { previewing: boolean }) {
  const t = useDict();
  if (!previewing) return null;

  return (
    <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 md:bottom-5">
      <a
        href="/api/v1/preview?exit=1"
        className="inline-flex min-h-11 items-center rounded-pill bg-ink px-5 text-body-sm font-medium text-paper shadow-lg"
      >
        {t.admin.backToOffice}
      </a>
    </div>
  );
}
