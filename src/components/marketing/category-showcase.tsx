"use client";

import { useState, type KeyboardEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { CategoryIcon } from "@/components/app/category-icon";
import { Reveal } from "@/components/marketing/reveal";
import { fill } from "@/i18n/en";
import { useDict } from "@/i18n/client";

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
  const t = useDict();
  const [activeSlug, setActiveSlug] = useState(categories[0]?.slug ?? "");
  const active = categories.find((category) => category.slug === activeSlug) ?? categories[0];

  function moveTab(delta: number) {
    const index = categories.findIndex((category) => category.slug === active?.slug);
    if (index < 0) return;
    const next = categories[(index + delta + categories.length) % categories.length];
    if (!next) return;
    setActiveSlug(next.slug);
    document.getElementById(`category-tab-${next.slug}`)?.focus();
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      moveTab(1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      moveTab(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      const first = categories[0];
      if (first) {
        setActiveSlug(first.slug);
        document.getElementById(`category-tab-${first.slug}`)?.focus();
      }
    } else if (event.key === "End") {
      event.preventDefault();
      const last = categories[categories.length - 1];
      if (last) {
        setActiveSlug(last.slug);
        document.getElementById(`category-tab-${last.slug}`)?.focus();
      }
    }
  }

  if (!active) return null;

  return (
    <section className="border-b border-line bg-paper">
      <div className="container-marketing section-pad flex flex-col gap-6 md:gap-8">
        <Reveal>
          <div className="flex flex-col gap-2">
            <h2 className="max-w-[18ch] text-display-xl leading-[1.06] font-semibold tracking-[-0.04em] text-ink md:text-display-xl">
              {t.home.categoryTitleLead}{" "}
              <span className="text-brick-600">{t.home.categoryTitleAccent}</span>
            </h2>
            <p className="max-w-[52ch] text-body text-ink-2">{t.home.categoryIntro}</p>
          </div>
        </Reveal>

        <div className="md:overflow-visible">
          <div
            role="tablist"
            aria-label="Service categories"
            onKeyDown={onTabKeyDown}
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
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveSlug(category.slug)}
                  className={`press relative flex min-h-20 min-w-0 flex-1 flex-col items-center justify-center gap-2 px-2 pb-3 text-caption font-medium transition-colors duration-[var(--motion-fast)] md:px-3 md:text-body-sm ${
                    selected ? "text-brick-600" : "text-ink-2 hover:text-ink"
                  }`}
                >
                  <CategoryIcon slug={category.slug} />
                  <span className="line-clamp-2 text-center leading-tight">{category.name}</span>
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-2 bottom-0 h-[3px] rounded-t-full ${
                      selected ? "tab-underline bg-brick-500" : "bg-transparent"
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        <Reveal delay={80}>
          <div
            key={active.slug}
            role="tabpanel"
            id="category-showcase-panel"
            aria-labelledby={`category-tab-${active.slug}`}
            className="panel-in grid grid-cols-2 gap-3 md:grid-cols-4"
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
                  <p className="text-caption font-semibold tracking-[0.08em] text-white/65 uppercase">
                    {service.categoryName}
                  </p>
                  <p className="text-body leading-[1.25] font-semibold md:text-heading">
                    {service.name}
                  </p>
                  <p className="text-body-sm font-medium text-brick-300">{service.price}</p>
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
              <span className="mt-3 text-body leading-[1.3] font-semibold text-ink">
                {t.home.searchAction}
              </span>
            </Link>
          ) : null}

          <Link
            href={`/services?category=${active.slug}` as never}
            prefetch={false}
            className="lift group relative flex min-h-[220px] flex-col justify-between overflow-hidden rounded-card bg-brand-700 p-4 md:aspect-[4/5]"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-2 -bottom-2 origin-bottom-right scale-[4.5] text-white/[0.06]"
            >
              <CategoryIcon slug={active.slug} />
            </span>
            <span className="relative text-caption font-semibold tracking-[0.08em] text-brick-300 uppercase">
              {active.name}
            </span>
            <span className="relative flex items-end justify-between gap-3">
              <span className="text-heading leading-[1.3] font-semibold text-white">
                {fill(t.home.exploreAll, { category: active.name })}
              </span>
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-brick-300 transition-transform duration-200 group-hover:translate-x-0.5">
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
        </Reveal>
      </div>
    </section>
  );
}
