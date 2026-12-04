import Link from "next/link";
import { brand } from "@/config/brand";
import { en } from "@/i18n/en";

const linkClass =
  "inline-flex min-h-11 min-w-11 items-center text-[14px] text-ink-2 transition-colors duration-[var(--motion-fast)] hover:text-ink hover:underline hover:underline-offset-4";

const bookLinks = [
  { href: "/services", label: en.footer.services },
  { href: "/how-it-works", label: en.footer.howItWorks },
  { href: "/help", label: en.footer.help },
  { href: "/contact", label: en.footer.contact },
] as const;

const proLinks = [
  { href: "/for-pros", label: en.footer.forPros },
  { href: "/signin", label: en.footer.account },
  { href: "/support", label: en.footer.support },
] as const;

const companyLinks = [
  { href: "/about", label: en.footer.about },
  { href: "/privacy", label: en.footer.privacy },
  { href: "/terms", label: en.footer.terms },
] as const;

function Column({ title, links }: { title: string; links: readonly { href: string; label: string }[] }) {
  return (
    <nav aria-label={title} className="flex flex-col gap-1">
      <h2 className="pb-1 text-[13px] font-semibold tracking-[0.02em] text-ink">{title}</h2>
      <ul className="flex flex-col">
        {links.map((item) => (
          <li key={item.href}>
            <Link href={item.href as never} prefetch={false} className={linkClass}>
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-paper pb-[calc(var(--layout-bottom-nav-height)+env(safe-area-inset-bottom)+0.5rem)] md:pb-0">
      <div className="mx-auto grid w-full max-w-[1200px] gap-8 px-4 py-10 sm:grid-cols-2 md:px-6 md:py-14 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div className="flex flex-col gap-2">
          <Link
            href="/"
            className="flex min-h-11 w-fit items-center gap-2 font-display text-[21px] font-semibold tracking-[-0.03em] text-ink"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="size-5 text-brick-500"
            >
              <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" />
              <circle cx="12" cy="11" r="2" />
            </svg>
            {brand.name}
          </Link>
          <p className="max-w-[30ch] text-[14px] leading-[22px] text-ink-2">{en.footer.tagline}</p>
          <a href={`tel:+977${brand.supportPhone}`} className={linkClass}>
            {en.footer.phoneLabel}{" "}
            <span className="ml-1 font-semibold tabular text-ink">{brand.supportPhone}</span>
          </a>
          <p className="text-[13px] text-muted">{en.footer.hours}</p>
          <p className="text-[13px] text-muted">Damak, Jhapa · Wards 1–10</p>
        </div>

        <Column title={en.footer.customersTitle} links={bookLinks} />
        <Column title={en.footer.forPros} links={proLinks} />
        <Column title={en.footer.companyTitle} links={companyLinks} />
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-1 px-4 py-5 md:flex-row md:items-center md:justify-between md:px-6">
          <p className="text-[13px] text-muted">{en.footer.rights}</p>
          <p className="text-[13px] text-muted">
            Fixed prices · Verified pros · Cash on completion
          </p>
        </div>
      </div>
    </footer>
  );
}
