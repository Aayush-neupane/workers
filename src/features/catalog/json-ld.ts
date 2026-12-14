import { brand } from "../../config/brand.ts";
import type { CatalogCategory, CatalogService } from "./catalog.ts";

/** Structured data for the public catalog. No fake ratings or review counts. */

/** JSON safe to inline in a script tag: `<` cannot close the element. */
export function jsonLdHtml(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

function rupees(paisa: number): number {
  return paisa / 100;
}

/** "Rs 500 – Rs 6,500" from actual catalog min/max paisa; null when unknown. */
export function priceRangeLabel(minPaisa: number, maxPaisa: number): string | null {
  if (!Number.isFinite(minPaisa) || !Number.isFinite(maxPaisa) || maxPaisa < minPaisa) return null;
  return `Rs ${rupees(minPaisa).toLocaleString("en-IN")} – Rs ${rupees(maxPaisa).toLocaleString("en-IN")}`;
}

export function localBusinessJsonLd(origin: string, priceRange?: string | null) {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": `${origin}/#business`,
    name: brand.name,
    description: brand.shortDescription,
    url: origin,
    telephone: `+977${brand.supportPhone}`,
    ...(priceRange ? { priceRange } : {}),
    address: {
      "@type": "PostalAddress",
      addressLocality: "Damak",
      addressRegion: "Koshi",
      addressCountry: "NP",
    },
    areaServed: {
      "@type": "City",
      name: "Damak",
    },
  };
}

export function serviceJsonLd(
  service: CatalogService,
  origin: string,
  rating?: { average: number | null; count: number; reviews: { rating: number; text: string; createdAt: string }[] },
) {
  const url = `${origin}/services/${service.slug}`;

  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: service.name,
    description: service.summary,
    serviceType: service.category.name,
    url,
    provider: { "@id": `${origin}/#business` },
    areaServed: { "@type": "City", name: "Damak" },
    // An Offer price is only truthful for FIXED pricing; other models are "from"/quoted.
    ...(service.pricingModel === "FIXED"
      ? {
          offers: {
            "@type": "Offer",
            price: rupees(service.basePricePaisa),
            priceCurrency: "NPR",
            availability: "https://schema.org/InStock",
            url,
          },
        }
      : {}),
    ...(rating && rating.count > 0 && rating.average !== null
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(rating.average.toFixed(1)),
            reviewCount: rating.count,
          },
          review: rating.reviews.map((item) => ({
            "@type": "Review",
            reviewRating: { "@type": "Rating", ratingValue: item.rating },
            reviewBody: item.text,
            datePublished: item.createdAt.slice(0, 10),
            author: { "@type": "Person", name: "Verified customer" },
          })),
        }
      : {}),
  };
}

export function breadcrumbJsonLd(items: Array<{ name: string; path: string }>, origin: string) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${origin}${item.path}`,
    })),
  };
}

export function categoryJsonLd(category: CatalogCategory, origin: string) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${category.name} in Damak`,
    description: category.summary,
    url: `${origin}/categories/${category.slug}`,
    isPartOf: { "@id": `${origin}/#business` },
  };
}
