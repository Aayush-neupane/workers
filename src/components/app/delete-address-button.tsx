"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteJson } from "@/lib/client-api";
import { useDict } from "@/i18n/client";

export function DeleteAddressButton({ id }: { id: string }) {
  const t = useDict();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="min-h-11 min-w-11 text-body-sm text-ink-2 underline underline-offset-4"
      >
        {t.account.deleteAddress}
      </button>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setError(null);
          void deleteJson(`/api/v1/addresses/${id}`).then((result) => {
            setBusy(false);
            if (!result.ok) {
              setError(result.message);
              return;
            }
            router.refresh();
          });
        }}
        className="min-h-11 rounded-control bg-danger px-3 text-body-sm text-white disabled:opacity-60"
      >
        {busy ? t.address.deleting : t.address.deleteConfirm}
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="min-h-11 min-w-11 text-body-sm text-ink-2 underline underline-offset-4"
      >
        {t.address.cancel}
      </button>
      {error ? (
        <span role="alert" className="text-body-sm text-danger">
          {error}
        </span>
      ) : null}
    </div>
  );
}
