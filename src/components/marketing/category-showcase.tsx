"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CategoryIcon } from "@/components/app/category-icon";
import { en, fill } from "@/i18n/en";

export type ShowcaseService = {
  slug: string;
  name: string;
  categorySlug: string;
  categoryName: string;
  price: string;
  image: string;
};

export type ShowcaseCategory = {
  slug: string;
  name: string;
  services: ShowcaseService[];
};

/**
 * Thumbtack's "Pros for every project" block: icon tabs over tall photo
 * cards. Tab state is local; the cards themselves are plain links.
 */
export function CategoryShowcase({ categories }: { categories: ShowcaseCategory[] }) {
  const [activeSlug, setActiveSlug] = useState(categories[0]?.slug ?? "");
  const active = categories.find((category) => category.slug === activeSlug) ?? categories[0];

  if (!active) return null;

  return (
    <section className="border-b border-line bg-paper">
      <div className="container-marketing section-pad flex flex-col gap-6 md:gap-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <h2 className="max-w-[20ch] text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] text-ink md:text-[44px]">
            {en.home.categoryTitleLead}{" "}
            <span className="text-brick-600">{en.home.categoryTitleAccent}</span>
          </h2>
          <p className="max-w-[52ch] text-body text-ink-2">{en.home.categoryIntro}</p>
        </div>

        <div className="md:overflow-visible">
          <div
            role="tablist"
            aria-label="Service categories"
            className="grid grid-cols-3 items-stretch md:flex md:justify-between md:gap-4 md:border-b md:border-line"
          >
            {categories.map((category) => {
              const selected = category.slug === active.slug;

              return (
                <button
                  key={category.slug}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="category-showcase-panel"
                  id={`category-tab-${category.slug}`}
                  onClick={() => setActiveSlug(category.slug)}
                  className={`press relative flex min-h-[76px] min-w-0 flex-1 flex-col items-center justify-center gap-2 px-2 pb-3 text-[12px] font-medium whitespace-nowrap transition-colors duration-[var(--motion-fast)] md:px-3 md:text-[13px] ${
                    selected ? "text-brick-600" : "text-ink-2 hover:text-ink"
                  }`}
                >
                  <CategoryIcon slug={category.slug} />
                  {category.name}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-2 bottom-0 h-[3px] rounded-t-full ${
                      selected ? "bg-brick-500" : "bg-transparent"
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        <div
          role="tabpanel"
          id="category-showcase-panel"
          aria-labelledby={`category-tab-${active.slug}`}
          className="grid grid-cols-2 gap-3 md:grid-cols-4"
        >
          {active.services.map((service) => (
            <Link
              key={service.slug}
              href={`/services/${service.slug}` as never}
              className="group relative overflow-hidden rounded-card bg-brand-900"
            >
              <div className="relative aspect-[4/5]">
                <Image
                  src={service.image}
                  alt=""
                  fill
                  sizes="(max-width: 767px) 50vw, 235px"
                  className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-brand-900/90 via-brand-900/20 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 p-4 text-white">
                  <p className="text-[11px] font-semibold tracking-[0.08em] text-white/65 uppercase">
                    {service.categoryName}
                  </p>
                  <p className="text-[16px] leading-[1.25] font-semibold md:text-[17px]">
                    {service.name}
                  </p>
                  <p className="text-[13px] font-medium text-brick-300">{service.price}</p>
                </div>
              </div>
            </Link>
          ))}

          {active.services.length < 3 ? (
            <Link
              href="/services"
              prefetch={false}
              className="lift flex min-h-[220px] flex-col justify-between rounded-card border border-line bg-surface p-4 md:aspect-[4/5]"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-brick-100 text-brick-500">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.7}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="size-5"
                >
                  <path d="M4 12h15m0 0-5-5m5 5-5 5" />
                </svg>
              </span>
              <span className="mt-3 text-[16px] leading-[1.3] font-semibold text-ink">
                {en.home.searchAction}
              </span>
            </Link>
          ) : null}

          <Link
            href={`/services?category=${active.slug}` as never}
            prefetch={false}
            className="lift flex min-h-[220px] flex-col justify-between rounded-card bg-brand-700 p-4 md:aspect-[4/5]"
          >
            <span className="text-[11px] font-semibold tracking-[0.08em] text-brick-300 uppercase">
              {active.name}
            </span>
            <span className="flex items-end justify-between gap-3">
              <span className="text-[17px] leading-[1.3] font-semibold text-white">
                {fill(en.home.exploreAll, { category: active.name })}
              </span>
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-brick-300">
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
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
