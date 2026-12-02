import type { Metadata } from "next";
import { CategoryChipRow } from "@/components/ui/category-chip";
import { SearchField } from "@/components/app/search-field";
import { SectionHeader } from "@/components/ui/section-header";
import { ServiceCard } from "@/components/app/service-card";
import { listCategories, searchServices } from "@/features/catalog/catalog";
import { localBusinessJsonLd } from "@/features/catalog/json-ld";
import { brand } from "@/config/brand";
import { en } from "@/i18n/en";

export const revalidate = 300;

export const metadata: Metadata = {
  title: { absolute: `${brand.name} — ${brand.tagline}` },
  description: brand.shortDescription,
  alternates: { canonical: "/" },
};

export default async function HomePage() {
  const [categories, popular] = await Promise.all([
    listCategories(),
    searchServices({ limit: 6 }),
  ]);

  const origin = process.env.APP_ORIGIN ?? "http://localhost:3001";

  return (
    <div className="flex flex-col">
      <script
        type="application/ld+json"
        // Structured data only; no user input is interpolated.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessJsonLd(origin)) }}
      />

      <section className="container-page flex flex-col gap-5 pt-8 pb-10 md:gap-6 md:pt-16 md:pb-16">
        <p className="mono-label">{en.catalog.eyebrow}</p>
        <h1 className="max-w-[18ch] font-display text-[32px] leading-[36px] font-semibold text-ink md:text-[56px] md:leading-[60px]">
          {en.home.headline}
        </h1>
        <p className="max-w-[42ch] text-body text-ink-2 md:text-[18px]">{en.home.subhead}</p>
        <div className="max-w-[38rem]">
          <SearchField
            label={en.home.searchLabel}
            placeholder={en.home.searchPlaceholder}
            size="lg"
          />
        </div>
        <ul className="flex flex-wrap gap-2">
          {en.home.trust.map((item) => (
            <li
              key={item}
              className="inline-flex min-h-9 items-center rounded-pill border border-line bg-surface px-3 text-body-sm text-ink-2"
            >
              {item}
            </li>
          ))}
        </ul>
      </section>

      <section className="container-page flex flex-col gap-4 pb-10 md:pb-16">
        <SectionHeader
          eyebrow={en.home.categoriesEyebrow}
          title={en.home.categoriesTitle}
        />
        <CategoryChipRow categories={categories} />
      </section>

      <section className="container-page flex flex-col gap-4 pb-12 md:pb-20">
        <SectionHeader
          eyebrow={en.catalog.popularEyebrow}
          title={en.catalog.popularTitle}
          href="/services"
          linkLabel={en.catalog.browseAll}
        />
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {popular.map((service) => (
            <li key={service.slug} className="flex">
              <div className="flex w-full">
                <ServiceCard service={service} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
