import Link from "next/link";
import { brand } from "@/config/brand";
import { en } from "@/i18n/en";

const linkClass =
  "inline-flex min-h-11 min-w-11 items-center justify-center text-body-sm text-ink-2 underline";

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
            <Link href="/about" className={linkClass}>
              {en.footer.about}
            </Link>
          </li>
          <li>
            <Link href="/help" className={linkClass}>
              {en.footer.help}
            </Link>
          </li>
          <li>
            <Link href="/privacy" className={linkClass}>
              {en.footer.privacy}
            </Link>
          </li>
          <li>
            <Link href="/terms" className={linkClass}>
              {en.footer.terms}
            </Link>
          </li>
          <li>
            <Link href="/account" className={linkClass}>
              {en.nav.account}
            </Link>
          </li>
        </ul>
      </div>
    </footer>
  );
}
