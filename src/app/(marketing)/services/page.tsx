import type { Metadata } from "next";
import Link from "next/link";
import { SearchField } from "@/components/app/search-field";
import { ServiceCard } from "@/components/app/service-card";
import { CategoryChipRow } from "@/components/ui/category-chip";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClasses } from "@/components/ui/button";
import { serviceQuerySchema } from "@/contracts/catalog";
import { listCategories, searchServices } from "@/features/catalog/catalog";
import { en, fill } from "@/i18n/en";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Services",
  description: en.catalog.intro,
  alternates: { canonical: "/services" },
};

type SearchParams = Promise<{ q?: string; category?: string }>;

export default async function ServicesPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const parsed = serviceQuerySchema.safeParse(params);
  const query = parsed.success ? (parsed.data.q ?? "") : "";
  const categorySlug = parsed.success ? parsed.data.category : undefined;

  const [categories, services] = await Promise.all([
    listCategories(),
    searchServices({ query, categorySlug }),
  ]);

  const activeCategory = categories.find((category) => category.slug === categorySlug);

  return (
    <div className="container-page flex flex-col gap-6 py-8 md:py-12">
      <div className="flex flex-col gap-2">
        <p className="mono-label">{en.catalog.eyebrow}</p>
        <h1 className="font-display text-display-lg text-ink">
          {activeCategory ? `${activeCategory.name} in Damak` : en.catalog.title}
        </h1>
        <p className="max-w-[52ch] text-body text-ink-2">
          {activeCategory ? activeCategory.summary : en.catalog.intro}
        </p>
      </div>

      <div className="max-w-[38rem]">
        <SearchField defaultValue={query} />
      </div>

      <CategoryChipRow categories={categories} activeSlug={categorySlug} />

      <p aria-live="polite" className="text-body-sm text-muted">
        {fill(en.catalog.resultCount, { count: services.length })}
      </p>

      {services.length === 0 ? (
        <div className="flex max-w-[38rem] flex-col gap-4">
          <EmptyState
            title={fill(en.catalog.noResultsTitle, { query: query || "that search" })}
            body={en.catalog.noResultsBody}
          />
          <div className="flex flex-wrap gap-3">
            <Link href="/services" className={buttonClasses("secondary", "sm")}>
              {en.catalog.clearSearch}
            </Link>
            <Link href="/" className={buttonClasses("ghost", "sm")}>
              {en.catalog.browseCategories}
            </Link>
          </div>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((service) => (
            <li key={service.slug} className="flex">
              <div className="flex w-full">
                <ServiceCard service={service} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
