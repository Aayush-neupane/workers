"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { postJson } from "@/lib/client-api";
import { useDict } from "@/i18n/client";

export function SignOutButton() {
  const t = useDict();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="flex flex-col gap-1">
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        setError(null);
        void postJson("/api/v1/auth/logout", {})
          .then((result) => {
            if (!result.ok) {
              setError(result.message);
              setBusy(false);
              return;
            }
            router.replace("/");
            router.refresh();
          })
          .catch(() => {
            setError(t.auth.errorGeneric);
            setBusy(false);
          });
      }}
      className="min-h-11 rounded-control border border-control-line px-4 text-body-sm text-ink disabled:opacity-60"
    >
      {busy ? "Signing out…" : t.account.signOut}
    </button>
    {error ? <span role="alert" className="text-caption text-danger">{error}</span> : null}
    </span>
  );
}
