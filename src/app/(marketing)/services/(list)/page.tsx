import type { Metadata } from "next";
import Link from "next/link";
import { SearchField } from "@/components/app/search-field";
import { ServiceCard } from "@/components/app/service-card";
import { CategoryChipRow } from "@/components/ui/category-chip";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClasses } from "@/components/ui/button";
import { serviceQuerySchema } from "@/contracts/catalog";
import { listCategories, searchServices } from "@/features/catalog/catalog";
import { fill } from "@/i18n/en";
import { dict } from "@/i18n/server";
import { getAdminSettings } from "@/features/admin/settings";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Services",
  description: "Fixed prices, verified pros, cash on completion.",
  alternates: { canonical: "/services" },
};

type SearchParams = Promise<{ q?: string; category?: string }>;

export default async function ServicesPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await dict();
  const params = await searchParams;
  const parsed = serviceQuerySchema.safeParse(params);
  const query = parsed.success ? (parsed.data.q ?? "") : "";
  const categorySlug = parsed.success ? parsed.data.category : undefined;

  const [categories, services, settings] = await Promise.all([
    listCategories(),
    searchServices({ query, categorySlug }),
    getAdminSettings(),
  ]);

  const activeCategory = categories.find((category) => category.slug === categorySlug);

  return (
    <div className="flex flex-col">
      <section className="border-b border-line bg-brick-100/60">
        <div className="container-page flex flex-col gap-4 py-8 md:py-12">
          <nav aria-label="Breadcrumb" className="text-body-sm text-ink-2">
            <ol className="flex flex-wrap items-center gap-2">
              <li>
                <Link href="/" className="inline-flex min-h-11 items-center px-2 -mx-2 underline underline-offset-4">
                  {t.breadcrumb.home}
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="inline-flex min-h-11 items-center">{t.breadcrumb.services}</li>
            </ol>
          </nav>
          <div className="flex flex-col gap-2">
            <h1 className="display-xl font-semibold text-ink">
              {activeCategory
                ? fill(t.catalog.categoryInCity, { name: activeCategory.name, city: settings.city.name })
                : t.catalog.title}
            </h1>
            <p className="max-w-[52ch] text-body text-ink-2">
              {activeCategory ? activeCategory.summary : t.catalog.intro}
            </p>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-caption text-muted">
              {t.catalog.trust.map((item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="size-3.5 text-success"
                  >
                    <path d="m5 12 4 4 10-10" />
                  </svg>
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="max-w-[560px]">
            <SearchField defaultValue={query} />
          </div>
        </div>
      </section>

      <div className="container-page flex flex-col gap-5 py-8 md:py-12">
        <CategoryChipRow categories={categories} activeSlug={categorySlug} />

        <p aria-live="polite" className="text-body-sm text-muted">
          {fill(t.catalog.resultCount, { count: services.length })}
        </p>

        {services.length === 0 ? (
          <div className="flex max-w-[38rem] flex-col gap-4">
            <EmptyState
              title={fill(t.catalog.noResultsTitle, { query: query || "that search" })}
              body={t.catalog.noResultsBody}
            />
            <div className="flex flex-wrap gap-3">
              <Link href="/services" className={buttonClasses("secondary", "sm")}>
                {t.catalog.clearSearch}
              </Link>
              <Link href="/" className={buttonClasses("ghost", "sm")}>
                {t.catalog.browseCategories}
              </Link>
            </div>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service, index) => (
              <li key={service.slug} className="flex">
                <ServiceCard service={service} priority={index === 0} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
