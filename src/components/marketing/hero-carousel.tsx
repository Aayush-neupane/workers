"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";

export type HeroSlide = {
  image: string;
  alt: string;
  category: string;
  name: string;
  price: string;
  href: string;
};

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
let reducedQuery: MediaQueryList | null = null;

function getReducedQuery(): MediaQueryList {
  reducedQuery ??= window.matchMedia(REDUCED_QUERY);
  return reducedQuery;
}

function subscribeReduced(callback: () => void) {
  const query = getReducedQuery();
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function reducedSnapshot() {
  return getReducedQuery().matches;
}

function reducedServerSnapshot() {
  return false;
}

/**
 * Thumbtack-style hero carousel: a 12s Ken Burns zoom, a 700ms crossfade and
 * a caption that enters with each slide. Auto-advance pauses on hover, focus,
 * a hidden tab or user pause, and never starts under reduced motion.
 */
export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const count = slides.length;
  const [active, setActive] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [inView, setInView] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useSyncExternalStore(
    subscribeReduced,
    reducedSnapshot,
    reducedServerSnapshot,
  );

  if (active > count - 1) {
    setActive(Math.max(0, count - 1));
  }

  useEffect(() => {
    if (count <= 1 || hovered || userPaused || hidden || !inView || reduceMotion) return;
    const timer = window.setTimeout(() => {
      setActive((current) => (current + 1) % count);
    }, 7000);
    return () => window.clearTimeout(timer);
  }, [active, count, hidden, hovered, inView, reduceMotion, userPaused]);

  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    const element = rootRef.current;
    if (!element || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      setInView(entries[0]?.isIntersecting ?? true);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const current = slides[active] ?? slides[0];
  if (!current) return null;

  return (
    <div
      ref={rootRef}
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured home services"
      className="relative h-[240px] overflow-hidden md:absolute md:inset-0 md:h-full"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setHovered(true)}
      onBlurCapture={() => setHovered(false)}
    >
      {slides.map((slide, index) => (
        <div
          key={slide.image}
          aria-hidden={index !== active}
          className={`hero-layer absolute inset-0 ${
            index === active ? "opacity-100" : "opacity-0"
          }`}
        >
          <Image
            src={slide.image}
            alt={index === active ? slide.alt : ""}
            fill
            priority={index === 0}
            loading={index === 0 ? undefined : "lazy"}
            fetchPriority={index === 0 ? "high" : "low"}
            quality={index === 0 ? 72 : 62}
            sizes="100vw"
            style={
              index === active && userPaused ? { animationPlayState: "paused" } : undefined
            }
            className={`object-cover object-center ${
              index === active && !reduceMotion ? "hero-ken-burns" : ""
            }`}
          />
        </div>
      ))}

      <div
        aria-hidden="true"
        className="absolute inset-0 hidden bg-gradient-to-r from-brand-900/85 via-brand-900/55 to-brand-900/10 md:block"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-brand-900/30 to-transparent md:hidden"
      />

      <Link
        key={`${active}-caption`}
        href={current.href as never}
        prefetch={false}
        className="caption-in absolute right-6 bottom-14 hidden max-w-[280px] flex-col gap-0.5 rounded-card bg-brand-900/70 px-4 py-3 text-white backdrop-blur-md lg:flex"
      >
        <span className="text-caption font-semibold tracking-[0.1em] text-white/60 uppercase">
          {current.category}
        </span>
        <span className="text-body-sm font-semibold">{current.name}</span>
        <span className="flex items-center justify-between gap-3 text-body-sm text-brick-300">
          {current.price}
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
      </Link>

      <Link
        key={`${active}-mobile-caption`}
        href={current.href as never}
        prefetch={false}
        className="caption-in absolute bottom-4 left-4 flex max-w-[60vw] flex-col gap-0.5 rounded-card bg-brand-900/70 px-3 py-2 text-white backdrop-blur-md lg:hidden"
      >
        <span className="text-caption font-semibold tracking-[0.1em] text-white/60 uppercase">
          {current.category}
        </span>
        <span className="truncate text-body-sm font-semibold">{current.name}</span>
        <span className="text-caption font-medium text-brick-300">{current.price}</span>
      </Link>

      {count > 1 ? (
        <div className="absolute right-4 bottom-4 z-10 flex items-center gap-1.5 rounded-full bg-brand-900/45 px-1 backdrop-blur-sm md:right-6 md:bottom-5">
          {slides.map((slide, index) => (
            <button
              key={slide.image}
              type="button"
              aria-label={`Show photo ${index + 1} of ${count}`}
              aria-current={index === active ? "true" : undefined}
              onClick={() => setActive(index)}
              className="flex size-11 items-center justify-center"
            >
              <span
                className={`block rounded-full transition-[width,height,background-color] duration-300 ${
                  index === active
                    ? "h-1.5 w-6 bg-white"
                    : "size-1.5 bg-white/50 hover:bg-white/80"
                }`}
              />
            </button>
          ))}

          {!reduceMotion ? (
            <button
              type="button"
              onClick={() => setUserPaused((value) => !value)}
              aria-label={userPaused ? "Play featured photos" : "Pause featured photos"}
              className="flex size-11 items-center justify-center rounded-full text-white"
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
                className="size-3.5"
              >
                {userPaused ? (
                  <path d="M8 5.5v13l10-6.5-10-6.5Z" />
                ) : (
                  <path d="M7 5h3.5v14H7V5Zm6.5 0H17v14h-3.5V5Z" />
                )}
              </svg>
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
