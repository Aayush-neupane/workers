import Link from "next/link";
import { brand } from "@/config/brand";
import { en } from "@/i18n/en";

const linkClass =
  "inline-flex min-h-11 min-w-11 items-center text-body-sm text-ink-2 underline underline-offset-4";

const companyLinks = [
  { href: "/how-it-works", label: en.footer.howItWorks },
  { href: "/for-pros", label: en.footer.forPros },
  { href: "/about", label: en.footer.about },
  { href: "/contact", label: en.footer.contact },
] as const;

const supportLinks = [
  { href: "/services", label: en.footer.services },
  { href: "/help", label: en.footer.help },
  { href: "/account", label: en.footer.account },
  { href: "/privacy", label: en.footer.privacy },
  { href: "/terms", label: en.footer.terms },
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
      <div className="container-page grid gap-8 py-10 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] md:py-12">
        <div className="flex flex-col gap-2">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center font-display text-[19px] font-semibold tracking-tight text-ink"
          >
            {brand.name}
          </Link>
          <p className="max-w-[34ch] text-body-sm text-ink-2">{en.footer.tagline}</p>
          <a href={`tel:+977${brand.supportPhone}`} className={linkClass}>
            {en.footer.phoneLabel}{" "}
            <span className="ml-1 font-mono tabular text-ink">{brand.supportPhone}</span>
          </a>
          <p className="text-caption text-muted">{en.footer.hours}</p>
        </div>

        <nav aria-label={en.footer.companyTitle} className="flex flex-col gap-1">
          <h2 className="mono-label pb-1">{en.footer.companyTitle}</h2>
          <ul className="flex flex-wrap gap-x-4 md:flex-col md:gap-x-0">
            {companyLinks.map((item) => (
              <li key={item.href}>
                <Link href={item.href as never} prefetch={false} className={linkClass}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label={en.footer.supportTitle} className="flex flex-col gap-1">
          <h2 className="mono-label pb-1">{en.footer.supportTitle}</h2>
          <ul className="flex flex-wrap gap-x-4 md:flex-col md:gap-x-0">
            {supportLinks.map((item) => (
              <li key={item.href}>
                <Link href={item.href as never} prefetch={false} className={linkClass}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="border-t border-line">
        <div className="container-page py-4">
          <p className="text-caption text-muted">{en.footer.rights}</p>
        </div>
      </div>
    </footer>
  );
}
