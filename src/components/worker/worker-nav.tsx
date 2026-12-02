"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { en } from "@/i18n/en";

const items = [
  { href: "/worker/jobs", label: en.worker.navJobs },
  { href: "/worker/availability", label: en.worker.navAvailability },
  { href: "/worker/earnings", label: en.worker.navEarnings },
  { href: "/worker/profile", label: en.worker.navProfile },
] as const;

export function WorkerNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label={en.worker.navLabel}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex w-full max-w-[var(--layout-max-width)] items-stretch">
        {items.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-caption ${
                  active ? "font-semibold text-ink" : "text-muted"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1 w-6 rounded-pill ${active ? "bg-brick-500" : "bg-transparent"}`}
                />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
