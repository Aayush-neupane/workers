import Link from "next/link";
import { dict } from "@/i18n/server";

/** 44px category chip. Selection is a link state, so it works without JS. */
export function CategoryChip({
  slug,
  label,
  selected = false,
}: {
  slug?: string;
  label: string;
  selected?: boolean;
}) {
  const href = slug ? `/services?category=${encodeURIComponent(slug)}` : "/services";

  return (
    <Link
      href={href as never}
      aria-current={selected ? "page" : undefined}
      className={`inline-flex min-h-11 shrink-0 items-center rounded-pill border px-4 text-body-sm ${
        selected
          ? "border-brand-700 bg-brand-700 font-medium text-white"
          : "border-line bg-surface text-ink-2"
      }`}
    >
      {label}
    </Link>
  );
}

export async function CategoryChipRow({
  categories,
  activeSlug,
}: {
  categories: Array<{ slug: string; name: string }>;
  activeSlug?: string;
}) {
  const t = await dict();
  return (
    <div className="-mx-[var(--layout-gutter-mobile)] overflow-x-auto px-[var(--layout-gutter-mobile)] md:mx-0 md:px-0">
      <ul className="flex w-max gap-2 md:w-auto md:flex-wrap">
        <li>
          <CategoryChip label={t.catalog.allCategories} selected={!activeSlug} />
        </li>
        {categories.map((category) => (
          <li key={category.slug}>
            <CategoryChip
              slug={category.slug}
              label={category.name}
              selected={activeSlug === category.slug}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
