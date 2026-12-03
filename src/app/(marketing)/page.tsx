import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CategoryIcon } from "@/components/app/category-icon";
import { SearchField } from "@/components/app/search-field";
import { CtaBand } from "@/components/marketing/cta-band";
import { Ticker } from "@/components/marketing/ticker";
import { Price } from "@/components/ui/price";
import { brand } from "@/config/brand";
import {
  countActiveServicesByCategory,
  searchServices,
  type CatalogService,
} from "@/features/catalog/catalog";
import { localBusinessJsonLd } from "@/features/catalog/json-ld";
import { getPublicReviewSummary } from "@/features/reviews/reviews";
import { en, fill } from "@/i18n/en";
import { priceLabel } from "@/lib/money";

export const revalidate = 300;

export const metadata: Metadata = {
  title: { absolute: `${brand.name} — ${brand.tagline}` },
  description: brand.shortDescription,
  alternates: { canonical: "/" },
};

const WARDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export default async function HomePage() {
  const [services, counts, reviews] = await Promise.all([
    searchServices({ limit: 50 }),
    countActiveServicesByCategory(),
    getPublicReviewSummary(3),
  ]);

  const origin = process.env.APP_ORIGIN ?? "http://localhost:3001";
  const serviceCount = Object.values(counts).reduce((total, count) => total + count, 0);
  const heroService = services.find((service) => service.pricingModel === "FIXED") ?? services[0];
  // Six names are enough for the ticker; the track renders them twice.
  const tickerItems = services.slice(0, 6).map((service) => service.name);
  const bookInstead = services.slice(0, 4);
  const rating = reviews.average;
  const reviewCount = reviews.count;

  const byCategory = new Map<string, CatalogService[]>();
  for (const service of services) {
    const list = byCategory.get(service.category.slug) ?? [];
    list.push(service);
    byCategory.set(service.category.slug, list);
  }

  return (
    <div className="flex flex-col">
      <script
        type="application/ld+json"
        // Structured data only; no user input is interpolated.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessJsonLd(origin)) }}
      />

      <section className="hero-wash relative overflow-hidden border-b border-line">
        <div
          aria-hidden="true"
          className="blob pointer-events-none absolute -top-40 left-1/2 size-[24rem] -translate-x-1/2 rounded-full bg-brick-100 blur-3xl"
        />
        <div className="container-page relative grid gap-8 py-8 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:items-center md:gap-12 md:py-14">
          <div className="flex flex-col items-start gap-5">
            <h1 className="display-xl max-w-[20ch] font-display font-semibold text-ink">
              {en.home.headline}
            </h1>
            <p className="max-w-[46ch] text-body text-ink-2">{en.home.subhead}</p>

            <div className="hero-search stagger w-full max-w-[38rem] p-2">
              <SearchField
                label={en.home.searchLabel}
                placeholder={en.home.searchPlaceholder}
                submitLabel={en.home.searchAction}
                size="lg"
              />
            </div>
            <p className="-mt-2 text-caption text-muted">{en.home.searchNote}</p>

            <ul className="flex flex-wrap items-center gap-x-5 gap-y-1 text-body-sm text-ink-2">
              {rating !== null && reviewCount > 0 ? (
                <li className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="text-brick-500">
                    ★
                  </span>
                  <span className="font-semibold text-ink">{rating.toFixed(1)}</span>
                  <span>{fill(en.home.ratingFrom, { count: reviewCount })}</span>
                </li>
              ) : null}
              <li>{fill(en.catalog.resultCount, { count: serviceCount })}</li>
              <li>
                {WARDS.length} {en.home.stats.wards}
              </li>
            </ul>
          </div>

          <div className="relative">
            <div className="photo-frame relative aspect-[4/3] w-full">
              <Image
                src="/images/hero-home.jpg"
                alt={en.home.heroImageAlt}
                fill
                priority
                sizes="(max-width: 767px) 92vw, (max-width: 1200px) 46vw, 540px"
                className="object-cover"
              />
              <span className="absolute top-3 left-3 inline-flex min-h-8 items-center rounded-pill bg-surface/95 px-3 text-caption font-medium text-ink">
                {en.home.heroPhotoTag}
              </span>
            </div>

            {heroService ? (
              <div className="float-card absolute right-3 bottom-3 left-3 flex flex-col gap-1 p-3">
                <p className="mono-label">{heroService.category.name}</p>
                <p className="font-display text-heading text-ink">{heroService.name}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Price
                    paisa={heroService.basePricePaisa}
                    pricingModel={heroService.pricingModel}
                  />
                  <Link
                    href={`/services/${heroService.slug}`}
                    prefetch={false}
                    className="press inline-flex min-h-11 items-center text-body-sm font-medium text-ink underline underline-offset-4"
                  >
                    {en.home.heroPhotoAction}
                  </Link>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <section className="section-lazy border-b border-line">
        <div className="container-page py-10 md:py-16">
          <div className="grid gap-6 rounded-sheet border border-line bg-surface p-5 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] md:gap-10 md:p-8">
            <div className="flex flex-col items-start gap-4">
              <span className="inline-flex min-h-8 items-center rounded-pill bg-brick-100 px-3 text-caption font-semibold text-brand-900">
                {en.home.bookInstead.eyebrow}
              </span>
              <h2 className="max-w-[22ch] display-lg font-display text-ink">
                {en.home.bookInstead.title}
              </h2>
              <p className="max-w-[46ch] text-body-sm text-ink-2">
                {en.home.bookInstead.body}
              </p>
              <ul className="flex flex-col gap-2 text-body-sm text-ink">
                {en.home.bookInstead.points.map((point) => (
                  <li key={point} className="flex items-start gap-2">
                    <span aria-hidden="true" className="text-brick-500">
                      ✓
                    </span>
                    {point}
                  </li>
                ))}
              </ul>
              <Link
                href="/how-it-works"
                prefetch={false}
                className="inline-flex min-h-11 w-fit items-center text-body-sm font-medium text-ink underline underline-offset-4"
              >
                {en.home.bookInstead.how}
              </Link>
            </div>

            <div className="flex flex-col gap-2">
              <h3 className="mono-label">{en.home.bookInstead.servicesTitle}</h3>
              <ul className="flex flex-col">
                {bookInstead.map((service) => (
                  <li key={service.slug}>
                    <Link
                      href={`/services/${service.slug}`}
                      prefetch={false}
                      className="group flex min-h-12 items-center justify-between gap-3 border-b border-line py-2 text-body-sm text-ink last:border-b-0"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-brick-100 text-brick-500">
                          <CategoryIcon slug={service.category.slug} />
                        </span>
                        <span className="truncate underline-offset-4 group-hover:underline">
                          {service.name}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-caption tabular text-ink-2">
                        {priceLabel(service.pricingModel, service.basePricePaisa)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link
                href="/services"
                prefetch={false}
                className="inline-flex min-h-11 items-center text-body-sm text-ink-2 underline underline-offset-4"
              >
                {en.home.bookInstead.seeAll}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="section-lazy border-b border-line">
        <div className="container-page flex flex-col gap-6 py-10 md:py-16">
          <h2 className="max-w-[24ch] display-lg font-display text-ink">
            {en.home.whyTitle}
          </h2>
          <ul className="grid gap-6 md:grid-cols-3 md:gap-8">
            {en.home.why.map((item, index) => (
              <li
                key={item.title}
                className="reveal flex flex-col gap-3 border-t border-line pt-4"
              >
                <span className="flex size-10 items-center justify-center rounded-control bg-brick-100 text-brick-500">
                  <WhyIcon index={index} />
                </span>
                <h3 className="font-display text-heading text-ink">{item.title}</h3>
                <p className="max-w-[38ch] text-body-sm text-ink-2">{item.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section-lazy border-b border-line">
        <div className="container-page flex flex-col gap-6 py-10 md:py-16">
          <div className="flex flex-col gap-1">
            <h2 className="display-lg font-display text-ink">
              {en.home.exploreTitle}
            </h2>
            <p className="max-w-[52ch] text-body-sm text-ink-2">{en.home.exploreIntro}</p>
          </div>

          <div className="grid gap-8 md:grid-cols-3">
            {en.home.exploreGroups.map((group) => {
              const groupServices = group.categories.flatMap(
                (slug) => byCategory.get(slug) ?? [],
              );

              return (
                <div key={group.title} className="flex flex-col gap-2">
                  <h3 className="font-display text-heading text-ink">{group.title}</h3>
                  <p className="text-body-sm text-ink-2">{group.body}</p>
                  <ul className="mt-1 flex flex-col">
                    {groupServices.slice(0, 4).map((service) => (
                      <li key={service.slug}>
                        <Link
                          href={`/services/${service.slug}`}
                          prefetch={false}
                          className="group flex min-h-11 items-center justify-between gap-3 border-b border-line text-body-sm text-ink"
                        >
                          <span className="truncate underline-offset-4 group-hover:underline">
                            {service.name}
                          </span>
                          <span className="shrink-0 font-mono text-caption tabular text-muted">
                            {priceLabel(service.pricingModel, service.basePricePaisa)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={`/services?category=${group.categories[0]}`}
                    prefetch={false}
                    className="inline-flex min-h-11 items-center text-body-sm text-ink-2 underline underline-offset-4"
                  >
                    {fill(en.home.exploreAll, { category: group.title })}
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <Ticker label={en.home.tickerLabel} items={tickerItems} />

      <section className="section-lazy border-b border-line">
        <div className="container-page flex flex-col gap-6 py-10 md:py-16">
          <div className="flex flex-col gap-1">
            <h2 className="display-lg font-display text-ink">
              {en.home.resourcesTitle}
            </h2>
            <p className="max-w-[52ch] text-body-sm text-ink-2">{en.home.resourcesIntro}</p>
          </div>
          <ul className="grid gap-3 md:grid-cols-3">
            {en.home.resources.map((item) => (
              <li key={item.href} className="reveal flex">
                <Link
                  href={item.href}
                  prefetch={false}
                  className="lift press flex w-full flex-col gap-2 rounded-card border border-line bg-surface p-5"
                >
                  <h3 className="font-display text-heading text-ink">{item.title}</h3>
                  <p className="text-body-sm text-ink-2">{item.body}</p>
                  <span className="mt-auto inline-flex min-h-11 items-center text-body-sm font-medium text-ink underline underline-offset-4">
                    {item.action}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section-lazy border-b border-line bg-surface-2">
        <div className="container-page grid gap-6 py-10 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:items-center md:py-16">
          <div className="flex flex-col gap-2">
            <p className="mono-label">{en.home.areaEyebrow}</p>
            <h2 className="display-lg font-display text-ink">
              {en.home.areaTitle}
            </h2>
            <p className="max-w-[46ch] text-body-sm text-ink-2">{en.home.areaBody}</p>
            <p className="text-caption text-muted">{en.home.wardNote}</p>
          </div>
          <ul className="grid max-w-[22rem] grid-cols-5 gap-2">
            {WARDS.map((ward) => (
              <li
                key={ward}
                className="lift flex aspect-square items-center justify-center rounded-control border border-line bg-surface font-mono text-body-sm tabular text-ink-2"
              >
                {String(ward).padStart(2, "0")}
                <span className="sr-only"> Ward {ward}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <CtaBand
        title={en.home.ctaTitle}
        body={en.home.ctaBody}
        href="/services"
        label={en.home.ctaAction}
      />
    </div>
  );
}

function WhyIcon({ index }: { index: number }) {
  const paths = [
    "M13 3 5 13h5l-1 8 8-10h-5l1-8Z",
    "M12 3.5 5 6.2V11c0 4.3 2.9 7.9 7 9.3 4.1-1.4 7-5 7-9.3V6.2L12 3.5Z",
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-1 12.5-3.2-3.2 1.4-1.4L11 12.7l4.8-4.8 1.4 1.4L11 15.5Z",
  ];

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-5"
    >
      <path d={paths[index] ?? paths[0]} />
    </svg>
  );
}
