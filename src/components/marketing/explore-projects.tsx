"use client";

import { useState, type KeyboardEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { Reveal } from "@/components/marketing/reveal";
import { useDict } from "@/i18n/client";

export type ExploreCard = {
  name: string;
  price: string;
  image: string;
  href: string;
};

export type ExploreGroup = {
  title: string;
  feature: {
    image: string;
    eyebrow: string;
    title: string;
    action: string;
    href: string;
  };
  cards: ExploreCard[];
};

/** Thumbtack's "Explore more projects" block: text tabs, one wide feature, three tiles. */
export function ExploreProjects({ groups }: { groups: ExploreGroup[] }) {
  const t = useDict();
  const [activeTitle, setActiveTitle] = useState(groups[0]?.title ?? "");
  const active = groups.find((group) => group.title === activeTitle) ?? groups[0];

  function moveTab(delta: number) {
    const index = groups.findIndex((group) => group.title === active?.title);
    if (index < 0) return;
    const next = groups[(index + delta + groups.length) % groups.length];
    if (!next) return;
    setActiveTitle(next.title);
    document
      .getElementById(`explore-tab-${next.title.replace(/\s+/g, "-").toLowerCase()}`)
      ?.focus();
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
      const first = groups[0];
      if (first) {
        setActiveTitle(first.title);
        document
          .getElementById(`explore-tab-${first.title.replace(/\s+/g, "-").toLowerCase()}`)
          ?.focus();
      }
    } else if (event.key === "End") {
      event.preventDefault();
      const last = groups[groups.length - 1];
      if (last) {
        setActiveTitle(last.title);
        document
          .getElementById(`explore-tab-${last.title.replace(/\s+/g, "-").toLowerCase()}`)
          ?.focus();
      }
    }
  }

  if (!active) return null;

  return (
    <section className="relative overflow-hidden border-b border-line bg-paper">
      <div
        aria-hidden="true"
        className="absolute top-0 right-0 hidden h-full w-[52%] bg-brick-100 md:block"
        style={{ clipPath: "polygon(18% 0, 100% 0, 100% 100%, 0 100%)" }}
      />
      <div className="container-marketing section-pad relative flex flex-col gap-6 md:gap-8">
        <Reveal>
          <div className="flex flex-col items-center gap-2 text-center">
            <h2 className="text-[32px] leading-[1.1] font-semibold tracking-[-0.03em] text-ink md:text-[44px]">
              {t.home.exploreTitle}
            </h2>
            <p className="max-w-[52ch] text-body text-ink-2">{t.home.exploreIntro}</p>
          </div>
        </Reveal>

        <div className="overflow-visible">
          <div
            role="tablist"
            aria-label="Project groups"
            onKeyDown={onTabKeyDown}
            className="flex w-full flex-wrap items-center justify-center gap-x-6 gap-y-1 md:border-b md:border-line/80"
          >
            {groups.map((group) => {
              const selected = group.title === active.title;
              return (
                <button
                  key={group.title}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="explore-panel"
                  id={`explore-tab-${group.title.replace(/\s+/g, "-").toLowerCase()}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTitle(group.title)}
                  className={`press relative min-h-12 px-1 pb-3 text-[15px] whitespace-nowrap transition-colors duration-[var(--motion-fast)] md:text-[17px] ${
                    selected
                      ? "font-semibold text-ink"
                      : "text-ink-2 hover:text-ink"
                  }`}
                >
                  {group.title}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 bottom-0 h-[3px] rounded-t-full ${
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
            key={active.title}
            role="tabpanel"
            id="explore-panel"
            aria-labelledby={`explore-tab-${active.title.replace(/\s+/g, "-").toLowerCase()}`}
            className="panel-in flex flex-col gap-3"
          >
          <Link
            href={active.feature.href as never}
            prefetch={false}
            className="group relative block overflow-hidden rounded-card"
          >
            <div className="relative h-[260px] md:h-[320px]">
              <Image
                src={active.feature.image}
                alt=""
                fill
                sizes="(max-width: 767px) 100vw, 940px"
                className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-brand-900/85 via-brand-900/45 to-brand-900/5"
              />
              <div className="absolute inset-y-0 left-0 flex max-w-[430px] flex-col justify-center gap-3 p-6 text-white md:p-9">
                <p className="text-[11px] font-semibold tracking-[0.08em] text-white/65 uppercase">
                  {active.feature.eyebrow}
                </p>
                <p className="text-[24px] leading-[1.18] font-semibold md:text-[28px]">
                  {active.feature.title}
                </p>
                <span className="inline-flex items-center gap-2 text-[15px] font-medium">
                  {active.feature.action}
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

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {active.cards.map((card) => (
              <Link
                key={card.href}
                href={card.href as never}
                prefetch={false}
                className="group relative overflow-hidden rounded-card"
              >
                <div className="relative aspect-[4/3]">
                  <Image
                    src={card.image}
                    alt=""
                    fill
                    sizes="(max-width: 767px) 50vw, 310px"
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-brand-900/80 via-brand-900/10 to-transparent"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                    <p className="text-[15px] font-semibold md:text-[17px]">{card.name}</p>
                    <p className="text-[13px] text-white/75">{card.price}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
        </Reveal>
      </div>
    </section>
  );
}
