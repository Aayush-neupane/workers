import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ServiceImage } from "@/components/app/service-image";
import { ServiceViewBeacon } from "@/components/marketing/service-view-beacon";
import { Price } from "@/components/ui/price";
import { Badge } from "@/components/ui/badge";
import { Rating } from "@/components/ui/rating";
import { buttonClasses } from "@/components/ui/button";
import { breadcrumbJsonLd, jsonLdHtml, serviceJsonLd } from "@/features/catalog/json-ld";
import { getServiceBySlug, searchServices } from "@/features/catalog/catalog";
import { getAdminSettings } from "@/features/admin/settings";
import { getServiceReviewSummary } from "@/features/reviews/reviews";
import { formatDuration } from "@/lib/money";
import { dict } from "@/i18n/server";
import { appOrigin } from "@/lib/api";

export const revalidate = 300;

type Params = Promise<{ slug: string }>;

export async function generateStaticParams() {
  const services = await searchServices({ limit: 50 });
  return services.map((service) => ({ slug: service.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const service = await getServiceBySlug(slug);
  if (!service) notFound();

  return {
    title: service.name,
    description: service.summary,
    alternates: { canonical: `/services/${service.slug}` },
    openGraph: {
      title: service.name,
      description: service.summary,
      url: `/services/${service.slug}`,
      type: "website",
    },
  };
}

export default async function ServiceDetailPage({ params }: { params: Params }) {
  const t = await dict();
  const { slug } = await params;
  const service = await getServiceBySlug(slug);
  if (!service) notFound();

  const reviews = await getServiceReviewSummary(service.id);
  const settings = await getAdminSettings();
  const quoted =
    service.pricingModel === "INSPECTION_QUOTE" || service.pricingModel === "CUSTOM_QUOTE";
  const isQuote = settings.featureFlags.quotes && quoted;
  // Quoted services cannot be booked at a fixed price; with quotes off the
  // office handles them by phone instead of sending the customer to a dead end.
  const ctaHref = isQuote
    ? `/quotes/new?service=${service.slug}`
    : quoted
      ? "/contact"
      : `/book/${service.slug}`;
  const ctaLabel = quoted ? t.service.requestQuote : t.service.book;
  const ctaNote = quoted
    ? settings.featureFlags.quotes
      ? t.service.quoteNote
      : t.service.quoteOffNote
    : service.pricingModel === "STARTING"
      ? t.service.startingNote
      : t.service.priceNote;
  const origin = appOrigin();
  const crumbs = [
    { name: t.breadcrumb.home, path: "/" },
    { name: t.breadcrumb.services, path: "/services" },
    { name: service.name, path: `/services/${service.slug}` },
  ];

  return (
    <div className="container-page flex flex-col gap-6 py-6 pb-[calc(var(--layout-bottom-nav-height)+env(safe-area-inset-bottom)+7rem)] md:py-10 md:pb-24 lg:pb-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(serviceJsonLd(service, origin, reviews)) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(breadcrumbJsonLd(crumbs, origin)) }}
      />
      <ServiceViewBeacon slug={service.slug} />

      <nav aria-label="Breadcrumb" className="text-body-sm text-muted">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link href="/" className="inline-flex min-h-11 items-center underline underline-offset-4">
              {t.breadcrumb.home}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href="/services" className="inline-flex min-h-11 items-center underline underline-offset-4">
              {t.breadcrumb.services}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="inline-flex min-h-11 items-center text-ink-2">
            {service.name}
          </li>
        </ol>
      </nav>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <article className="flex flex-col gap-6">
          <ServiceImage
            label={service.name}
            serviceSlug={service.slug}
            categorySlug={service.category.slug}
            aspect="16/9"
            priority
          />

          <header className="flex flex-col gap-3">
            <p className="mono-label">{service.category.name}</p>
            <h1 className="font-display text-display-lg text-ink">{service.name}</h1>
            <p className="max-w-[56ch] text-body text-ink-2">{service.summary}</p>
            <div className="flex flex-wrap items-center gap-3">
              <Price paisa={service.basePricePaisa} pricingModel={service.pricingModel} size="lg" />
              <Badge tone="info">
                {t.service.duration} {formatDuration(service.durationMinutes)}
              </Badge>
              <span role="img" aria-label={reviews.average !== null && reviews.count > 0 ? `${reviews.average.toFixed(1)} / 5` : t.service.reviewsEmpty}><Rating value={reviews.average} count={reviews.count} /></span>
            </div>
            <p className="max-w-[56ch] text-body-sm text-ink-2">{ctaNote}</p>
          </header>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-heading text-ink">{t.service.aboutTitle}</h2>
            <p className="max-w-[60ch] text-body text-ink-2">{service.description}</p>
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            <section className="rounded-sheet border border-line bg-surface p-5">
              <h2 className="font-display text-heading text-ink">{t.service.included}</h2>
              <ul className="mt-3 flex flex-col gap-2">
                {service.inclusions.map((item) => (
                  <li key={item} className="flex gap-2 text-body text-ink-2">
                    <span aria-hidden="true" className="text-success">
                      ✓
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-sheet border border-line bg-surface-2/60 p-5">
              <h2 className="font-display text-heading text-ink">{t.service.notIncluded}</h2>
              <ul className="mt-3 flex flex-col gap-2">
                {service.exclusions.map((item) => (
                  <li key={item} className="flex gap-2 text-body text-ink-2">
                    <span aria-hidden="true" className="text-muted">
                      –
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="rounded-sheet border border-line bg-brick-100/45 p-5">
            <h2 className="font-display text-heading text-ink">{t.service.bring}</h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {service.requiredItems.map((item) => (
                <li key={item} className="flex gap-2 text-body text-ink-2">
                  <span aria-hidden="true" className="text-brick-600">
                    •
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-heading text-ink">{t.service.reviewsTitle}</h2>
              <span role="img" aria-label={reviews.average !== null && reviews.count > 0 ? `${reviews.average.toFixed(1)} / 5` : t.service.reviewsEmpty}><Rating value={reviews.average} count={reviews.count} /></span>
            </div>
            {reviews.reviews.length === 0 ? (
              <p className="text-body-sm text-muted">{t.service.reviewsEmpty}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {reviews.reviews.map((review, index) => (
                  <li key={`${review.createdAt}-${index}`} className="rounded-card border border-line bg-surface p-3">
                    <p role="img" className="text-body-sm text-gold" aria-label={`${review.rating} / 5`}>
                      {"★".repeat(review.rating)}
                      <span className="text-line">{"★".repeat(5 - review.rating)}</span>
                    </p>
                    <p className="mt-1 text-body-sm text-ink-2">{review.text}</p>
                    <p className="mt-1 text-caption text-muted">{t.service.reviewsVerified}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </article>

        <aside className="hidden lg:block">
          <div className="sticky top-6 flex flex-col gap-4 rounded-sheet border border-line bg-surface p-5">
            <Price paisa={service.basePricePaisa} pricingModel={service.pricingModel} size="lg" />
            <p className="text-body-sm text-ink-2">{ctaNote}</p>
            <Link
              href={ctaHref}
              className={buttonClasses("primary", "md") + " w-full"}
            >
              {ctaLabel}
            </Link>
            <ul className="flex flex-col gap-2 border-t border-line pt-4">
              {t.home.trust.map((item) => (
                <li key={item} className="flex items-center gap-2 text-body-sm text-ink-2">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="size-4 shrink-0 text-success"
                  >
                    <path d="m5 12 4 4 10-10" />
                  </svg>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      {/* Sticky mobile CTA, above the public tab bar and safe area. */}
      <div className="fixed inset-x-0 bottom-[calc(var(--layout-bottom-nav-height)+env(safe-area-inset-bottom))] z-30 border-t border-line bg-paper px-4 pt-3 pb-3 md:bottom-0 md:pb-[calc(env(safe-area-inset-bottom)+0.75rem)] lg:hidden">
        <div className="mx-auto flex w-full max-w-[var(--layout-max-width)] items-center gap-3">
          <div className="flex flex-col">
            <Price paisa={service.basePricePaisa} pricingModel={service.pricingModel} />
            <span className="text-caption text-muted">
              {formatDuration(service.durationMinutes)}
            </span>
          </div>
          <Link
            href={ctaHref}
            className={buttonClasses("primary", "md") + " flex-1"}
          >
            {ctaLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}
