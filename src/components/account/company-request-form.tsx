"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function CompanyRequestForm() {
  const t = useDict();
  const router = useRouter();
  const [name, setName] = useState("");
  const [panVat, setPanVat] = useState("");
  const [address, setAddress] = useState("");
  const [billingMode, setBillingMode] = useState<"CASH" | "MONTHLY">("CASH");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ companyId: string }>("/api/v1/companies/request", {
      name: name.trim(),
      panVat: panVat.trim(),
      addressText: address.trim(),
      billingMode,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setSent(true);
    router.refresh();
  }

  if (sent) {
    return (
      <Card className="flex flex-col gap-2 p-5">
        <h2 className="font-display text-heading text-ink">{t.account.companySentTitle}</h2>
        <p className="text-body-sm text-ink-2">{t.account.companySentBody}</p>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-3 p-5">
      <h2 className="font-display text-heading text-ink">{t.account.companyTitle}</h2>
      <p className="text-body-sm text-ink-2">{t.account.companyBody}</p>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.account.companyName}</span>
        <input
          value={name}
          maxLength={120}
          onChange={(event) => setName(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.account.companyPan}</span>
        <input
          value={panVat}
          maxLength={20}
          onChange={(event) => setPanVat(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.account.companyBilling}</span>
        <select
          value={billingMode}
          onChange={(event) => setBillingMode(event.target.value as "CASH" | "MONTHLY")}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
        >
          <option value="CASH">{t.account.companyBillingCash}</option>
          <option value="MONTHLY">{t.account.companyBillingMonthly}</option>
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.account.companyAddress}</span>
        <input
          value={address}
          maxLength={200}
          onChange={(event) => setAddress(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
        />
      </label>

      <Button
        size="sm"
        className="self-start"
        disabled={busy || name.trim().length < 2}
        onClick={() => void submit()}
      >
        {busy ? t.account.companySending : t.account.companySend}
      </Button>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </Card>
  );
}
