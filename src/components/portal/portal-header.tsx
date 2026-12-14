import Link from "next/link";
import { brand } from "@/config/brand";
import { SignOutButton } from "@/components/app/sign-out-button";
import { PortalNav } from "@/components/portal/portal-nav";
import { fill } from "@/i18n/en";
import { dict, locale } from "@/i18n/server";
import { LanguageToggle } from "@/components/app/language-toggle";
import { maskPhone } from "@/lib/format";
import { safeInternalPath } from "@/lib/paths";
import { PortalDropdown } from "@/components/portal/portal-dropdown";

export type PortalRole = "customer" | "worker";

type PortalNotification = {
  id: string;
  title: string;
  body: string;
  href: string;
  readAt: string | null;
};

function BellIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-5"
    >
      <path d="M18 9a6 6 0 1 0-12 0c0 7-3 7-3 7h18s-3 0-3-7M10.5 20a2 2 0 0 0 3 0" />
    </svg>
  );
}

function Chevron() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-4 text-muted"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export async function PortalHeader({  role,
  name,
  phone,
  notifications,
  unread,
}: {
  role: PortalRole;
  name?: string | null;
  phone?: string | null;
  notifications: PortalNotification[];
  unread: number;
}) {
  const t = await dict();
  const current = await locale();
  const LINKS: Record<PortalRole, { href: string; label: string }[]> = {
    customer: [
      { href: "/services", label: t.nav.services },
      { href: "/bookings", label: t.nav.bookings },
      { href: "/alerts", label: t.nav.alerts },
      { href: "/support", label: t.support.title },
    ],
    worker: [
      { href: "/worker/jobs", label: t.worker.navJobs },
      { href: "/worker/availability", label: t.worker.navAvailability },
      { href: "/worker/earnings", label: t.worker.navEarnings },
      { href: "/worker/profile", label: t.worker.navProfile },
    ],
  };

  const ACCOUNT_LINKS: Record<PortalRole, { href: string; label: string }[]> = {
    customer: [
      { href: "/bookings", label: t.bookings.heading },
      { href: "/rewards", label: t.portal.viewRewards },
      { href: "/alerts", label: t.nav.alerts },
      { href: "/account", label: t.account.heading },
      { href: "/support", label: t.support.title },
    ],
    worker: [
      { href: "/worker/jobs", label: t.worker.heading },
      { href: "/worker/earnings", label: t.worker.navEarnings },
      { href: "/worker/reviews", label: t.worker.navReviews },
      { href: "/worker/profile", label: t.worker.profileTitle },
    ],
  };

  const home = role === "worker" ? "/worker/jobs" : "/bookings";
  const accountHref = role === "worker" ? "/worker/profile" : "/account";
  const roleLabel = role === "worker" ? t.portal.roleWorker : t.portal.roleCustomer;
  const initial = (name?.trim().charAt(0) || roleLabel.charAt(0)).toUpperCase();
  const latest = notifications.slice(0, 3);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="container-page flex min-h-16 items-center justify-between gap-3">
        <Link href={home as never} className="flex min-h-11 shrink-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="font-devanagari grid size-9 place-items-center rounded-[10px] bg-brand-900 text-heading leading-none font-semibold text-brick-300 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]"
          >
            स
          </span>
          <span className="leading-none">
            <span className="block font-display text-heading font-semibold tracking-[-0.035em] text-ink">
              {brand.name}
            </span>
            <span className="mono-label mt-1 hidden text-caption tracking-[0.19em] text-muted sm:block">
              Ramro Sewa · Sajilo Jeevan
            </span>
          </span>
        </Link>

        <PortalNav items={LINKS[role]} label={roleLabel} />

        <div className="flex shrink-0 items-center gap-1">
          <PortalDropdown
            id="portal-notifications"
            triggerLabel={unread > 0
                  ? `${t.portal.notifications}, ${fill(t.alerts.unread, { count: unread })}`
                  : t.portal.notifications}
            triggerClassName="relative flex min-h-11 min-w-11 items-center justify-center rounded-pill text-ink-2 transition-colors duration-[var(--motion-fast)] hover:bg-surface-2 hover:text-ink"
            trigger={
              <>
                <BellIcon />
                {unread > 0 ? (
                  <span className="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-pill bg-brick-500 px-1 text-caption leading-4 font-semibold text-white">
                    {unread > 9 ? "9+" : unread}
                  </span>
                ) : null}
              </>
            }
          >
            <div className="absolute right-0 z-50 mt-2 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-card border border-line bg-surface shadow-[0_24px_56px_-28px_rgba(20,28,23,0.35)]">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <p className="mono-label text-muted">{t.portal.notifications}</p>
                <Link href="/alerts" className="inline-flex min-h-11 min-w-11 items-center justify-center px-1 text-caption font-medium text-brand-700 underline underline-offset-4">
                  {t.portal.viewAlerts}
                </Link>
              </div>
              {latest.length === 0 ? (
                <p className="px-4 py-5 text-body-sm text-ink-2">{t.portal.allCaughtUp}</p>
              ) : (
                <ul className="divide-y divide-line">
                  {latest.map((notification) => (
                    <li key={notification.id}>
                      <Link
                        href={safeInternalPath(notification.href, "/alerts") as never}
                        className="flex min-h-11 flex-col gap-0.5 px-4 py-3 hover:bg-surface-2/70"
                      >
                        <span className="text-body-sm font-semibold text-ink">{notification.title}</span>
                        <span className="line-clamp-2 text-caption text-ink-2">{notification.body}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </PortalDropdown>

          <PortalDropdown
            id="portal-account"
            triggerLabel={t.nav.accountShort}
            triggerClassName="hidden min-h-11 cursor-pointer items-center gap-2 rounded-pill border border-line bg-surface/70 py-1 pr-2.5 pl-1 text-body-sm font-semibold text-ink transition-colors duration-[var(--motion-fast)] hover:border-line-strong hover:bg-surface md:flex"
            trigger={
              <>
                <span className="grid size-8 place-items-center rounded-full bg-brand-900 text-body-sm font-semibold text-brick-300">
                  {initial}
                </span>
                <span className="max-w-24 truncate">{name?.trim() || t.nav.accountShort}</span>
                <Chevron />
              </>
            }
          >
            <div className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-card border border-line bg-surface py-1.5 shadow-[0_24px_56px_-28px_rgba(20,28,23,0.35)]">
              <p className="mono-label truncate px-4 pt-2 pb-2.5 text-muted">
                {roleLabel}
                {phone ? ` · ${maskPhone(phone)}` : ""}
              </p>
              <div className="mx-4 mb-1 h-px bg-line" />
              {ACCOUNT_LINKS[role].map((item) => (
                <Link
                  key={item.href}
                  href={item.href as never}
                  className="flex min-h-11 items-center px-4 text-body-sm font-medium text-ink transition-colors hover:bg-surface-2/70"
                >
                  {item.label}
                </Link>
              ))}
              <div className="mx-4 my-1.5 h-px bg-line" />
              <div className="px-4 py-1">
                <LanguageToggle initial={current} />
              </div>
              <div className="px-4 py-1">
                <SignOutButton />
              </div>
            </div>
          </PortalDropdown>

          <Link
            href={accountHref as never}
            aria-label={t.nav.accountShort}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-brand-900 text-body-sm font-semibold text-brick-300 md:hidden"
          >
            {initial}
          </Link>
        </div>
      </div>
    </header>
  );
}
