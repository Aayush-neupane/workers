"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { patchJson, postJson } from "@/lib/client-api";
import { paisaToRupees, parseRupeesToPaisa } from "@/lib/money";

export type ServiceFormValue = {
  id: string;
  slug: string;
  categoryId: string;
  name: string;
  nameNe: string | null;
  summary: string;
  description: string;
  pricingModel: string;
  basePricePaisa: number;
  durationMinutes: number;
  inclusions: string[];
  exclusions: string[];
  requiredItems: string[];
  sortOrder: number;
  isActive: boolean;
};

function parseStrictInt(value: string): number | null {
  const trimmed = value.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isSafeInteger(n) ? n : null;
}
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PRICING_MODELS = ["FIXED", "STARTING", "HOURLY", "INSPECTION_QUOTE", "CUSTOM_QUOTE"] as const;

export function ServiceForm({
  service,
  categories,
}: {
  service?: ServiceFormValue;
  categories: { id: string; name: string }[];
}) {
  const t = useDict();
  const router = useRouter();
  const [name, setName] = useState(service?.name ?? "");
  const [slug, setSlug] = useState("");
  const [categoryId, setCategoryId] = useState(service?.categoryId ?? categories[0]?.id ?? "");
  const [nameNe, setNameNe] = useState(service?.nameNe ?? "");
  const [summary, setSummary] = useState(service?.summary ?? "");
  const [description, setDescription] = useState(service?.description ?? "");
  const [pricingModel, setPricingModel] = useState(service?.pricingModel ?? "FIXED");
  const [basePrice, setBasePrice] = useState(paisaToRupees(service?.basePricePaisa ?? 0));
  const [duration, setDuration] = useState(String(service?.durationMinutes ?? 60));
  const [inclusions, setInclusions] = useState((service?.inclusions ?? []).join("\n"));
  const [exclusions, setExclusions] = useState((service?.exclusions ?? []).join("\n"));
  const [requiredItems, setRequiredItems] = useState((service?.requiredItems ?? []).join("\n"));
  const [sortOrder, setSortOrder] = useState(String(service?.sortOrder ?? 0));
  const [isActive, setIsActive] = useState(service?.isActive ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function lines(value: string): string[] {
    return value
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  }

  async function submit() {
    let basePricePaisa: number;
    try {
      basePricePaisa = parseRupeesToPaisa(basePrice);
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "Check the price.");
      return;
    }

    setBusy(true);
    setError(null);

    if (basePricePaisa <= 0) {
      setError(t.admin.basePrice);
      return;
    }
    const durationValue = parseStrictInt(duration);
    const sortOrderValue = parseStrictInt(sortOrder);
    if (durationValue === null || durationValue <= 0 || sortOrderValue === null) {
      setError("Check the fields and try again.");
      return;
    }
    const payload = {
      categoryId,
      name: name.trim(),
      nameNe: nameNe.trim() || undefined,
      summary: summary.trim(),
      description: description.trim(),
      pricingModel,
      basePricePaisa,
      durationMinutes: durationValue,
      inclusions: lines(inclusions),
      exclusions: lines(exclusions),
      requiredItems: lines(requiredItems),
      sortOrder: sortOrderValue,
      isActive,
    };

    try {
      const result = service
        ? await patchJson<{ updated: boolean }>(`/api/v1/admin/catalog/services/${service.id}`, payload)
        : await postJson<{ id: string }>("/api/v1/admin/catalog/services", { ...payload, slug: slug.trim() });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      router.push("/admin/catalog");
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  const durationValue = parseStrictInt(duration);
  const sortOrderValue = parseStrictInt(sortOrder);
  let priceOk = false;
  try {
    priceOk = parseRupeesToPaisa(basePrice) > 0;
  } catch {
    priceOk = false;
  }
  const formValid =
    name.trim().length >= 2 &&
    summary.trim().length >= 2 &&
    Boolean(categoryId) &&
    priceOk &&
    durationValue !== null &&
    durationValue > 0 &&
    sortOrderValue !== null &&
    (service !== undefined || SLUG_RE.test(slug.trim()));

  return (
    <Card className="flex max-w-[42rem] flex-col gap-3">
      {!service ? (
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.slug}</span>
          <input
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </label>
      ) : (
        <p className="mono-label">{service.slug}</p>
      )}

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.categoryLabel}</span>
        <select
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
        >
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.name}</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.nameNe}</span>
          <input
            value={nameNe}
            onChange={(event) => setNameNe(event.target.value)}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.summary}</span>
        <input
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.description}</span>
        <textarea
          value={description}
          rows={4}
          onChange={(event) => setDescription(event.target.value)}
          className="rounded-control border border-control-line bg-surface px-3 py-2 text-body text-ink"
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.pricingModel}</span>
          <select
            value={pricingModel}
            onChange={(event) => setPricingModel(event.target.value)}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          >
            {PRICING_MODELS.map((model) => (
              <option key={model} value={model}>
                {model.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.basePrice}</span>
          <input
            value={basePrice}
            inputMode="decimal"
            onChange={(event) => setBasePrice(event.target.value)}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.duration}</span>
          <input
            value={duration}
            inputMode="numeric"
            onChange={(event) => setDuration(event.target.value)}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.sortOrder}</span>
          <input
            value={sortOrder}
            inputMode="numeric"
            onChange={(event) => setSortOrder(event.target.value)}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.inclusions}</span>
        <textarea
          value={inclusions}
          rows={3}
          onChange={(event) => setInclusions(event.target.value)}
          className="rounded-control border border-control-line bg-surface px-3 py-2 text-body text-ink"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.exclusions}</span>
        <textarea
          value={exclusions}
          rows={3}
          onChange={(event) => setExclusions(event.target.value)}
          className="rounded-control border border-control-line bg-surface px-3 py-2 text-body text-ink"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.requiredItems}</span>
        <textarea
          value={requiredItems}
          rows={3}
          onChange={(event) => setRequiredItems(event.target.value)}
          className="rounded-control border border-control-line bg-surface px-3 py-2 text-body text-ink"
        />
      </label>

      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(event) => setIsActive(event.target.checked)}
          className="h-5 w-5"
        />
        <span className="text-body-sm text-ink">{t.admin.active}</span>
      </label>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}

      <Button size="sm" disabled={busy || !formValid} onClick={() => void submit()}>
        {busy ? t.admin.saving : t.admin.save}
      </Button>
    </Card>
  );
}
