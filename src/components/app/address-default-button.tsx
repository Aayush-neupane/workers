"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { patchJson } from "@/lib/client-api";
import { useDict } from "@/i18n/client";

export function AddressDefaultButton({ id }: { id: string }) {
  const t = useDict();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function makeDefault() {
    setBusy(true);
    setError(null);
    const result = await patchJson(`/api/v1/addresses/${id}`, { isDefault: true });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
  }

  return (
    <span className="flex flex-col gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={() => void makeDefault()}
        className="min-h-11 min-w-11 text-left text-body-sm text-ink-2 underline underline-offset-4 disabled:opacity-60"
      >
        {busy ? t.address.defaulting : t.address.setDefault}
      </button>
      {error ? (
        <span role="alert" className="text-caption text-danger">
          {error}
        </span>
      ) : null}
    </span>
  );
}
