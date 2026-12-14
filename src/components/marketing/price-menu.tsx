import Link from "next/link";
import type { CatalogService } from "@/features/catalog/catalog";
import { dict } from "@/i18n/server";
import { formatDuration, priceLabel } from "@/lib/money";

/**
 * The price list is the home page's proof: real catalog rows with a real
 * labour price, a duration and one way to book.
 */
export async function PriceMenu({ services }: { services: CatalogService[] }) {
  const t = await dict();

  return (
    <section className="section-lazy border-b border-line bg-surface-2/65">
      <div className="container-marketing section-pad grid gap-10 lg:grid-cols-[0.78fr_1.22fr] lg:gap-16">
        <div className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          <p className="mono-label">{t.home.priceEyebrow}</p>
          <h2 className="max-w-[12ch] text-display-xl leading-[1.05] font-semibold tracking-[-0.04em] text-ink md:text-display-xl">
            {t.home.priceTitle}
          </h2>
          <p className="max-w-[42ch] text-body text-ink-2">{t.home.priceBody}</p>
          <Link
            href="/services"
            prefetch={false}
            className="inline-flex min-h-11 w-fit items-center gap-2 text-body-sm font-semibold text-brick-600 underline underline-offset-4"
          >
            {t.home.priceLink}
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
          <p className="max-w-[38ch] text-body-sm leading-[19px] text-muted">{t.home.priceNote}</p>
        </div>

        <ul className="divide-y divide-line border-y border-line">
          {services.map((service) => (
            <li key={service.slug}>
              <Link
                href={`/services/${service.slug}` as never}
                prefetch={false}
                className="group flex min-h-[72px] items-center justify-between gap-4 py-4 transition-colors duration-[var(--motion-fast)] hover:bg-surface/70"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-body leading-[22px] font-semibold text-ink group-hover:underline group-hover:underline-offset-4 md:text-heading">
                    {service.name}
                  </span>
                  <span className="text-caption text-muted">
                    {service.category.name} · {formatDuration(service.durationMinutes)}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  <span className="text-right">
                    <span className="block font-mono text-body-sm font-medium text-ink md:text-body">
                      {priceLabel(service.pricingModel, service.basePricePaisa)}
                    </span>
                    <span className="block text-caption tracking-[0.04em] text-muted uppercase">
                      labour
                    </span>
                  </span>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="size-4 text-muted transition-transform duration-[var(--motion-fast)] group-hover:translate-x-0.5"
                  >
                    <path d="M4 12h15m0 0-5-5m5 5-5 5" />
                  </svg>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
