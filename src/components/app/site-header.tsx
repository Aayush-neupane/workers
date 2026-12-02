import Link from "next/link";
import { brand, navigation } from "@/config/brand";

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-paper pt-[env(safe-area-inset-top)]">
      <div className="container-page flex min-h-16 items-center justify-between gap-4 py-3">
        <Link
          href="/"
          className="font-display text-[20px] font-semibold tracking-tight text-ink"
        >
          {brand.name}
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-6 md:flex">
          {navigation.marketing.map((item) => (
            <Link
              key={item.href}
              href={item.href as never}
              className="text-body-sm text-ink-2 underline-offset-4 hover:underline"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <Link
          href="/account"
          className="flex min-h-11 items-center rounded-control border border-control-line px-4 text-body-sm font-medium text-ink"
        >
          Sign in
        </Link>
      </div>
    </header>
  );
}
