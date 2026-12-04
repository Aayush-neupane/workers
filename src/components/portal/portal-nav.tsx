"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type PortalNavItem = { href: string; label: string };

export function PortalNav({ items, label }: { items: readonly PortalNavItem[]; label: string }) {
  const pathname = usePathname();

  return (
    <nav aria-label={label} className="hidden items-center gap-1 md:flex">
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href as never}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-control px-3 text-[13.5px] font-medium transition-colors duration-[var(--motion-fast)] ${
              active
                ? "bg-surface-2 text-ink"
                : "text-ink-2 hover:bg-surface-2/70 hover:text-ink"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
