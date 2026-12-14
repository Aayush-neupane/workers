"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

const HIDDEN_PATHS = ["/signin", "/privacy", "/terms"];

/**
 * Thumbtack's floating search: slides in after the hero has scrolled away so
 * the main action is always one tap from anywhere on the page.
 */
export function StickySearch() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let shown = false;
    let frame = 0;

    const update = () => {
      const next = window.scrollY > 700;
      if (next !== shown) {
        shown = next;
        setVisible(next);
      }
    };

    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  if (HIDDEN_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))) {
    return null;
  }

  return (
    <div
      inert={!visible}
      aria-hidden={!visible}
      className={`fixed inset-x-0 top-0 z-40 border-b border-line/70 bg-paper/95 backdrop-blur-md transition-[transform,opacity] duration-200 ease-[var(--ease-out)] ${
        visible ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-full opacity-0"
      }`}
    >
      <div className="mx-auto flex min-h-[64px] w-full max-w-[1000px] items-center px-4 py-2 md:px-6">
        <form
          role="search"
          action="/services"
          method="get"
          className="flex w-full items-center gap-2 rounded-pill border border-line bg-surface p-1.5 shadow-[0_10px_26px_-22px_rgba(7,52,74,0.55)]"
        >
        <label htmlFor="sticky-search" className="sr-only">
          Search services
        </label>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          aria-hidden="true"
          className="ml-2 size-5 shrink-0 text-ink-2"
        >
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4 4" />
        </svg>
        <input
          id="sticky-search"
          type="search"
          name="q"
          autoComplete="off"
          placeholder="Search a service"
          tabIndex={visible ? undefined : -1}
          className="h-11 min-w-0 flex-1 bg-transparent text-body-sm text-ink placeholder:text-muted focus:outline-none"
        />
        <span className="hidden h-11 items-center gap-1.5 rounded-pill border border-line px-3 text-body-sm text-ink-2 sm:flex">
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
            <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" />
            <circle cx="12" cy="11" r="2" />
          </svg>
          Damak
        </span>
        <button
          type="submit"
          tabIndex={visible ? undefined : -1}
          className="press inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-pill bg-brand-700 px-4 text-body-sm font-semibold text-brick-300 transition-colors duration-150 hover:bg-brand-900"
        >
          Search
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
        </button>
      </form>
      </div>
    </div>
  );
}
