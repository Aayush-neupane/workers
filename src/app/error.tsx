"use client";

import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="container-page flex min-h-[70vh] flex-col justify-center gap-5 py-16" role="alert">
      <p className="mono-label">Something broke</p>
      <h1 className="max-w-[18ch] text-[36px] leading-[1.06] font-semibold tracking-[-0.04em] text-ink md:text-[52px]">
        We could not load that page.
      </h1>
      <p className="max-w-[46ch] text-body text-ink-2">
        Try again. If it keeps happening, the office can take the booking by phone.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={reset} className={buttonClasses("primary", "md")}>
          Try again
        </button>
        <Link href="/" className={buttonClasses("secondary", "md")}>
          Go to home
        </Link>
      </div>
      {error.digest ? (
        <p className="text-caption text-muted">Reference: {error.digest}</p>
      ) : null}
    </div>
  );
}
