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
  const [cityName, setCityName] = useState(city.name);
  const [wardsSelected, setWardsSelected] = useState<number[]>(wards);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const commissionValue = (() => {
    const trimmed = commission.trim();
    if (!/^-?\d+$/.test(trimmed)) return null;
    const n = Number(trimmed);
    return Number.isSafeInteger(n) && n >= 0 && n <= 10000 ? n : null;
  })();

  async function submit() {
    if (commissionValue === null) {
      setError("Check the fields and try again.");
      return;
    }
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
    try {
      const result = await patchJson<{ updated: boolean }>("/api/v1/admin/settings", {
        commissionBps: commissionValue,
        quoteThresholdPaisa: quoteThresholdPaisaValue,
        featureFlags: flags,
        coverage: { name: cityName.trim(), wards: wardsSelected },
        reason: reason.trim(),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setReason("");
      setDone(true);
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(false);
    }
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
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
          <span className="text-caption text-muted">{t.admin.settingsCommissionHint}</span>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.settingsQuoteThreshold}</span>
          <input
            value={threshold}
            inputMode="decimal"
            onChange={(event) => setThreshold(event.target.value)}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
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

        <fieldset className="flex flex-col gap-2 border-t border-line pt-3">
          <legend className="text-caption text-muted">{t.admin.settingsCoverage}</legend>
          <label className="flex flex-col gap-1">
            <span className="text-caption text-muted">{t.admin.settingsCityName}</span>
            <input
              value={cityName}
              maxLength={80}
              onChange={(event) => setCityName(event.target.value)}
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
            />
          </label>
          <span className="text-caption text-muted">{t.admin.settingsWards}</span>
          <div className="grid grid-cols-5 gap-1">
            {Array.from({ length: Math.max(10, city.wards) }, (_, index) => index + 1).map((ward) => (
              <label key={ward} className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={wardsSelected.includes(ward)}
                  onChange={(event) =>
                    setWardsSelected((current) =>
                      event.target.checked
                        ? [...current, ward].sort((a, b) => a - b)
                        : current.filter((entry) => entry !== ward),
                    )
                  }
                  className="h-5 w-5"
                />
                <span className="text-body-sm text-ink">{ward}</span>
              </label>
            ))}
          </div>
          <p className="text-caption text-muted">{t.admin.settingsWardsHint}</p>
        </fieldset>

        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.settingsReason}</span>
          <input
            value={reason}
            maxLength={300}
            onChange={(event) => setReason(event.target.value)}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </label>

        {error ? (
          <p role="alert" className="text-body-sm text-danger">
            {error}
          </p>
        ) : null}
        {done ? <p className="text-body-sm text-success">{t.admin.settingsSaved}</p> : null}

        <Button
          size="sm"
          disabled={
            busy ||
            commissionValue === null ||
            reason.trim().length < 5 ||
            cityName.trim().length < 2 ||
            wardsSelected.length === 0
          }
          onClick={() => void submit()}
        >
          {busy ? t.admin.saving : t.admin.settingsSave}
        </Button>
      </Card>

      <Card className="flex h-fit flex-col gap-2">
        <h2 className="font-display text-heading text-ink">{t.admin.settingsCity}</h2>
        <p className="text-body-sm text-ink">
          {cityName || city.name} ({city.slug}) · {wardsSelected.length} {t.admin.settingsWards.toLowerCase()}
        </p>
        <h3 className="mt-2 text-caption text-muted">{t.admin.settingsWards}</h3>
        <p className="text-body-sm text-ink-2">{wardsSelected.join(", ") || "—"}</p>
      </Card>
    </div>
  );
}
