import Link from "next/link";
import { en, fill } from "@/i18n/en";

export function CategoryCard({
  slug,
  name,
  summary,
  services,
}: {
  slug: string;
  name: string;
  summary: string;
  services: number;
}) {
  const countLabel =
    services === 1
      ? en.home.categoryService
      : fill(en.home.categoryServices, { count: services });

  return (
    <Link
      href={`/categories/${slug}`}
      prefetch={false}
      className="flex w-full flex-col gap-2 rounded-card border border-line bg-surface p-[var(--layout-card-padding-mobile)] transition-colors duration-[var(--motion-fast)] hover:border-line-strong md:p-[var(--layout-card-padding-desktop)]"
    >
      <span className="flex items-start justify-between gap-3">
        <h3 className="font-display text-heading text-ink">{name}</h3>
        <span className="mono-label shrink-0 pt-1">{countLabel}</span>
      </span>
      <span className="text-body-sm text-ink-2">{summary}</span>
    </Link>
  );
}
