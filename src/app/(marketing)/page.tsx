import type { Metadata } from "next";
import Link from "next/link";
import { CategoryCard } from "@/components/app/category-card";
import { SearchField } from "@/components/app/search-field";
import { ServiceCard } from "@/components/app/service-card";
import { CtaBand } from "@/components/marketing/cta-band";
import { FaqList } from "@/components/marketing/faq-list";
import { HowItWorksSteps } from "@/components/marketing/steps";
import { Card } from "@/components/ui/card";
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

  return (
    <div className="flex flex-col">
      <script
        type="application/ld+json"
        // Structured data only; no user input is interpolated.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessJsonLd(origin)) }}
      />

      <section className="border-b border-line">
        <div className="container-page grid gap-8 pt-8 pb-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-end lg:gap-12 lg:pt-14 lg:pb-16">
          <div className="flex flex-col gap-5">
            <p className="mono-label">{en.catalog.eyebrow}</p>
            <h1 className="max-w-[18ch] font-display text-[32px] leading-[36px] font-semibold text-ink md:text-[56px] md:leading-[60px]">
              {en.home.headline}
            </h1>
            <p className="max-w-[46ch] text-body text-ink-2 md:text-[18px] md:leading-[26px]">
              {en.home.subhead}
            </p>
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
            <p className="text-caption text-muted lg:hidden">{en.home.heroNote}</p>
          </div>

          <Card className="hidden flex-col gap-3 lg:flex">
            <p className="mono-label">{en.home.heroCardEyebrow}</p>
            <h2 className="font-display text-heading text-ink">{en.home.heroCardTitle}</h2>
            <ul className="flex flex-col gap-2">
              {en.home.heroCardItems.map((item) => (
                <li key={item} className="flex items-start gap-2 text-body-sm text-ink-2">
                  <span
                    aria-hidden="true"
                    className="mt-[7px] size-1.5 shrink-0 rounded-pill bg-brick-500"
                  />
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-1 border-t border-line pt-3 text-caption text-muted">
              {en.home.heroNote}
            </p>
          </Card>
        </div>
      </section>

      <section className="section-lazy container-page flex flex-col gap-4 py-10 md:py-16">
        <SectionHeader eyebrow={en.home.categoriesEyebrow} title={en.home.categoriesTitle} />
        <p className="max-w-[60ch] text-body-sm text-ink-2">{en.home.categoriesIntro}</p>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <li key={category.slug} className="flex">
              <CategoryCard
                slug={category.slug}
                name={category.name}
                summary={category.summary}
                services={counts[category.slug] ?? 0}
              />
            </li>
          ))}
        </ul>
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
              <li key={service.slug} className="flex">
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
                className="flex flex-col gap-1 rounded-card border border-line bg-paper p-4"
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
          <Rating value={reviews.average} count={reviews.count} />
          <ul className="grid gap-3 md:grid-cols-3">
            {reviews.reviews.map((review) => (
              <li
                key={`${review.serviceSlug}-${review.createdAt}`}
                className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4"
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
                className="flex aspect-square items-center justify-center rounded-control border border-line bg-surface font-mono text-body-sm text-ink-2"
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
