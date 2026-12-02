import Link from "next/link";
import { brand } from "@/config/brand";
import { en } from "@/i18n/en";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
      <div className="container-page flex flex-col gap-4 py-8 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1">
          <span className="font-display text-[18px] font-semibold text-ink">
            {brand.name}
          </span>
          <span className="text-body-sm text-muted">{brand.tagline}</span>
        </div>
        <p className="text-caption text-muted">{en.footer.rights}</p>
        <ul className="flex flex-wrap gap-4">
          <li>
            <Link href="/account" className="text-body-sm text-ink-2 underline">
              Account
            </Link>
          </li>
          <li>
            <Link href="/bookings" className="text-body-sm text-ink-2 underline">
              Bookings
            </Link>
          </li>
        </ul>
      </div>
    </footer>
  );
}
