import Link from "next/link";
import { brand } from "@/config/brand";
import { getActor } from "@/features/auth/session";
import { getAdminSettings, serviceAreaLabel } from "@/features/admin/settings";
import { homePathFor } from "@/features/auth/home-path";
import { dict } from "@/i18n/server";

const linkClass =
  "inline-flex min-h-11 min-w-11 items-center text-body-sm text-ink-2 transition-colors duration-[var(--motion-fast)] hover:text-ink hover:underline hover:underline-offset-4";

function Column({ title, links }: { title: string; links: readonly { href: string; label: string }[] }) {
  return (
    <nav aria-label={title} className="flex flex-col gap-1">
      <h2 className="pb-1 text-body-sm font-semibold tracking-[0.02em] text-ink">{title}</h2>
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

export async function SiteFooter() {
  const [t, actor, settings] = await Promise.all([dict(), getActor(), getAdminSettings()]);
  const accountHref = actor ? homePathFor(actor.roles) : "/signin";

  const bookLinks = [
    { href: "/services", label: t.footer.services },
    { href: "/how-it-works", label: t.footer.howItWorks },
    { href: "/help", label: t.footer.help },
    { href: "/contact", label: t.footer.contact },
  ] as const;

  const proLinks = [
    { href: "/for-pros", label: t.footer.forPros },
    { href: "/app", label: t.footer.getApp },
    { href: accountHref, label: t.footer.account },
    { href: "/support", label: t.footer.support },
  ] as const;

  const companyLinks = [
    { href: "/about", label: t.footer.about },
    { href: "/privacy", label: t.footer.privacy },
    { href: "/terms", label: t.footer.terms },
  ] as const;

  return (
    <footer className="mt-auto border-t border-line bg-paper pb-[calc(var(--layout-bottom-nav-height)+env(safe-area-inset-bottom)+0.5rem)] md:pb-0">
      <div className="mx-auto grid w-full max-w-[1200px] gap-8 px-4 py-10 sm:grid-cols-2 md:px-6 md:py-14 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div className="flex flex-col gap-2">
          <Link
            href="/"
            className="flex min-h-11 w-fit items-center gap-2 font-display text-title font-semibold tracking-[-0.03em] text-ink"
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
          <p className="max-w-[30ch] text-body-sm leading-[22px] text-ink-2">{t.footer.tagline}</p>
          <a href={`tel:+977${brand.supportPhone}`} className={linkClass}>
            {t.footer.phoneLabel}{" "}
            <span className="ml-1 font-semibold tabular text-ink">{brand.supportPhone}</span>
          </a>
          <p className="text-body-sm text-muted">{t.footer.hours}</p>
          <p className="text-body-sm text-muted">{serviceAreaLabel(settings)}</p>
        </div>

        <Column title={t.footer.customersTitle} links={bookLinks} />
        <Column title={t.footer.forPros} links={proLinks} />
        <Column title={t.footer.companyTitle} links={companyLinks} />
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-1 px-4 py-5 md:flex-row md:items-center md:justify-between md:px-6">
          <p className="text-body-sm text-muted">{t.footer.rights}</p>
          <p className="text-body-sm text-muted">{t.footer.tagline}</p>
        </div>
      </div>
    </footer>
  );
}
