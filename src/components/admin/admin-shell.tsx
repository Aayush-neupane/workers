"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { brand } from "@/config/brand";
import { useDict } from "@/i18n/client";
import type { AdminNavItem } from "@/features/admin/navigation";

function isActive(pathname: string, href: string): boolean {
  return href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
}

/** Office shell: desktop sidebar, mobile top bar with a disclosure menu. */
export function AdminShell({
  items,
  children,
  dev = false,
}: {
  items: AdminNavItem[];
  children: React.ReactNode;
  dev?: boolean;
}) {
  const t = useDict();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <div className="portal min-h-dvh bg-paper lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="hidden border-r border-line bg-surface lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <div className="border-b border-line px-5 py-4">
          <Link
            href="/admin"
            className="inline-flex min-h-11 items-center gap-2 font-display text-[19px] font-semibold tracking-tight text-ink"
          >
            <span
              aria-hidden="true"
              className="font-devanagari grid size-8 place-items-center rounded-[9px] bg-brand-900 text-[16px] font-semibold text-brick-300"
            >
              स
            </span>
            {brand.name}
          </Link>
          <p className="mono-label mt-1">{t.admin.shellLabel}</p>
        </div>
        <nav aria-label={t.admin.shellLabel} className="flex-1 overflow-y-auto p-3">
          <ul className="flex flex-col gap-1">
            {items.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href as never}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 items-center rounded-control px-3 text-body-sm ${
                      active ? "bg-surface-2 font-semibold text-ink" : "text-ink-2"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="border-t border-line p-3">
          <Link
            href="/"
            className="flex min-h-11 items-center rounded-control px-3 text-body-sm text-ink-2 underline underline-offset-4"
          >
            {t.admin.viewSite}
          </Link>
          {dev ? (
            <a
              href="/dev"
              className="flex min-h-11 items-center rounded-control px-3 text-body-sm text-ink-2 underline underline-offset-4"
            >
              {t.dev.quickTitle}
            </a>
          ) : null}
        </div>
      </aside>

      <div className="min-w-0">
        <header className="border-b border-line bg-surface pt-[env(safe-area-inset-top)] lg:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <Link href="/admin" className="flex min-h-11 items-center gap-2 font-display text-[19px] font-semibold text-ink">
              <span
                aria-hidden="true"
                className="font-devanagari grid size-8 place-items-center rounded-[9px] bg-brand-900 text-[16px] font-semibold text-brick-300"
              >
                स
              </span>
              {brand.name}
            </Link>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((value) => !value)}
              className="min-h-11 rounded-control border border-control-line px-4 text-body-sm font-medium text-ink"
            >
              {t.admin.shellLabel}
            </button>
          </div>
          {open ? (
            <nav aria-label={t.admin.shellLabel} className="border-t border-line px-4 pb-4">
              <ul className="grid grid-cols-2 gap-1 pt-2">
                {items.map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href as never}
                        aria-current={active ? "page" : undefined}
                        onClick={() => setOpen(false)}
                        className={`flex min-h-11 items-center rounded-control px-3 text-body-sm ${
                          active ? "bg-surface-2 font-semibold text-ink" : "text-ink-2"
                        }`}
                      >
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {dev ? (
                <a
                  href="/dev"
                  className="mt-2 flex min-h-11 items-center rounded-control px-3 text-body-sm text-ink-2 underline underline-offset-4"
                >
                  {t.dev.quickTitle}
                </a>
              ) : null}
            </nav>
          ) : null}
        </header>

        <main id="main" className="mx-auto w-full max-w-[1440px] px-4 py-6 md:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
