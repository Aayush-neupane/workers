"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { patchJson } from "@/lib/client-api";
import { paisaToRupees, parseRupeesToPaisa } from "@/lib/money";
import type { FeatureFlags } from "@/features/admin/settings";

type Flag = { key: keyof FeatureFlags; label: string };

export function SettingsForm({
  commissionBps,
  quoteThresholdPaisa,
  featureFlags,
  city,
  wards,
}: {
  commissionBps: number;
  quoteThresholdPaisa: number;
  featureFlags: FeatureFlags;
  city: { slug: string; name: string; wards: number };
  wards: number[];
}) {
  const t = useDict();
  const router = useRouter();
  const FLAGS: Flag[] = [
    { key: "quotes", label: t.admin.flagQuotes },
    { key: "rewards", label: t.admin.flagRewards },
    { key: "assistant", label: t.admin.flagAssistant },
    { key: "online_payments", label: t.admin.flagOnlinePayments },
    { key: "push", label: t.admin.flagPush },
  ];
  const [commission, setCommission] = useState(String(commissionBps));
  const [threshold, setThreshold] = useState(paisaToRupees(quoteThresholdPaisa));
  const [flags, setFlags] = useState(featureFlags);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit() {
    let quoteThresholdPaisaValue: number;
    try {
      quoteThresholdPaisaValue = parseRupeesToPaisa(threshold);
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "Check the threshold.");
      return;
    }

    setBusy(true);
    setError(null);
    setDone(false);
    const result = await patchJson<{ updated: boolean }>("/api/v1/admin/settings", {
      commissionBps: Number(commission),
      quoteThresholdPaisa: quoteThresholdPaisaValue,
      featureFlags: flags,
      reason: reason.trim(),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setReason("");
    setDone(true);
    router.refresh();
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <Card className="flex flex-col gap-4">
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.settingsCommission}</span>
          <input
            value={commission}
            inputMode="numeric"
            onChange={(event) => setCommission(event.target.value)}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
          />
          <span className="text-caption text-muted">{t.admin.settingsCommissionHint}</span>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.settingsQuoteThreshold}</span>
          <input
            value={threshold}
            inputMode="decimal"
            onChange={(event) => setThreshold(event.target.value)}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
          />
        </label>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-caption text-muted">{t.admin.settingsFlags}</legend>
          {FLAGS.map((flag) => (
            <label key={flag.key} className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                checked={flags[flag.key]}
                onChange={(event) =>
                  setFlags((current) => ({ ...current, [flag.key]: event.target.checked }))
                }
                className="h-5 w-5"
              />
              <span className="text-body-sm text-ink">{flag.label}</span>
            </label>
          ))}
          <p className="text-caption text-muted">{t.admin.flagOfflineNote}</p>
        </fieldset>

        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.settingsReason}</span>
          <input
            value={reason}
            maxLength={300}
            onChange={(event) => setReason(event.target.value)}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
          />
        </label>

        {error ? (
          <p role="alert" className="text-body-sm text-danger">
            {error}
          </p>
        ) : null}
        {done ? <p className="text-body-sm text-success">{t.admin.settingsSaved}</p> : null}

        <Button size="sm" disabled={busy || reason.trim().length < 5} onClick={() => void submit()}>
          {busy ? t.admin.saving : t.admin.settingsSave}
        </Button>
      </Card>

      <Card className="flex h-fit flex-col gap-2">
        <h2 className="font-display text-heading text-ink">{t.admin.settingsCity}</h2>
        <p className="text-body-sm text-ink">
          {city.name} ({city.slug}) · {city.wards} wards
        </p>
        <h3 className="mt-2 text-caption text-muted">{t.admin.settingsWards}</h3>
        <p className="text-body-sm text-ink-2">{wards.join(", ")}</p>
      </Card>
    </div>
  );
}
