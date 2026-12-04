import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { HeroSearch } from "@/components/app/hero-search";
import { CategoryShowcase } from "@/components/marketing/category-showcase";
import { CtaBand } from "@/components/marketing/cta-band";
import { ExploreProjects } from "@/components/marketing/explore-projects";
import { AppPromo } from "@/components/marketing/app-promo";
import { HeroCarousel } from "@/components/marketing/hero-carousel";
import { Reveal } from "@/components/marketing/reveal";
import { brand } from "@/config/brand";
import { categoryPhoto, categoryPhotos, photos, servicePhoto } from "@/config/photos";
import { searchServices, type CatalogService } from "@/features/catalog/catalog";
import { localBusinessJsonLd } from "@/features/catalog/json-ld";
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

const WARDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const resourceImages = [photos.resourcePrices, photos.resourceBooking, photos.resourceAnswers];

export default async function HomePage() {
  const t = await dict();
  const [services, reviews] = await Promise.all([
    searchServices({ limit: 50 }),
    getPublicReviewSummary(3),
  ]);

  const origin = process.env.APP_ORIGIN ?? "http://localhost:3001";
  const serviceCount = services.length;
  const heroService = services.find((service) => service.pricingModel === "FIXED") ?? services[0];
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

  const exploreGroups = t.home.exploreGroups.map((group, index) => {
    const groupServices = group.categories.flatMap((slug) => byCategory.get(slug) ?? []);
    const featureImage = [categoryPhotos.cleaning, photos.projectRefresh, categoryPhotos.carpentry][index];

    return {
      title: group.title,
      feature: {
        image: featureImage ?? categoryPhoto(group.categories[0]),
        eyebrow: group.title,
        title: t.home.exploreFeatureTitle,
        action: fill(t.home.exploreFeatureAction, { category: group.title.toLowerCase() }),
        href: `/services?category=${group.categories[0]}`,
      },
      cards: groupServices.slice(0, 3).map((service) => ({
        name: service.name,
        price: priceLabel(service.pricingModel, service.basePricePaisa),
        image: servicePhoto(service.slug, service.category.slug),
        href: `/services/${service.slug}`,
      })),
    };
  });

  const paintingService = services.find((service) => service.category.slug === "painting");
  const cleaningService =
    services.find((service) => service.slug === "2bhk-deep-clean") ??
    services.find((service) => service.category.slug === "cleaning");

  const heroSlides = [
    {
      service: heroService,
      image: photos.hero,
      alt: "A warm living room with a sofa, wooden floor and a floor lamp",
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
        // Structured data only; no user input is interpolated.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessJsonLd(origin)) }}
      />

      <section className="relative border-b border-line">
        <HeroCarousel slides={heroSlides} />

        <div className="relative md:flex md:min-h-[740px] md:items-center">
          <div className="container-marketing py-7 md:py-20">
            <div className="stagger flex max-w-[590px] flex-col gap-5">
              <h1 className="text-[34px] leading-[1.08] font-semibold tracking-[-0.04em] text-ink md:text-[48px] md:leading-[1.05] md:text-white">
                {t.home.headline}
              </h1>
              <p className="max-w-[46ch] text-[16px] leading-[24px] text-ink-2 md:text-[17px] md:leading-[26px] md:text-white/85">
                {t.home.subhead}
              </p>

              <HeroSearch />

              <p className="flex items-center gap-2 text-[12px] text-muted md:text-white/70">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.7}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="size-4"
                >
                  <rect x="5" y="10" width="14" height="10" rx="2" />
                  <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                </svg>
                {t.home.heroTrust}
              </p>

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
                  <Stat value={String(serviceCount)} label={t.home.stats.services} />
                )}
                <Stat value={String(WARDS.length)} label={t.home.stats.wards} />
                <Stat value={String(showcaseCategories.length)} label={t.home.stats.categories} />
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

      <div id="categories" className="scroll-mt-24">
        <CategoryShowcase categories={showcaseCategories} />
      </div>

      <ExploreProjects groups={exploreGroups} />

      <section className="section-lazy border-b border-line bg-paper">
        <div className="container-marketing section-pad grid gap-8 md:grid-cols-[1.02fr_0.98fr] md:items-center md:gap-12">
          <Reveal>
            <div className="relative aspect-[4/3] overflow-hidden rounded-card bg-surface-2 md:aspect-[4/5]">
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
          </Reveal>

          <div className="flex flex-col gap-5">
            <Reveal>
              <p className="text-[11px] font-semibold tracking-[0.08em] text-brick-600 uppercase">
                {t.home.proofsEyebrow}
              </p>
              <h2 className="mt-2 max-w-[20ch] text-[30px] leading-[1.12] font-semibold tracking-[-0.03em] text-ink md:text-[40px]">
                {t.home.proofsTitle}
              </h2>
              <p className="mt-2 max-w-[50ch] text-body text-ink-2">
                {t.home.proofsIntro}
              </p>
            </Reveal>

            <Reveal delay={120}>
              <ul className="flex flex-col divide-y divide-line border-y border-line">
                {t.home.proofs.slice(0, 3).map((proof, index) => (
                  <li key={proof.title} className="flex gap-3 py-4">
                    <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-brick-100 text-brick-600">
                      <ProofIcon index={index} />
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <span className="text-[16px] font-semibold text-ink">{proof.title}</span>
                      <span className="text-[14px] leading-[21px] text-ink-2">{proof.body}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Reveal>

            <Reveal delay={220}>
              <Link
                href="/how-it-works"
                prefetch={false}
                className="inline-flex min-h-11 w-fit items-center gap-1.5 text-[15px] font-medium text-brick-600 underline underline-offset-4"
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

      <section className="section-lazy border-b border-line bg-surface-2/70">
        <div className="container-marketing section-pad flex flex-col gap-6 md:gap-8">
          <Reveal>
            <div className="flex flex-col items-center gap-2 text-center">
              <h2 className="text-[32px] leading-[1.1] font-semibold tracking-[-0.03em] text-ink md:text-[44px]">
                {t.home.resourcesTitle}
              </h2>
              <p className="max-w-[52ch] text-body text-ink-2">{t.home.resourcesIntro}</p>
            </div>
          </Reveal>

          <ul className="grid gap-3 md:grid-cols-3">
            {t.home.resources.map((item, index) => (
              <li key={item.href} className="flex">
                <Reveal className="flex w-full" delay={index * 70}>
                  <Link
                    href={item.href as never}
                    prefetch={false}
                    className="group relative flex w-full overflow-hidden rounded-card"
                  >
                    <div className="relative aspect-[4/3] w-full">
                      <Image
                        src={resourceImages[index] ?? photos.resourceAnswers}
                        alt=""
                        fill
                        sizes="(max-width: 767px) 100vw, 310px"
                        className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-brand-900/90 via-brand-900/35 to-brand-900/5"
                      />
                      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-5 text-white">
                        <p className="text-[19px] font-semibold">{item.title}</p>
                        <p className="text-[14px] leading-[20px] text-white/80">{item.body}</p>
                        <span className="mt-2 inline-flex items-center gap-1.5 text-[14px] font-medium">
                          {item.action}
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
                        </span>
                      </div>
                    </div>
                  </Link>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section-lazy relative overflow-hidden border-b border-line bg-paper">
        <div
          aria-hidden="true"
          className="absolute top-0 right-0 h-full w-[88%] bg-brick-100 md:w-[58%]"
          style={{ clipPath: "polygon(16% 0, 100% 0, 100% 100%, 0 100%)" }}
        />
        <Reveal className="container-marketing section-pad relative flex flex-col items-center gap-4 text-center">
          <h2 className="max-w-[22ch] text-[30px] leading-[1.12] font-semibold tracking-[-0.03em] text-ink md:text-[44px]">
            {t.home.areaTitle}
          </h2>
          <p className="max-w-[54ch] text-body text-ink-2">{t.home.areaBody}</p>
          <ul className="mt-2 flex max-w-[540px] flex-wrap justify-center gap-2">
            {WARDS.map((ward) => (
              <li
                key={ward}
                className="flex h-11 min-w-14 items-center justify-center rounded-card border border-line bg-surface px-3 text-[15px] font-medium tabular text-ink-2"
              >
                {String(ward).padStart(2, "0")}
                <span className="sr-only"> Ward {ward}</span>
              </li>
            ))}
          </ul>
          <Link
            href="/services"
            prefetch={false}
            className="mt-2 inline-flex min-h-11 items-center text-[15px] font-medium text-brick-600 underline underline-offset-4"
          >
            {t.home.ctaAction}
          </Link>
          <p className="text-[13px] text-muted">{t.home.wardNote}</p>
        </Reveal>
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

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col-reverse gap-0.5">
      <dt className="text-[12px] text-muted md:text-white/65">{label}</dt>
      <dd className="text-[22px] leading-[26px] font-semibold text-ink md:text-white">{value}</dd>
    </div>
  );
}

function ProofIcon({ index }: { index: number }) {
  const paths = [
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0M17 11l2 2 4-4",
    "M12 3.5 5 6.2V11c0 4.3 2.9 7.9 7 9.3 4.1-1.4 7-5 7-9.3V6.2L12 3.5Zm-1 11.5 3.5-3.5",
    "M4 4h7l9 9-7 7-9-9V4Zm4 4h.01",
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
