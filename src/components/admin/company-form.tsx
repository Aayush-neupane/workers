"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { patchJson, postJson } from "@/lib/client-api";

type CompanyValues = {
  id?: string;
  name: string;
  panVat: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  addressText: string;
  billingMode: "CASH" | "MONTHLY";
  paymentTermDays: number;
  isActive: boolean;
};

const BLANK: CompanyValues = {
  name: "",
  panVat: "",
  contactName: "",
  contactPhone: "",
  contactEmail: "",
  addressText: "",
  billingMode: "CASH",
  paymentTermDays: 7,
  isActive: true,
};

export function CompanyForm({ company }: { company?: CompanyValues }) {
  const t = useDict();
  const router = useRouter();
  const [values, setValues] = useState<CompanyValues>(company ?? BLANK);
  const [termText, setTermText] = useState(String((company ?? BLANK).paymentTermDays));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function set<K extends keyof CompanyValues>(key: K, value: CompanyValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    setSaved(false);
  }

  const termValue = /^\d+$/.test(termText.trim()) ? Number(termText.trim()) : null;
  const termOk = termValue !== null && termValue >= 0 && termValue <= 90;

  async function submit() {
    if (!termOk) {
      setError("Check the fields and try again.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const payload = {
        name: values.name,
        panVat: values.panVat,
        contactName: values.contactName,
        contactPhone: values.contactPhone,
        contactEmail: values.contactEmail,
        addressText: values.addressText,
        billingMode: values.billingMode,
        paymentTermDays: termValue,
        ...(values.id ? { isActive: values.isActive } : {}),
      };
      const result = values.id
        ? await patchJson<{ updated: boolean }>(`/api/v1/admin/companies/${values.id}`, payload)
        : await postJson<{ id: string }>("/api/v1/admin/companies", payload);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
      <h2 className="font-display text-heading text-ink">
        {values.id ? t.admin.companyEdit : t.admin.companyAdd}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t.admin.companyName}>
          <input
            value={values.name}
            onChange={(event) => set("name", event.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label={t.admin.companyContact}>
          <input
            value={values.contactName}
            onChange={(event) => set("contactName", event.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label={t.admin.companyPhone}>
          <input
            inputMode="tel"
            value={values.contactPhone}
            onChange={(event) => set("contactPhone", event.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label={t.admin.companyEmail}>
          <input
            type="email"
            value={values.contactEmail}
            onChange={(event) => set("contactEmail", event.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label={t.admin.companyPan}>
          <input
            value={values.panVat}
            onChange={(event) => set("panVat", event.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label={t.admin.companyBilling}>
          <select
            value={values.billingMode}
            onChange={(event) => set("billingMode", event.target.value as "CASH" | "MONTHLY")}
            className={inputClass}
          >
            <option value="CASH">{t.admin.companyBillingCash}</option>
            <option value="MONTHLY">{t.admin.companyBillingMonthly}</option>
          </select>
        </Field>
        <Field label={t.admin.companyTerms}>
          <input
            inputMode="numeric"
            value={termText}
            onChange={(event) => {
              setTermText(event.target.value);
              setSaved(false);
            }}
            className={inputClass}
          />
        </Field>
        <Field label={t.admin.companyAddress}>
          <input
            value={values.addressText}
            onChange={(event) => set("addressText", event.target.value)}
            className={inputClass}
          />
        </Field>
      </div>
      {values.id ? (
        <label className="flex min-h-11 items-center gap-2 text-body-sm text-ink">
          <input
            type="checkbox"
            className="size-5"
            checked={values.isActive}
            onChange={(event) => set("isActive", event.target.checked)}
          />
          {t.admin.companyActive}
        </label>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={busy || values.name.trim().length < 2 || !termOk}>
          {busy ? t.admin.companySaving : values.id ? t.admin.companySave : t.admin.companyCreate}
        </Button>
        {saved ? <span className="text-body-sm text-success">{t.admin.companySaved}</span> : null}
        {error ? (
          <span role="alert" className="text-body-sm text-danger">
            {error}
          </span>
        ) : null}
      </div>
      </form>
    </Card>
  );
}

const inputClass =
  "min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-caption text-muted">{label}</span>
      {children}
    </label>
  );
}
