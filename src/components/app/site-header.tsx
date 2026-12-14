import Link from "next/link";
import { brand } from "@/config/brand";
import { HeaderAccountLink } from "@/components/app/header-account-link";
import { getActor } from "@/features/auth/session";
import { getAdminSettings, serviceAreaLabel } from "@/features/admin/settings";
import { LanguageToggle } from "@/components/app/language-toggle";
import { MobileNav } from "@/components/app/mobile-nav";
import { ServicesMenu } from "@/components/app/services-menu";
import { getHeaderCategories } from "@/features/catalog/header-categories";
import { dict, locale } from "@/i18n/server";

export async function SiteHeader({
  sticky = true,
  withServicesMenu = false,
}: {
  sticky?: boolean;
  withServicesMenu?: boolean;
}) {
  const [t, current, categories, actor, settings] = await Promise.all([
    dict(),
    locale(),
    withServicesMenu ? getHeaderCategories() : Promise.resolve([]),
    getActor(),
    getAdminSettings(),
  ]);
  const signedIn = actor !== null;
  const roles = actor?.roles ?? [];

  const links = [
    { href: "/services", label: t.nav.services },
    { href: "/how-it-works", label: t.footer.howItWorks },
    { href: "/for-pros", label: t.footer.forPros },
    { href: "/contact", label: t.footer.contact },
  ] as const;

  return (
    <header
      className={`${
        sticky ? "sticky top-0" : "relative"
      } z-30 border-b border-line/70 bg-paper pt-[env(safe-area-inset-top)]`}
    >
      <div className="relative mx-auto flex min-h-[64px] w-full max-w-[1440px] items-center justify-between gap-4 px-4 py-2 md:px-6">
        <Link href="/" className="flex min-h-11 shrink-0 items-center gap-2">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="size-6 text-brick-500"
          >
            <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" />
            <circle cx="12" cy="11" r="2" />
          </svg>
          <span className="font-display text-title font-semibold tracking-[-0.03em] text-ink">
            {brand.name}
          </span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-4 md:flex lg:gap-7">
          {withServicesMenu ? (
            <ServicesMenu categories={categories} />
          ) : null}
          {(withServicesMenu ? links.slice(1) : links).map((item) => (
            <Link
              key={item.href}
              href={item.href as never}
              className="inline-flex min-h-11 min-w-11 items-center justify-center text-body-sm font-medium text-ink-2 transition-colors duration-[var(--motion-fast)] hover:text-ink"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden shrink-0 items-center gap-3 md:flex">
          <LanguageToggle initial={current} />
          <HeaderAccountLink variant="desktop" signedIn={signedIn} roles={roles} />
          <Link
            href="/services"
            prefetch={false}
            className="press inline-flex min-h-11 items-center justify-center rounded-pill bg-brick-100 px-5 text-body-sm font-semibold text-brand-700 transition-colors duration-[var(--motion-fast)] hover:bg-brand-700 hover:text-brick-300"
          >
            {t.nav.bookService}
          </Link>
        </div>

        <MobileNav links={links} locale={current} signedIn={signedIn} roles={roles} areaLabel={serviceAreaLabel(settings)} />
      </div>
    </header>
  );
}
