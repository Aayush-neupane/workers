import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/marketing/page-hero";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { photos } from "@/config/photos";
import { getServiceBySlug } from "@/features/catalog/catalog";
import { dict } from "@/i18n/server";
import { formatNpr, priceLabel } from "@/lib/money";

export const metadata: Metadata = {
  title: "Bundle offers",
  description:
    "Fixed-price home packs for Damak: one visit, several jobs done. Book each service with a verified pro.",
  alternates: { canonical: "/bundles" },
  openGraph: {
    url: "/bundles",
    title: "Bundle offers",
    description:
      "Fixed-price home packs for Damak: one visit, several jobs done. Book each service with a verified pro.",
  },
};

export default async function BundlesPage() {
  const t = await dict();

  const packs = (
    await Promise.all(
      t.bundles.packs.map(async (pack) => {
        const items = (
          await Promise.all(
            pack.items.map(async (item) => {
              const service = await getServiceBySlug(item.slug);
              return service
                ? {
                    label: item.label,
                    slug: service.slug,
                    pricingModel: service.pricingModel,
                    basePricePaisa: service.basePricePaisa,
                  }
                : null;
            }),
          )
        ).filter((item) => item !== null);
        return { ...pack, items };
      }),
    )
  ).filter((pack) => pack.items.length > 0);

  return (
    <div className="flex flex-col">
      <PageHero
        title={t.bundles.title}
        intro={t.bundles.intro}
        image={photos.resourceBooking}
        imageAlt="A pro at work in a bright Damak home"
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Bundles", path: "/bundles" },
        ]}
      />

      <div className="container-page flex w-full max-w-[760px] flex-col gap-4 py-10 md:py-14">
        {packs.map((pack) => (
          <Card key={pack.title} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-heading text-ink">{pack.title}</h2>
              <p className="text-body-sm text-ink-2">{pack.body}</p>
            </div>
            <ul className="flex flex-col divide-y divide-line">
              {pack.items.map((item) => (
                <li key={item.slug}>
                  <Link
                    href={`/book/${item.slug}`}
                    className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-1 text-body-sm"
                  >
                    <span className="text-ink underline underline-offset-4">{item.label}</span>
                    <span className="font-mono tabular text-ink-2">
                      {priceLabel(item.pricingModel, item.basePricePaisa)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <span className="text-body-sm text-ink-2">{pack.totalLabel}</span>
              <span className="font-mono tabular text-price font-semibold text-ink">
                {formatNpr(pack.items.reduce((sum, item) => sum + item.basePricePaisa, 0))}
              </span>
            </div>
            <p className="text-caption text-muted">{t.bundles.packNote}</p>
          </Card>
        ))}

        <Card className="flex flex-col gap-2 bg-brick-100">
          <h2 className="text-title font-semibold text-brand-700">{t.bundles.ctaTitle}</h2>
          <p className="text-body-sm text-ink-2">{t.bundles.ctaBody}</p>
          <Link href="/services" className={buttonClasses("primary", "sm") + " self-start"}>
            {t.bundles.ctaAction}
          </Link>
        </Card>
      </div>
    </div>
  );
}
