"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type TabIcon =
  | "home"
  | "services"
  | "bookings"
  | "alerts"
  | "account"
  | "jobs"
  | "availability"
  | "earnings"
  | "profile"
  | "reviews";

export type BottomTab = {
  href: string;
  label: string;
  icon: TabIcon;
};

const ICONS: Record<TabIcon, ReactNode> = {
  home: <path d="M4 10.8 12 4l8 6.8V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.2Z" />,
  services: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </>
  ),
  bookings: (
    <>
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M3.5 10h17" />
    </>
  ),
  alerts: <path d="M18 9a6 6 0 1 0-12 0c0 7-3 7-3 7h18s-3 0-3-7M10.5 20a2 2 0 0 0 3 0" />,
  account: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </>
  ),
  jobs: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18" />
    </>
  ),
  availability: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  earnings: (
    <>
      <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H18a2 2 0 0 1 2 2v2H6.5A2.5 2.5 0 0 0 4 10.5v7A2.5 2.5 0 0 0 6.5 20H19a1 1 0 0 0 1-1V8" />
      <path d="M16 13h.01" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </>
  ),
  reviews: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" />,
};

/**
 * The app-style tab bar. Marketing uses it on phones; customer and pro screens
 * keep it as a floating dock on wide screens so their account pages stay reachable.
 */
export function BottomTabBar({
  items,
  label,
  desktop = false,
}: {
  items: readonly BottomTab[];
  label: string;
  desktop?: boolean;
}) {
  const pathname = usePathname();

  return (
    <nav
      aria-label={label}
      className={`fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] print:hidden ${
        desktop
          ? "md:inset-x-auto md:bottom-4 md:left-1/2 md:w-[27rem] md:-translate-x-1/2 md:rounded-pill md:border md:shadow-[0_18px_40px_-24px_rgba(7,52,74,0.55)]"
          : "md:hidden"
      }`}
    >
      <ul className="mx-auto flex w-full items-stretch">
        {items.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href as never}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-16 touch-manipulation flex-col items-center justify-center gap-0.5 px-1 text-[11px] leading-4 select-none ${
                  active ? "font-semibold text-ink" : "text-muted"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-7 min-w-8 items-center justify-center rounded-pill px-2 transition-colors duration-[var(--motion-fast)] ${
                    active ? "bg-brick-100 text-brand-700" : "text-muted"
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={active ? 2.1 : 1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="size-[18px]"
                  >
                    {ICONS[item.icon]}
                  </svg>
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
