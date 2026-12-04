import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CategoryIcon } from "@/components/app/category-icon";
import { HeroSearch } from "@/components/app/hero-search";
import { CategoryShowcase } from "@/components/marketing/category-showcase";
import { CtaBand } from "@/components/marketing/cta-band";
import { ExploreProjects } from "@/components/marketing/explore-projects";
import { brand } from "@/config/brand";
import { categoryPhoto, categoryPhotos, photos, servicePhoto } from "@/config/photos";
import { searchServices, type CatalogService } from "@/features/catalog/catalog";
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

const resourceImages = [photos.resourcePrices, photos.resourceBooking, photos.resourceAnswers];

export default async function HomePage() {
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

  const exploreGroups = en.home.exploreGroups.map((group, index) => {
    const groupServices = group.categories.flatMap((slug) => byCategory.get(slug) ?? []);
    const featureImage = [categoryPhotos.cleaning, photos.projectRefresh, categoryPhotos.carpentry][index];

    return {
      title: group.title,
      feature: {
        image: featureImage ?? categoryPhoto(group.categories[0]),
        eyebrow: group.title,
        title: en.home.exploreFeatureTitle,
        action: fill(en.home.exploreFeatureAction, { category: group.title.toLowerCase() }),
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

  return (
    <div className="flex flex-col">
      <script
        type="application/ld+json"
        // Structured data only; no user input is interpolated.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessJsonLd(origin)) }}
      />

      <section className="relative border-b border-line">
        <div className="relative h-[240px] md:absolute md:inset-0 md:h-full">
          <Image
            src={photos.hero}
            alt={en.home.heroImageAlt}
            fill
            priority
            fetchPriority="high"
            sizes="100vw"
            className="object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 hidden bg-gradient-to-r from-brand-900/85 via-brand-900/55 to-brand-900/10 md:block"
          />
        </div>

        <div className="relative md:flex md:min-h-[740px] md:items-center">
          <div className="container-marketing py-7 md:py-20">
            <div className="flex max-w-[590px] flex-col gap-5">
              <h1 className="text-[34px] leading-[1.08] font-semibold tracking-[-0.04em] text-ink md:text-[48px] md:leading-[1.05] md:text-white">
                {en.home.headline}
              </h1>
              <p className="max-w-[46ch] text-[16px] leading-[24px] text-ink-2 md:text-[17px] md:leading-[26px] md:text-white/85">
                {en.home.subhead}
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
                {en.home.heroTrust}
              </p>

              <dl className="flex flex-wrap gap-x-8 gap-y-3 md:gap-x-10">
                {rating !== null && reviewCount > 0 ? (
                  <div className="flex flex-col-reverse gap-0.5">
                    <dt className="text-[12px] text-muted md:text-white/65">
                      {fill(en.home.ratingFrom, { count: reviewCount })}
                    </dt>
                    <dd className="text-[22px] leading-[26px] font-semibold text-ink md:text-white">
                      {rating.toFixed(1)}{" "}
                      <span aria-hidden="true" className="text-gold">
                        ★
                      </span>
                    </dd>
                  </div>
                ) : (
                  <Stat value={String(serviceCount)} label={en.home.stats.services} />
                )}
                <Stat value={String(WARDS.length)} label={en.home.stats.wards} />
                <Stat value={String(showcaseCategories.length)} label={en.home.stats.categories} />
              </dl>
            </div>
          </div>

          {heroService ? (
            <Link
              href={`/services/${heroService.slug}` as never}
              prefetch={false}
              className="absolute right-6 bottom-14 hidden max-w-[280px] flex-col gap-0.5 rounded-card bg-brand-900/70 px-4 py-3 text-white backdrop-blur-md lg:flex"
            >
              <span className="text-[10px] font-semibold tracking-[0.1em] text-white/60 uppercase">
                {heroService.category.name}
              </span>
              <span className="text-[14px] font-semibold">{heroService.name}</span>
              <span className="text-[13px] text-brick-300">
                {priceLabel(heroService.pricingModel, heroService.basePricePaisa)}
              </span>
            </Link>
          ) : null}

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
              className="size-5"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </a>
        </div>
      </section>

      <div id="categories">
        <CategoryShowcase categories={showcaseCategories} />
      </div>

      <ExploreProjects groups={exploreGroups} />

      <section className="border-b border-line bg-paper">
        <div className="container-marketing flex flex-col items-center gap-6 py-12 text-center md:py-16">
          <div className="flex flex-col gap-2">
            <h2 className="text-[26px] leading-[1.15] font-semibold tracking-[-0.025em] text-ink md:text-[34px]">
              {en.home.poweredTitle}
            </h2>
            <p className="text-body-sm text-ink-2 md:text-body">{en.home.poweredIntro}</p>
          </div>
          <ul className="grid w-full grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:flex lg:items-center lg:justify-between">
            {showcaseCategories.map((category) => (
              <li
                key={category.slug}
                className="flex items-center justify-center gap-2 text-[16px] font-semibold text-muted lg:text-[18px]"
              >
                <CategoryIcon slug={category.slug} />
                {category.name}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section-lazy border-b border-line bg-surface-2/70">
        <div className="container-marketing section-pad flex flex-col gap-6 md:gap-8">
          <div className="flex flex-col items-center gap-2 text-center">
            <h2 className="text-[32px] leading-[1.1] font-semibold tracking-[-0.03em] text-ink md:text-[44px]">
              {en.home.resourcesTitle}
            </h2>
            <p className="max-w-[52ch] text-body text-ink-2">{en.home.resourcesIntro}</p>
          </div>

          <ul className="grid gap-3 md:grid-cols-3">
            {en.home.resources.map((item, index) => (
              <li key={item.href} className="flex">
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
        <div className="container-marketing section-pad relative flex flex-col items-center gap-4 text-center">
          <h2 className="max-w-[22ch] text-[30px] leading-[1.12] font-semibold tracking-[-0.03em] text-ink md:text-[44px]">
            {en.home.areaTitle}
          </h2>
          <p className="max-w-[54ch] text-body text-ink-2">{en.home.areaBody}</p>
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
            {en.home.ctaAction}
          </Link>
          <p className="text-[13px] text-muted">{en.home.wardNote}</p>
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

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col-reverse gap-0.5">
      <dt className="text-[12px] text-muted md:text-white/65">{label}</dt>
      <dd className="text-[22px] leading-[26px] font-semibold text-ink md:text-white">{value}</dd>
    </div>
  );
}
