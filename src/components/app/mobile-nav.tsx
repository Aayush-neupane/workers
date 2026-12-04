"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { brand } from "@/config/brand";
import { en } from "@/i18n/en";

type LinkItem = { href: string; label: string };

/** Thumbtack-style mobile menu: a small disclosure under the header. */
export function MobileNav({ links }: { links: readonly LinkItem[] }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);

    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((value) => !value)}
        className="press flex min-h-11 min-w-11 items-center justify-center rounded-control text-ink"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          aria-hidden="true"
          className="size-6"
        >
          {open ? (
            <path d="M6 6l12 12M18 6 6 18" />
          ) : (
            <path d="M4 7h16M4 12h16M4 17h16" />
          )}
        </svg>
      </button>

      {open ? (
        <div
          id="mobile-menu"
          className="fixed inset-x-0 top-[calc(64px+env(safe-area-inset-top))] bottom-0 z-40 flex flex-col overflow-y-auto overscroll-contain border-b border-line bg-paper px-4 pt-2 pb-8 shadow-[0_18px_30px_-24px_rgba(7,52,74,0.5)]"
        >
          <nav aria-label="Mobile" className="flex flex-col">
            {links.map((item) => (
              <Link
                key={item.href}
                href={item.href as never}
                onClick={() => setOpen(false)}
                className="flex min-h-12 items-center border-b border-line text-body font-medium text-ink"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/signin"
              onClick={() => setOpen(false)}
              className="flex min-h-12 items-center border-b border-line text-body font-medium text-ink"
            >
              {en.account.signIn}
            </Link>
            <Link
              href="/services"
              onClick={() => setOpen(false)}
              prefetch={false}
              className="mt-4 flex min-h-12 items-center justify-center rounded-pill bg-brand-700 px-5 text-body font-semibold text-brick-300"
            >
              {en.nav.bookService}
            </Link>
          </nav>

          <div className="mt-auto flex flex-col gap-1 pt-10">
            <p className="text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">
              {en.footer.phoneLabel}
            </p>
            <a
              href={`tel:+977${brand.supportPhone}`}
              className="flex min-h-11 items-center text-[15px] font-semibold tabular text-ink"
            >
              {brand.supportPhone}
            </a>
            <p className="text-[13px] text-muted">{en.footer.hours}</p>
            <p className="text-[13px] text-muted">Damak, Jhapa · Wards 1–10</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
