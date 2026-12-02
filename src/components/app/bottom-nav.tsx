"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navigation } from "@/config/brand";
import { en } from "@/i18n/en";

/** Customer bottom navigation: 64px + safe area, 44px targets, active state. */
export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Customer"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex w-full max-w-[var(--layout-max-width)] items-stretch">
        {navigation.customer.map((item) => {
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href as never}
                aria-current={active ? "page" : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-caption ${
                  active ? "font-semibold text-ink" : "text-muted"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1 w-6 rounded-pill ${
                    active ? "bg-brick-500" : "bg-transparent"
                  }`}
                />
                {en.nav[item.labelKey]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
