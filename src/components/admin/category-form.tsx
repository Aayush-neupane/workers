"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { patchJson, postJson } from "@/lib/client-api";

export type CategoryFormValue = {
  id: string;
  name: string;
  nameNe: string | null;
  summary: string;
  commissionBps: number | null;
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
export function CategoryForm({ category }: { category?: CategoryFormValue }) {
  const t = useDict();
  const router = useRouter();
  const [name, setName] = useState(category?.name ?? "");
  const [slug, setSlug] = useState("");
  const [nameNe, setNameNe] = useState(category?.nameNe ?? "");
  const [summary, setSummary] = useState(category?.summary ?? "");
  const [commission, setCommission] = useState(
    category?.commissionBps === null || category?.commissionBps === undefined
      ? ""
      : String(category.commissionBps),
  );
  const [sortOrder, setSortOrder] = useState(String(category?.sortOrder ?? 0));
  const [isActive, setIsActive] = useState(category?.isActive ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const commissionValue = commission.trim() === "" ? null : parseStrictInt(commission);
  const sortOrderValue = parseStrictInt(sortOrder);
  const formValid =
    name.trim().length >= 2 &&
    summary.trim().length >= 2 &&
    (category !== undefined || SLUG_RE.test(slug.trim())) &&
    (commission.trim() === "" ||
      (commissionValue !== null && commissionValue >= 0 && commissionValue <= 10000)) &&
    sortOrderValue !== null;

  async function submit() {
    if (!formValid) {
      setError("Check the fields and try again.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        nameNe: nameNe.trim() || undefined,
        summary: summary.trim(),
        commissionBps: commissionValue,
        sortOrder: sortOrderValue,
        isActive,
      };
      const result = category
        ? await patchJson<{ updated: boolean }>(`/api/v1/admin/catalog/categories/${category.id}`, payload)
        : await postJson<{ id: string }>("/api/v1/admin/catalog/categories", { ...payload, slug: slug.trim() });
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

  return (
    <Card className="flex max-w-[42rem] flex-col gap-3">
      {!category ? (
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.slug}</span>
          <input
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </label>
      ) : null}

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

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.summary}</span>
        <input
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.commissionOverride}</span>
          <input
            value={commission}
            inputMode="numeric"
            onChange={(event) => setCommission(event.target.value)}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
          <span className="text-caption text-muted">{t.admin.commissionDefault}</span>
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
