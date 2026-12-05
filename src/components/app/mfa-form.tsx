"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { postJson } from "@/lib/client-api";
import { useDict } from "@/i18n/client";

const CONSENT_VERSION = "2026-12-01";

export function MfaForm() {
  const t = useDict();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ user: { id: string; roles: string[] }; next: string }>(
      "/api/v1/auth/mfa/verify",
      { token: code, channel: "web" },
    );
    if (!result.ok) {
      setBusy(false);
      setError(result.message);
      return;
    }

    await postJson("/api/v1/consent", { kind: "TERMS", version: CONSENT_VERSION, granted: true });
    await postJson("/api/v1/consent", { kind: "PRIVACY", version: CONSENT_VERSION, granted: true });

    setBusy(false);
    router.replace(result.data.next as never);
    router.refresh();
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className="flex flex-col gap-2">
        <span className="text-body-sm font-medium text-ink">{t.auth.codeLabel}</span>
        <input
          value={code}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
          className="min-h-13 w-full rounded-control border border-control-line bg-surface px-4 font-mono text-[20px] tracking-[0.3em] text-ink"
        />
      </label>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy || code.length !== 6}
        className="min-h-12 rounded-control bg-brand-700 px-6 text-body font-medium text-white disabled:opacity-60"
      >
        {busy ? "Checking…" : t.auth.verifyCode}
      </button>
    </form>
  );
}
