import { brand } from "../../config/brand.ts";
import type { CatalogCategory, CatalogService } from "./catalog.ts";

/** Structured data for the public catalog. No fake ratings or review counts. */

function rupees(paisa: number): number {
  return paisa / 100;
}

export function localBusinessJsonLd(origin: string) {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": `${origin}/#business`,
    name: brand.name,
    description: brand.shortDescription,
    url: origin,
    telephone: `+977${brand.supportPhone}`,
    priceRange: "Rs 500 – Rs 6,500",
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

export function serviceJsonLd(service: CatalogService, origin: string) {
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
    offers: {
      "@type": "Offer",
      price: rupees(service.basePricePaisa),
      priceCurrency: "NPR",
      availability: "https://schema.org/InStock",
      url,
    },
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
