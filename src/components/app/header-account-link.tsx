"use client";

import Link from "next/link";
import { useDict } from "@/i18n/client";
import { homePathFor } from "@/features/auth/home-path";
import type { Role } from "@prisma/client";

/** Session state comes from the server so a signed-in visitor never sees "Sign in". */
export function HeaderAccountLink({
  variant,
  signedIn,
  roles,
  onNavigate,
}: {
  variant: "desktop" | "mobile";
  signedIn: boolean;
  roles: readonly Role[];
  onNavigate?: () => void;
}) {
  const t = useDict();
  const href = signedIn ? homePathFor(roles) : "/signin";
  const label = signedIn ? t.nav.accountShort : t.account.signIn;

  return variant === "desktop" ? (
    <Link
      href={href as never}
      className="inline-flex min-h-11 items-center px-2 text-body-sm font-medium text-ink hover:underline hover:underline-offset-4"
    >
      {label}
    </Link>
  ) : (
    <Link
      href={href as never}
      onClick={onNavigate}
      className="flex min-h-12 items-center border-b border-line text-body font-medium text-ink"
    >
      {label}
    </Link>
  );
}
