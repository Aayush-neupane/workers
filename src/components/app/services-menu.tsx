"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CategoryIcon } from "@/components/app/category-icon";

type Category = { slug: string; name: string };

/** Thumbtack-style "Explore" menu: six categories under the Services link. */
export function ServicesMenu({ categories }: { categories: Category[] }) {
  const [open, setOpen] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };

    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <div
      ref={menuRef}
      className="relative hidden md:block"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        if (!focusWithin) setOpen(false);
      }}
      onFocus={() => setFocusWithin(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          setFocusWithin(false);
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="services-menu"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 text-body-sm font-medium text-ink-2 transition-colors duration-[var(--motion-fast)] hover:text-ink"
      >
        Services
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`size-4 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open ? (
        <div
          id="services-menu"
          className="absolute top-full left-1/2 z-50 w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 pt-3 lg:w-[520px]"
        >
          <div className="panel-in rounded-card border border-line bg-surface p-3 shadow-[0_24px_50px_-34px_rgba(7,52,74,0.55)]">
            <ul className="grid grid-cols-2 gap-1">
              {categories.map((category) => (
                <li key={category.slug}>
                  <Link
                    href={`/services?category=${category.slug}` as never}
                    prefetch={false}
                    onClick={() => setOpen(false)}
                    className="flex min-h-12 items-center gap-3 rounded-control px-3 text-body-sm font-medium text-ink transition-colors hover:bg-brick-100"
                  >
                    <span className="flex size-9 items-center justify-center rounded-full bg-brick-100 text-brick-600">
                      <CategoryIcon slug={category.slug} />
                    </span>
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-2 border-t border-line pt-2">
              <Link
                href="/services"
                prefetch={false}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center gap-1.5 px-3 text-body-sm font-medium text-brick-600"
              >
                All services and prices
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
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
