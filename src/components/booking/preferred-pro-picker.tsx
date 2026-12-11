"use client";

import { useEffect, useState } from "react";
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

  useEffect(() => {
    let cancelled = false;
    void getJson<{ favorites: Favorite[] }>("/api/v1/favorites")
      .then((result) => {
        if (cancelled || !result.ok) return;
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
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [serviceSlug, initialPro]);

  if (!options || options.length === 0) return null;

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
