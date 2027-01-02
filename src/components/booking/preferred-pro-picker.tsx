"use client";

import { useCallback, useEffect, useState } from "react";
import { useDict } from "@/i18n/client";
import { getJson } from "@/lib/client-api";

type Favorite = {
  workerId: string;
  name: string;
  ratingAvg: number | null;
  available: boolean;
  services: { slug: string }[];
};

type ProOption = { workerId: string; name: string; ratingAvg: number | null };

/**
 * Saved pros offering this service. Hidden until favorites load and only
 * when at least one matches; "no preference" stays the default.
 */
export function PreferredProPicker({
  serviceSlug,
  value,
  onChange,
  initialPro,
}: {
  serviceSlug: string;
  value: string | null;
  onChange: (workerId: string | null) => void;
  initialPro?: { workerId: string; name: string; ratingAvg: number | null } | null;
}) {
  const t = useDict();
  const [options, setOptions] = useState<ProOption[] | null>(initialPro ? [initialPro] : null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    let cancelled = false;
    void getJson<{ favorites: Favorite[] }>("/api/v1/favorites")
      .then((result) => {
        if (cancelled) return;
        if (!result.ok) {
          setFailed(true);
          return;
        }
        const saved = result.data.favorites
          .filter(
            (favorite) =>
              favorite.available &&
              favorite.services.some((service) => service.slug === serviceSlug),
          )
          .map((favorite) => ({
            workerId: favorite.workerId,
            name: favorite.name,
            ratingAvg: favorite.ratingAvg,
          }));
        setOptions(
          initialPro && !saved.some((favorite) => favorite.workerId === initialPro.workerId)
            ? [initialPro, ...saved]
            : saved,
        );
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [serviceSlug, initialPro]);

  useEffect(() => load(), [load]);

  if ((!options || options.length === 0) && !failed) return null;
  if (failed && !options?.length) {
    return (
      <div className="flex flex-col gap-2">
        <p role="alert" className="text-body-sm text-danger">{t.auth.errorGeneric}</p>
        <button
          type="button"
          onClick={() => {
            setFailed(false);
            void load();
          }}
          className="min-h-11 self-start text-body-sm font-medium text-brand-700 underline underline-offset-4"
        >
          {t.booking.retryPicker}
        </button>
      </div>
    );
  }

  if (!options) return null;

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-body-sm font-medium text-ink">{t.booking.preferProTitle}</legend>
      <p className="text-caption text-ink-2">{t.booking.preferProBody}</p>
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input
          type="radio"
          name="preferred-pro"
          className="size-5"
          checked={value === null}
          onChange={() => onChange(null)}
        />
        <span className="text-body-sm text-ink">{t.booking.noPreference}</span>
      </label>
      {options.map((option) => (
        <label key={option.workerId} className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="radio"
            name="preferred-pro"
            className="size-5"
            checked={value === option.workerId}
            onChange={() => onChange(option.workerId)}
          />
          <span className="text-body-sm text-ink">
            {option.name}
            {option.ratingAvg != null ? ` · ★ ${option.ratingAvg.toFixed(1)}` : ""}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
