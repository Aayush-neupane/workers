"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getJson } from "@/lib/client-api";

/**
 * The header is static so catalog pages stay cached. This link upgrades
 * itself to the account state after mount, without blocking render.
 */
export function AccountLink() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    void getJson("/api/v1/me").then((result) => {
      if (active) setSignedIn(result.ok);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <Link
      href="/account"
      className="flex min-h-11 items-center rounded-control border border-control-line px-4 text-body-sm font-medium text-ink"
    >
      {signedIn ? "Me" : "Sign in"}
    </Link>
  );
}
