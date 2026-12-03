import type { Metadata } from "next";
import Link from "next/link";
import { CategoryCard } from "@/components/app/category-card";
import { SearchField } from "@/components/app/search-field";
import { ServiceCard } from "@/components/app/service-card";
import { CtaBand } from "@/components/marketing/cta-band";
import { FaqList } from "@/components/marketing/faq-list";
import { StatStrip } from "@/components/marketing/stat-strip";
import { HowItWorksSteps } from "@/components/marketing/steps";
import { Ticker } from "@/components/marketing/ticker";
import { Rating } from "@/components/ui/rating";
import { SectionHeader } from "@/components/ui/section-header";
import { brand } from "@/config/brand";
import {
  countActiveServicesByCategory,
  listCategories,
  searchServices,
} from "@/features/catalog/catalog";
import { localBusinessJsonLd } from "@/features/catalog/json-ld";
import { getPublicReviewSummary } from "@/features/reviews/reviews";
import { en } from "@/i18n/en";
import { formatDateTime } from "@/lib/time";

export const revalidate = 300;

export const metadata: Metadata = {
  title: { absolute: `${brand.name} — ${brand.tagline}` },
  description: brand.shortDescription,
  alternates: { canonical: "/" },
};

const WARDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export default async function HomePage() {
  const [categories, popular, counts, reviews] = await Promise.all([
    listCategories(),
    searchServices({ limit: 6 }),
    countActiveServicesByCategory(),
    getPublicReviewSummary(3),
  ]);

  const origin = process.env.APP_ORIGIN ?? "http://localhost:3001";
  const serviceCount = Object.values(counts).reduce((total, count) => total + count, 0);
  // Four names are enough for the ticker; the track renders them twice.
  const tickerItems = popular.slice(0, 4).map((service) => service.name);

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
          className="blob pointer-events-none absolute -top-44 left-1/2 size-[26rem] -translate-x-1/2 rounded-full bg-brick-100 blur-3xl"
        />
        <div className="container-page relative flex flex-col items-center gap-5 py-10 text-center md:gap-6 md:py-16">
          <p className="mono-label flex items-center gap-2">
            <span className="live-dot" aria-hidden="true" />
            {en.catalog.eyebrow}
          </p>
          <h1 className="max-w-[18ch] font-display text-[34px] leading-[38px] font-semibold text-ink md:text-[56px] md:leading-[60px]">
            {en.home.headline}
          </h1>
          <p className="max-w-[48ch] text-body text-ink-2 md:text-[18px] md:leading-[26px]">
            {en.home.subhead}
          </p>

          <div className="hero-search stagger mt-1 flex w-full max-w-[38rem] flex-col gap-2 p-2 md:flex-row md:items-center">
            <span className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-control bg-surface-2 px-3 text-body-sm text-ink-2">
              <span aria-hidden="true" className="size-1.5 rounded-pill bg-brick-500" />
              {en.home.heroLocation}
            </span>
            <div className="min-w-0 flex-1">
              <SearchField
                label={en.home.searchLabel}
                placeholder={en.home.searchPlaceholder}
                size="lg"
              />
            </div>
          </div>

          <ul className="flex flex-wrap justify-center gap-2">
            {en.home.trust.map((item) => (
              <li
                key={item}
                className="inline-flex min-h-9 items-center rounded-pill border border-line bg-surface px-3 text-body-sm text-ink-2 transition-colors duration-[var(--motion-fast)] hover:border-line-strong"
              >
                {item}
              </li>
            ))}
          </ul>
          <p className="text-caption text-muted">{en.home.heroNote}</p>
        </div>
      </section>

      <Ticker label={en.home.tickerLabel} items={tickerItems} />

      <section className="container-page flex flex-col gap-4 py-10 md:py-14">
        <SectionHeader eyebrow={en.home.categoriesEyebrow} title={en.home.categoriesTitle} />
        <p className="max-w-[60ch] text-body-sm text-ink-2">{en.home.categoriesIntro}</p>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {categories.map((category) => (
            <li key={category.slug} className="reveal flex">
              <CategoryCard
                slug={category.slug}
                name={category.name}
                services={counts[category.slug] ?? 0}
              />
            </li>
          ))}
        </ul>
      </section>

      <section className="container-page pt-8 md:pt-12">
        <StatStrip
          stats={[
            { value: String(serviceCount), label: en.home.stats.services },
            { value: String(categories.length), label: en.home.stats.categories },
            { value: String(WARDS.length), label: en.home.stats.wards },
            { value: "6", label: en.home.stats.days },
          ]}
        />
      </section>

      <section className="section-lazy border-y border-line bg-surface-2">
        <div className="container-page flex flex-col gap-4 py-10 md:py-16">
          <SectionHeader
            eyebrow={en.catalog.popularEyebrow}
            title={en.catalog.popularTitle}
            href="/services"
            linkLabel={en.catalog.browseAll}
          />
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {popular.map((service) => (
              <li key={service.slug} className="reveal flex">
                <ServiceCard service={service} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section-lazy container-page flex flex-col gap-4 py-10 md:py-16">
        <SectionHeader
          eyebrow={en.home.howEyebrow}
          title={en.home.howTitle}
          href="/how-it-works"
          linkLabel={en.home.howLink}
        />
        <HowItWorksSteps />
      </section>

      <section className="section-lazy border-y border-line bg-surface">
        <div className="container-page grid gap-6 py-10 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] md:gap-10 md:py-14">
          <div className="flex flex-col gap-2">
            <p className="mono-label">{en.home.proofsEyebrow}</p>
            <h2 className="font-display text-title text-ink">{en.home.proofsTitle}</h2>
            <p className="max-w-[46ch] text-body-sm text-ink-2">{en.home.proofsIntro}</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {en.home.proofs.map((proof) => (
              <li
                key={proof.title}
                className="reveal flex flex-col gap-1 rounded-card border border-line bg-paper p-4"
              >
                <h3 className="font-display text-heading text-ink">{proof.title}</h3>
                <p className="text-body-sm text-ink-2">{proof.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {reviews.reviews.length > 0 && reviews.average !== null ? (
        <section className="section-lazy container-page flex flex-col gap-4 py-10 md:py-16">
          <SectionHeader eyebrow={en.home.reviewsEyebrow} title={en.home.reviewsTitle} />
          <p className="max-w-[52ch] text-body-sm text-ink-2">{en.home.reviewsBody}</p>
          <Rating value={reviews.average} count={reviews.count} />
          <ul className="-mx-[var(--layout-gutter-mobile)] flex snap-x snap-mandatory gap-3 overflow-x-auto px-[var(--layout-gutter-mobile)] pb-2 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
            {reviews.reviews.map((review) => (
              <li
                key={`${review.serviceSlug}-${review.createdAt}`}
                className="lift flex min-w-[80%] snap-start flex-col gap-2 rounded-card border border-line bg-surface p-4 md:min-w-0"
              >
                <p className="text-body-sm">
                  <span aria-hidden="true" className="text-brick-500">
                    {"★".repeat(review.rating)}
                  </span>
                  <span aria-hidden="true" className="text-line-strong">
                    {"★".repeat(5 - review.rating)}
                  </span>
                  <span className="sr-only">Rated {review.rating} out of 5</span>
                </p>
                <p className="text-body-sm text-ink">{review.text}</p>
                <div className="mt-auto flex flex-col gap-1 pt-2">
                  <Link
                    href={`/services/${review.serviceSlug}` as never}
                    className="inline-flex min-h-11 items-center text-body-sm text-ink-2 underline underline-offset-4"
                  >
                    {review.serviceName}
                  </Link>
                  <span className="text-caption text-muted">
                    {formatDateTime(new Date(review.createdAt))}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="section-lazy border-y border-line bg-surface-2">
        <div className="container-page grid gap-6 py-10 md:grid-cols-2 md:items-start md:py-14">
          <div className="flex flex-col gap-2">
            <p className="mono-label">{en.home.areaEyebrow}</p>
            <h2 className="font-display text-title text-ink">{en.home.areaTitle}</h2>
            <p className="max-w-[46ch] text-body-sm text-ink-2">{en.home.areaBody}</p>
            <p className="text-caption text-muted">{en.home.areaNote}</p>
          </div>
          <ul className="grid max-w-[22rem] grid-cols-5 gap-2">
            {WARDS.map((ward) => (
              <li
                key={ward}
                className="lift flex aspect-square items-center justify-center rounded-control border border-line bg-surface font-mono text-body-sm text-ink-2"
              >
                {String(ward).padStart(2, "0")}
                <span className="sr-only"> Ward {ward}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section-lazy container-page flex flex-col gap-4 py-10 md:py-16">
        <SectionHeader
          eyebrow={en.home.faqEyebrow}
          title={en.home.faqTitle}
          href="/help"
          linkLabel={en.home.faqLink}
        />
        <div className="max-w-[48rem]">
          <FaqList items={en.home.faq} />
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
