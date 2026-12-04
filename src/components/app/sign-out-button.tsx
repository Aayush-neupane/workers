"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { postJson } from "@/lib/client-api";
import { useDict } from "@/i18n/client";

export function SignOutButton() {
  const t = useDict();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void postJson("/api/v1/auth/logout", {}).then(() => {
          router.replace("/");
          router.refresh();
        });
      }}
      className="min-h-11 rounded-control border border-control-line px-4 text-body-sm text-ink disabled:opacity-60"
    >
      {busy ? "Signing out…" : t.account.signOut}
    </button>
  );
}
