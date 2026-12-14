"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { patchJson, postJson } from "@/lib/client-api";
import { useDict } from "@/i18n/client";
import type { AddressView } from "@/features/auth/addresses";

const FALLBACK_WARDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const emptyForm = {
  label: "",
  contactName: "",
  contactPhone: "",
  ward: "",
  street: "",
  landmark: "",
  isDefault: false,
};

function formFrom(address?: AddressView) {
  if (!address) return emptyForm;
  return {
    label: address.label,
    contactName: address.contactName,
    contactPhone: address.contactPhone,
    ward: String(address.ward),
    street: address.street,
    landmark: address.landmark ?? "",
    isDefault: address.isDefault,
  };
}

export function AddressForm({
  wards = FALLBACK_WARDS,
  address,
}: {
  wards?: number[];
  address?: AddressView;
}) {
  const t = useDict();
  const router = useRouter();
  const prefix = useId();
  const [form, setForm] = useState(() => formFrom(address));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  function update<K extends keyof typeof emptyForm>(key: K, value: (typeof emptyForm)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit() {
    setError(null);
    setFieldErrors({});
    setBusy(true);

    const result = address
      ? await patchJson<{ address: AddressView }>(`/api/v1/addresses/${address.id}`, {
          label: form.label,
          contactName: form.contactName,
          contactPhone: form.contactPhone,
          ward: Number(form.ward),
          street: form.street,
          landmark: form.landmark || "",
          isDefault: form.isDefault,
        })
      : await postJson<{ address: AddressView }>("/api/v1/addresses", {
          label: form.label,
          contactName: form.contactName,
          contactPhone: form.contactPhone,
          ward: Number(form.ward),
          street: form.street,
          landmark: form.landmark || "",
          isDefault: form.isDefault,
        });

    setBusy(false);

    if (!result.ok) {
      setError(result.message);
      if (result.fieldErrors) setFieldErrors(result.fieldErrors);
      return;
    }

    setForm(address ? formFrom(result.data.address) : emptyForm);
    router.refresh();
  }

  const id = (name: string) => `${prefix}-${name}`;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field id={id("label")}
            aria-invalid={fieldErrors.label ? true : undefined}
            aria-describedby={fieldErrors.label ? id("label") + "-error" : undefined} label={t.address.label} error={fieldErrors.label?.[0]}>
          <input
            id={id("label")}
            value={form.label}
            onChange={(event) => update("label", event.target.value)}
            placeholder={t.address.labelPlaceholder}
            className="min-h-12 w-full rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </Field>

        <Field id={id("contactName")}
            aria-invalid={fieldErrors.contactName ? true : undefined}
            aria-describedby={fieldErrors.contactName ? id("contactName") + "-error" : undefined} label={t.address.contactName} error={fieldErrors.contactName?.[0]}>
          <input
            id={id("contactName")}
            value={form.contactName}
            onChange={(event) => update("contactName", event.target.value)}
            autoComplete="name"
            className="min-h-12 w-full rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </Field>

        <Field id={id("contactPhone")}
            aria-invalid={fieldErrors.contactPhone ? true : undefined}
            aria-describedby={fieldErrors.contactPhone ? id("contactPhone") + "-error" : undefined} label={t.address.contactPhone} error={fieldErrors.contactPhone?.[0]}>
          <input
            id={id("contactPhone")}
            value={form.contactPhone}
            onChange={(event) => update("contactPhone", event.target.value)}
            inputMode="numeric"
            autoComplete="tel"
            placeholder={t.auth.phonePlaceholder}
            className="min-h-12 w-full rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </Field>

        <Field id={id("ward")}
            aria-invalid={fieldErrors.ward ? true : undefined}
            aria-describedby={fieldErrors.ward ? id("ward") + "-error" : undefined} label={t.address.ward} error={fieldErrors.ward?.[0]}>
          <select
            id={id("ward")}
            value={form.ward}
            onChange={(event) => update("ward", event.target.value)}
            className="min-h-12 w-full rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          >
            <option value="">{t.address.wardPlaceholder}</option>
            {wards.map((ward) => (
              <option key={ward} value={ward}>
                Ward {ward}
              </option>
            ))}
          </select>
        </Field>

        <Field id={id("street")}
            aria-invalid={fieldErrors.street ? true : undefined}
            aria-describedby={fieldErrors.street ? id("street") + "-error" : undefined} label={t.address.street} error={fieldErrors.street?.[0]}>
          <input
            id={id("street")}
            value={form.street}
            onChange={(event) => update("street", event.target.value)}
            className="min-h-12 w-full rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </Field>

        <Field id={id("landmark")}
            aria-invalid={fieldErrors.landmark ? true : undefined}
            aria-describedby={fieldErrors.landmark ? id("landmark") + "-error" : undefined} label={t.address.landmark} error={fieldErrors.landmark?.[0]}>
          <input
            id={id("landmark")}
            value={form.landmark}
            onChange={(event) => update("landmark", event.target.value)}
            className="min-h-12 w-full rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </Field>
      </div>

      <p className="text-caption text-muted">{t.address.serviceAreaNote}</p>

      <label className="flex min-h-11 items-center gap-3 text-body-sm text-ink">
        <input
          type="checkbox"
          checked={form.isDefault}
          onChange={(event) => update("isDefault", event.target.checked)}
          className="size-6 accent-[var(--brand-700)]"
        />
        {t.address.makeDefault}
      </label>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy}
        className="min-h-12 self-start rounded-control bg-brand-700 px-6 text-body font-medium text-white disabled:opacity-60"
      >
        {busy ? t.address.saving : address ? t.address.saveChanges : t.address.save}
      </button>
    </form>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-body-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
