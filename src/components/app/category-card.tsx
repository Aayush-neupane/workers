import Link from "next/link";
import { CategoryIcon } from "@/components/app/category-icon";
import { en, fill } from "@/i18n/en";

/** Thumbtack-style category tile: icon, name, how many services it holds. */
export function CategoryCard({
  slug,
  name,
  services,
}: {
  slug: string;
  name: string;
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
      className="lift press flex w-full flex-col gap-3 rounded-card border border-line bg-surface p-[var(--layout-card-padding-mobile)] md:p-[var(--layout-card-padding-desktop)]"
    >
      <span className="flex size-11 items-center justify-center rounded-control bg-brick-100 text-brick-500 transition-colors duration-[var(--motion-fast)]">
        <CategoryIcon slug={slug} />
      </span>
      <span className="flex flex-col gap-1">
        <span className="font-display text-heading text-ink">{name}</span>
        <span className="mono-label">{countLabel}</span>
      </span>
    </Link>
  );
}
