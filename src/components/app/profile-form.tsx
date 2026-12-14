"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { patchJson } from "@/lib/client-api";
import { useDict } from "@/i18n/client";

export function ProfileForm({ name, email }: { name: string; email: string | null }) {
  const t = useDict();
  const router = useRouter();
  const prefix = useId();
  const [values, setValues] = useState({ name, email: email ?? "" });
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setSaved(false);
    setError(null);

    const result = await patchJson("/api/v1/me", {
      ...(values.name.trim() ? { name: values.name.trim() } : {}),
      ...(values.email.trim() ? { email: values.email.trim() } : {}),
    });

    setBusy(false);

    if (!result.ok) {
      setError(result.fieldErrors?.email?.[0] ?? result.message);
      return;
    }

    setSaved(true);
    router.refresh();
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor={`${prefix}-name`} className="text-body-sm font-medium text-ink">
            {t.account.nameLabel}
          </label>
          <input
            id={`${prefix}-name`}
            value={values.name}
            onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))}
            autoComplete="name"
            className="min-h-12 w-full rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor={`${prefix}-email`} className="text-body-sm font-medium text-ink">
            Email <span className="text-muted">(optional)</span>
          </label>
          <input
            id={`${prefix}-email`}
            type="email"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${prefix}-email-error` : undefined}
            value={values.email}
            onChange={(event) => setValues((current) => ({ ...current, email: event.target.value }))}
            autoComplete="email"
            className="min-h-12 w-full rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={busy}
          className="min-h-12 rounded-control bg-brand-700 px-6 text-body font-medium text-white disabled:opacity-60"
        >
          {busy ? t.account.saving : t.account.saveDetails}
        </button>
        <span aria-live="polite" className="text-body-sm text-success">
          {saved ? t.account.savedMessage : ""}
        </span>
      </div>

      {error ? (
        <p id={`${prefix}-email-error`} role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </form>
  );
}
