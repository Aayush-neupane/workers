import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { HeroSearch } from "@/components/app/hero-search";
import { CategoryShowcase } from "@/components/marketing/category-showcase";
import { HeroCarousel } from "@/components/marketing/hero-carousel";
import { FestivalBand } from "@/components/marketing/festival-band";
import { CtaBand } from "@/components/marketing/cta-band";
import { AppPromo } from "@/components/marketing/app-promo";
import { HowItWorksBand } from "@/components/marketing/how-it-works-band";
import { PriceMenu } from "@/components/marketing/price-menu";
import { Reveal } from "@/components/marketing/reveal";
import { TrustRail } from "@/components/marketing/trust-rail";
import { Rating } from "@/components/ui/rating";
import { getAdminSettings } from "@/features/admin/settings";
import { brand } from "@/config/brand";
import { photos, servicePhoto } from "@/config/photos";
import { searchServices, type CatalogService } from "@/features/catalog/catalog";
import { jsonLdHtml, localBusinessJsonLd } from "@/features/catalog/json-ld";
import { getPublicReviewSummary } from "@/features/reviews/reviews";
import { fill } from "@/i18n/en";
import { dict } from "@/i18n/server";
import { priceLabel } from "@/lib/money";

export const revalidate = 300;

export const metadata: Metadata = {
  title: { absolute: `${brand.name} — ${brand.tagline}` },
  description: brand.shortDescription,
  alternates: { canonical: "/" },
};

export default async function HomePage() {
  const t = await dict();
  const [services, reviews, settings] = await Promise.all([
    searchServices({ limit: 50 }),
    getPublicReviewSummary(3),
    getAdminSettings(),
  ]);
  const wards = settings.wards;

  const origin = process.env.APP_ORIGIN ?? "http://localhost:3001";
  const heroService =
    services.find((service) => service.pricingModel === "FIXED") ?? services[0] ?? null;
  const rating = reviews.average;
  const reviewCount = reviews.count;

  const byCategory = new Map<string, CatalogService[]>();
  for (const service of services) {
    const list = byCategory.get(service.category.slug) ?? [];
    list.push(service);
    byCategory.set(service.category.slug, list);
  }

  const showcaseCategories = [...byCategory.entries()].map(([slug, list]) => ({
    slug,
    name: list[0]?.category.name ?? slug,
    services: list.map((service) => ({
      slug: service.slug,
      name: service.name,
      categorySlug: slug,
      categoryName: service.category.name,
      image: servicePhoto(service.slug, slug),
      price: priceLabel(service.pricingModel, service.basePricePaisa),
    })),
  }));

  const priceServices = services
    .filter(
      (service) =>
        service.pricingModel !== "INSPECTION_QUOTE" && service.pricingModel !== "CUSTOM_QUOTE",
    )
    .slice(0, 8);

  const paintingService = services.find((service) => service.category.slug === "painting");
  const cleaningService =
    services.find((service) => service.slug === "two-bhk-deep-clean") ??
    services.find((service) => service.category.slug === "cleaning");

  const heroSlides = [
    {
      service: heroService,
      image: photos.hero,
      alt: t.home.heroImageAlt,
    },
    {
      service: paintingService,
      image: photos.projectRefresh,
      alt: "A bright living room with a sofa, coffee table and soft daylight",
    },
    {
      service: cleaningService,
      image: photos.closing,
      alt: "A quiet living room with a fireplace at dusk",
    },
  ].flatMap(({ service, image, alt }) =>
    service
      ? [
          {
            image,
            alt,
            category: service.category.name,
            name: service.name,
            price: priceLabel(service.pricingModel, service.basePricePaisa),
            href: `/services/${service.slug}`,
          },
        ]
      : [],
  );

  return (
    <div className="flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(localBusinessJsonLd(origin)) }}
      />

      <section className="relative border-b border-line">
        <HeroCarousel slides={heroSlides} />

        <div className="hero-stage relative md:flex md:items-center">
          <div className="container-marketing py-7 md:py-20">
            <div className="stagger flex max-w-[590px] flex-col gap-5">
              <h1 className="text-[36px] leading-[1.06] font-semibold tracking-[-0.045em] text-ink md:text-[52px] md:leading-[1.02] md:text-white">
                {t.home.headline}
              </h1>
              <p className="max-w-[46ch] text-[16px] leading-[25px] text-ink-2 md:text-[17px] md:leading-[27px] md:text-white/85">
                {t.home.subhead}
              </p>

              <HeroSearch />

              <dl className="flex flex-wrap gap-x-8 gap-y-3 md:gap-x-10">
                {rating !== null && reviewCount > 0 ? (
                  <div className="flex flex-col-reverse gap-0.5">
                    <dt className="text-[12px] text-muted md:text-white/65">
                      {fill(t.home.ratingFrom, { count: reviewCount })}
                    </dt>
                    <dd className="text-[22px] leading-[26px] font-semibold text-ink md:text-white">
                      {rating.toFixed(1)}{" "}
                      <span aria-hidden="true" className="text-gold">
                        ★
                      </span>
                    </dd>
                  </div>
                ) : (
                  <Stat value={String(services.length)} label={t.home.stats.services} light />
                )}
                <Stat value={String(wards.length)} label={t.home.stats.wards} light />
                <Stat value={String(showcaseCategories.length)} label={t.home.stats.categories} light />
              </dl>
            </div>
          </div>

          <a
            href="#categories"
            aria-label="See service categories"
            className="absolute inset-x-0 bottom-4 mx-auto hidden size-11 items-center justify-center rounded-full border border-white/30 text-white/80 transition-colors hover:bg-white/10 md:flex"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="scroll-cue size-5"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </a>
        </div>
      </section>

      <TrustRail />

      <div id="categories" className="scroll-mt-24">
        <FestivalBand t={t} />
        <CategoryShowcase categories={showcaseCategories} />
      </div>

      <PriceMenu services={priceServices} />

      <HowItWorksBand />

      <section className="section-lazy border-b border-line bg-paper">
        <div className="container-marketing section-pad grid gap-8 md:grid-cols-[0.95fr_1.05fr] md:items-center md:gap-14">
          <Reveal variant="image">
            <div className="rounded-[1.6rem] border border-line bg-surface-2/65 p-1.5">
              <div className="photo-frame relative aspect-[4/5] overflow-hidden bg-surface-2">
                <Image
                  src={photos.forPros}
                  alt="Local pros repairing and finishing a home"
                  fill
                  sizes="(max-width: 767px) 100vw, 460px"
                  className="object-cover"
                />
                <span className="absolute top-4 left-4 inline-flex min-h-9 items-center gap-1.5 rounded-pill bg-surface/95 px-3 text-[12px] font-semibold text-ink shadow-sm">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="size-4 text-success"
                  >
                    <path d="m5 12 4 4 10-10" />
                  </svg>
                  Document-checked
                </span>
              </div>
            </div>
          </Reveal>

          <div className="flex flex-col gap-5">
            <Reveal>
              <h2 className="max-w-[18ch] text-[34px] leading-[1.06] font-semibold tracking-[-0.04em] text-ink md:text-[48px]">
                {t.home.proofsTitle}
              </h2>
              <p className="mt-2 max-w-[50ch] text-body text-ink-2">{t.home.proofsIntro}</p>
            </Reveal>

            <Reveal delay={120}>
              <ul className="flex flex-col divide-y divide-line border-y border-line">
                {t.home.proofs.slice(0, 3).map((proof, index) => (
                  <li key={proof.title} className="flex gap-3 py-4">
                    <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-brick-100 text-brick-600">
                      <ProofIcon index={index} />
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <span className="text-[15px] font-semibold text-ink">{proof.title}</span>
                      <span className="text-[13px] leading-[20px] text-ink-2">{proof.body}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Reveal>

            <Reveal delay={220}>
              <Link
                href="/how-it-works"
                prefetch={false}
                className="inline-flex min-h-11 w-fit items-center gap-1.5 text-[14px] font-semibold text-brick-600 underline underline-offset-4"
              >
                {t.home.bookInstead.how}
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="size-4"
                >
                  <path d="M4 12h15m0 0-5-5m5 5-5 5" />
                </svg>
              </Link>
            </Reveal>
          </div>
        </div>
      </section>

      {reviews.reviews.length > 0 ? (
        <section className="section-lazy border-b border-line bg-surface-2/65">
          <div className="container-marketing section-pad flex flex-col gap-6">
            <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 className="text-[34px] leading-[1.06] font-semibold tracking-[-0.04em] text-ink md:text-[48px]">
                  {t.home.reviewsTitle}
                </h2>
                <p className="mt-2 text-body text-ink-2">{t.home.reviewsBody}</p>
              </div>
              <Rating value={rating} count={reviewCount} />
            </div>

            <ul className="grid gap-4 md:grid-cols-3">
              {reviews.reviews.map((review) => (
                <li
                  key={`${review.serviceSlug}-${review.createdAt}`}
                  className="flex flex-col gap-3 rounded-sheet border border-line bg-surface p-5"
                >
                  <span aria-hidden="true" className="text-[34px] leading-none text-brick-300">
                    “
                  </span>
                  <p className="text-[15px] leading-[24px] text-ink-2">{review.text}</p>
                  <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3">
                    <Link
                      href={`/services/${review.serviceSlug}` as never}
                      className="text-[12px] font-semibold text-ink underline underline-offset-4"
                    >
                      {review.serviceName}
                    </Link>
                    <span className="text-[12px] text-gold" aria-label={`${review.rating} out of 5`}>
                      {"★".repeat(review.rating)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section className="section-lazy border-b border-line bg-paper">
        <div className="container-marketing section-pad grid gap-8 md:grid-cols-[1.05fr_0.95fr] md:items-center md:gap-14">
          <div className="flex flex-col gap-4">
            <h2 className="max-w-[16ch] text-[34px] leading-[1.06] font-semibold tracking-[-0.04em] text-ink md:text-[48px]">
              {t.home.officeTitle}
            </h2>
            <p className="max-w-[50ch] text-body text-ink-2">{t.home.officeBody}</p>

            <div className="flex flex-wrap gap-x-6 gap-y-3 text-[14px] text-ink-2">
              <a
                href={`tel:+977${brand.supportPhone}`}
                className="inline-flex min-h-11 items-center gap-2 font-semibold text-ink underline underline-offset-4"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.7}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="size-4 text-brick-600"
                >
                  <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" />
                </svg>
                {t.home.officeCall} · {brand.supportPhone}
              </a>
              <span className="inline-flex min-h-11 items-center gap-2">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.7}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="size-4 text-brick-600"
                >
                  <circle cx="12" cy="12" r="8" />
                  <path d="M12 8v4l2.5 2" />
                </svg>
                {t.home.officeHours}
              </span>
            </div>

            <ul className="flex max-w-[520px] flex-wrap gap-1.5 pt-1">
              {wards.map((ward) => (
                <li
                  key={ward}
                  className="flex h-9 min-w-11 items-center justify-center rounded-card border border-line bg-surface px-2 font-mono text-[12px] text-ink-2"
                >
                  {String(ward).padStart(2, "0")}
                  <span className="sr-only"> Ward {ward}</span>
                </li>
              ))}
            </ul>
            <p className="text-[12px] text-muted">{t.home.areaNote}</p>

            <Link
              href="/contact"
              prefetch={false}
              className="inline-flex min-h-11 w-fit items-center gap-1.5 text-[14px] font-semibold text-brick-600 underline underline-offset-4"
            >
              {t.home.officeLink}
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="size-4"
              >
                <path d="M4 12h15m0 0-5-5m5 5-5 5" />
              </svg>
            </Link>
          </div>

          <Reveal variant="image">
            <div className="rounded-[1.6rem] border border-line bg-surface-2/65 p-1.5">
              <div className="photo-frame relative aspect-[4/3] overflow-hidden bg-surface-2 md:aspect-[4/5]">
                <Image
                  src={photos.about}
                  alt="A street in Damak"
                  fill
                  sizes="(max-width: 767px) 100vw, 460px"
                  className="object-cover"
                />
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <AppPromo />

      <CtaBand
        title={t.home.ctaTitle}
        body={t.home.ctaBody}
        href="/services"
        label={t.home.ctaAction}
      />
    </div>
  );
}

function Stat({
  value,
  label,
  light = false,
}: {
  value: string;
  label: string;
  light?: boolean;
}) {
  return (
    <div className="flex flex-col-reverse gap-0.5">
      <dt className={`text-[12px] text-muted ${light ? "md:text-white/65" : ""}`}>{label}</dt>
      <dd
        className={`font-mono text-[22px] leading-[26px] font-medium text-ink ${
          light ? "md:text-white" : ""
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

function ProofIcon({ index }: { index: number }) {
  const paths = [
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0M17 11l2 2 4-4",
    "M12 3.5 5 6.2V11c0 4.3 2.9 7.9 7 9.3 4.1-1.4 7-5 7-9.3V6.2L12 3.5Zm-1 11.5 3.5-3.5",
    "M4 7h16v10H4V7Zm3 5h3m5 0h2M8 3v4m8-4v4",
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
      className="size-4"
    >
      <path d={paths[index] ?? paths[0]} />
    </svg>
  );
}
