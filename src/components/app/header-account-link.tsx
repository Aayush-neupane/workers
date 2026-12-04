"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useDict } from "@/i18n/client";

function dashboardFor(roles: unknown): string {
  const list = Array.isArray(roles) ? roles.map(String) : [];
  if (list.some((role) => ["ADMIN", "SUPERADMIN", "SUPPORT", "VERIFICATION"].includes(role))) {
    return "/admin";
  }
  if (list.includes("WORKER")) return "/worker/jobs";
  return "/bookings";
}

/** Session-aware header link. SSR renders Sign in (static/cache-safe, SEO-neutral);
 * when an `sd_session` cookie exists it swaps to the role home. Anonymous users
 * make zero requests. */
export function HeaderAccountLink({ variant, onNavigate }: { variant: "desktop" | "mobile"; onNavigate?: () => void }) {
  const t = useDict();
  const [href, setHref] = useState<string | null>(null);

  useEffect(() => {
    if (!document.cookie.includes("sd_session=")) return;
    let cancelled = false;
    void fetch("/api/v1/me", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!data || cancelled) return;
        setHref(dashboardFor(data?.data?.user?.roles ?? data?.user?.roles));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!href) {
    return variant === "desktop" ? (
      <Link
        href="/signin"
        className="inline-flex min-h-11 items-center px-2 text-[15px] font-medium text-ink hover:underline hover:underline-offset-4"
      >
        {t.account.signIn}
      </Link>
    ) : (
      <Link
        href="/signin"
        onClick={onNavigate}
        className="flex min-h-12 items-center border-b border-line text-body font-medium text-ink"
      >
        {t.account.signIn}
      </Link>
    );
  }

  return variant === "desktop" ? (
    <Link
      href={href as never}
      className="inline-flex min-h-11 items-center px-2 text-[15px] font-medium text-ink hover:underline hover:underline-offset-4"
    >
      {t.nav.accountShort}
    </Link>
  ) : (
    <Link
      href={href as never}
      onClick={onNavigate}
      className="flex min-h-12 items-center border-b border-line text-body font-medium text-ink"
    >
      {t.nav.accountShort}
    </Link>
  );
}
