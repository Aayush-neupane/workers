import Link from "next/link";
import { brand, navigation } from "@/config/brand";
import { en } from "@/i18n/en";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="container-page flex min-h-[72px] items-center justify-between gap-4 py-3">
        <Link
          href="/"
          className="flex min-h-11 shrink-0 items-center gap-2"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="size-6 text-brick-500"
          >
            <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" />
            <circle cx="12" cy="11" r="2" />
          </svg>
          <span className="font-display text-[21px] font-semibold tracking-[-0.02em] text-ink">
            {brand.name}
          </span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-7 md:flex">
          {navigation.marketing.map((item) => (
            <Link
              key={item.href}
              href={item.href as never}
              className="nav-link inline-flex min-h-11 min-w-11 items-center text-body-sm font-medium text-ink-2"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/signin"
            className="press hidden min-h-11 items-center rounded-pill px-3 text-body-sm font-medium text-ink underline-offset-4 hover:underline sm:inline-flex"
          >
            {en.account.signIn}
          </Link>
          <Link
            href="/services"
            prefetch={false}
            className="press inline-flex min-h-11 items-center justify-center rounded-pill bg-brand-700 px-5 text-body-sm font-medium text-white transition-colors duration-[var(--motion-fast)] hover:bg-brand-900"
          >
            {en.nav.bookService}
          </Link>
        </div>
      </div>
    </header>
  );
}
