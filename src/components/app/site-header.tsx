import Link from "next/link";
import { brand, navigation } from "@/config/brand";
import { en } from "@/i18n/en";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="container-page flex min-h-16 items-center justify-between gap-4 py-3">
        <Link
          href="/"
          className="flex min-h-11 items-center font-display text-[20px] font-semibold tracking-tight text-ink"
        >
          {brand.name}
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-6 md:flex">
          {navigation.marketing.map((item) => (
            <Link
              key={item.href}
              href={item.href as never}
              className="nav-link inline-flex min-h-11 min-w-11 items-center justify-center text-body-sm text-ink-2"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <Link
          href="/account"
          prefetch={false}
          className="press flex min-h-11 items-center rounded-control border border-control-line px-4 text-body-sm font-medium text-ink transition-colors duration-[var(--motion-fast)] hover:border-ink"
        >
          {en.nav.accountShort}
        </Link>
      </div>
    </header>
  );
}
