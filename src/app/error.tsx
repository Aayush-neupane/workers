"use client";

import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { useDict } from "@/i18n/client";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useDict();
  return (
    <main
      id="main"
      className="container-page flex min-h-[70vh] flex-col justify-center gap-5 py-16"
    >
      <p className="mono-label">{t.errors.errorEyebrow}</p>
      <h1 className="display-xl max-w-[18ch] font-semibold text-ink">
        {t.errors.errorTitle}
      </h1>
      <p className="max-w-[46ch] text-body text-ink-2">{t.errors.errorBody}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={reset} className={buttonClasses("primary", "md")}>
          {t.errors.retry}
        </button>
        <Link href="/" className={buttonClasses("secondary", "md")}>
          {t.errors.goHome}
        </Link>
      </div>
      {error.digest ? (
        <p className="text-caption text-muted">
          {t.errors.reference}: {error.digest}
        </p>
      ) : null}
    </main>
  );
}
