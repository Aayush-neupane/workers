import type { Metadata } from "next";
import Link from "next/link";
import { NextVisitCard } from "@/components/portal/next-visit-card";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { PortalStat } from "@/components/portal/portal-stat";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getAdminSettings } from "@/features/admin/settings";
import { getActor } from "@/features/auth/session";
import { listCustomerBookings } from "@/features/booking/booking";
import { STATUS_LABEL_KEYS } from "@/features/booking/state";
import { listNotifications } from "@/features/notifications/notifications";
import { listCustomerQuotes } from "@/features/quotes/quotes";
import { getRewardBalance } from "@/features/rewards/rewards";
import { dict } from "@/i18n/server";
import { fill } from "@/i18n/en";
import { safeInternalPath } from "@/lib/paths";
import { formatSlotRange } from "@/lib/time";

export const metadata: Metadata = {
  title: "Bookings",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const CLOSED = new Set(["COMPLETED", "CANCELLED", "EXPIRED", "NO_SHOW"]);

import type { Dict } from "@/i18n/dict";

function statusLabel(t: Dict, status: keyof typeof STATUS_LABEL_KEYS): string {
  return t.booking.status[STATUS_LABEL_KEYS[status] as keyof typeof t.booking.status];
}

function statusTone(status: string): "success" | "neutral" | "accent" {
  if (status === "COMPLETED") return "success";
  if (["CANCELLED", "EXPIRED", "NO_SHOW"].includes(status)) return "neutral";
  return "accent";
}

export default async function BookingsPage() {
  const t = await dict();
  const actor = await getActor();

  if (!actor) {
    return (
      <div className="container-page flex max-w-[42rem] flex-col gap-6 py-8">
        <h1 className="font-display text-display-lg text-ink">{t.bookings.heading}</h1>
        <EmptyState
          title={t.account.signIn}
          body={t.bookings.signIn}
          action={{ href: "/signin?next=/bookings", label: t.account.signIn }}
        />
      </div>
    );
  }

  const settings = await getAdminSettings();
  const [bookings, quotes, balance, notifications] = await Promise.all([
    listCustomerBookings(actor.userId),
    settings.featureFlags.quotes ? listCustomerQuotes(actor.userId) : Promise.resolve([]),
    settings.featureFlags.rewards ? getRewardBalance(actor.userId) : Promise.resolve(0),
    listNotifications(actor.userId),
  ]);

  const upcoming = bookings
    .filter((booking) => !CLOSED.has(booking.status))
    .sort((left, right) => left.slotStart.localeCompare(right.slotStart));
  const history = bookings.filter((booking) => CLOSED.has(booking.status));
  const nextVisit = upcoming[0];
  const alsoUpcoming = upcoming.slice(1);
  const activeQuotes = quotes.filter(
    (quote) => quote.status !== "ACCEPTED" && quote.status !== "CANCELLED",
  );
  const pastQuotes = quotes.filter(
    (quote) => quote.status === "ACCEPTED" || quote.status === "CANCELLED",
  );
  const completed = bookings.filter((booking) => booking.status === "COMPLETED").length;
  const unread = notifications.filter((notification) => !notification.readAt).length;

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={t.portal.customerEyebrow}
        title={t.bookings.heading}
        body={t.portal.customerBody}
        actions={
          <Link href="/services" className={buttonClasses("primary", "sm")}>
            {t.portal.bookService}
          </Link>
        }
      />

      <div className="container-page py-8">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
          <PortalStat
            label={t.portal.upcoming}
            value={String(upcoming.length)}
            hint={t.bookings.statsActive}
          />
          <PortalStat label={t.bookings.completedLabel} value={String(completed)} hint={t.bookings.statsFinished} />
          <PortalStat
            label={t.portal.activeQuotes}
            value={String(activeQuotes.length)}
            hint={t.bookings.statsQuotes}
          />
          <PortalStat
            label={t.portal.loyalty}
            value={t.bookings.pointsShort.replace("{count}", String(balance))}
            hint={settings.featureFlags.rewards ? t.bookings.statsRewardsReady : t.bookings.statsRewardsOff}
          />
        </dl>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_320px]">
          <div className="flex min-w-0 flex-col gap-8">
            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 className="font-display text-title font-semibold text-ink">
                  {t.portal.upcoming}
                </h2>
                <span className="mono-label text-muted">
                  {t.bookings.activeCount.replace("{count}", String(upcoming.length))}
                </span>
              </div>

              {!nextVisit ? (
                <EmptyState
                  title={t.bookings.noUpcoming}
                  body={t.bookings.noUpcomingBody}
                  action={{ href: "/services", label: t.portal.bookService }}
                />
              ) : (
                <div className="flex flex-col gap-4">
                  <NextVisitCard booking={nextVisit} t={t} />

                  {alsoUpcoming.length > 0 ? (
                    <div className="flex flex-col gap-2">
                      <p className="mono-label text-muted">{t.bookings.alsoUpcoming}</p>
                      <ul className="flex flex-col gap-2">
                        {alsoUpcoming.map((booking) => (
                          <li key={booking.id}>
                            <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                              <div className="min-w-0">
                                <p className="mono-label text-muted">{booking.bookingNo}</p>
                                <p className="font-display text-heading font-semibold text-ink">
                                  {booking.service.name}
                                </p>
                                <p className="text-caption text-ink-2">
                                  {formatSlotRange(
                                    new Date(booking.slotStart),
                                    new Date(booking.slotEnd),
                                  )}
                                </p>
                              </div>
                              <div className="flex items-center gap-3">
                                <Badge tone={statusTone(booking.status)}>
                                  {statusLabel(t, booking.status)}
                                </Badge>
                                <Link
                                  href={`/bookings/${booking.id}`}
                                  className="inline-flex min-h-11 items-center text-caption font-medium text-brand-700 underline underline-offset-4"
                                >
                                  {t.bookings.track}
                                </Link>
                              </div>
                            </Card>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              )}
            </section>

            {activeQuotes.length > 0 ? (
              <section className="flex flex-col gap-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 className="font-display text-title font-semibold text-ink">
                    {t.portal.activeQuotes}
                  </h2>
                  <span className="mono-label text-muted">
                    {t.bookings.openCount.replace("{count}", String(activeQuotes.length))}
                  </span>
                </div>
                <ul className="flex flex-col gap-3">
                  {activeQuotes.map((quote) => (
                    <li key={quote.id}>
                      <Link href={`/quotes/${quote.id}`} className="block">
                        <Card className="flex flex-wrap items-center justify-between gap-3 p-4 transition-colors hover:border-line-strong">
                          <div className="min-w-0">
                            <p className="mono-label text-muted">{quote.serviceName}</p>
                            <p className="mt-1 font-display text-heading font-semibold text-ink">
                              {quote.title}
                            </p>
                            <p className="text-caption text-ink-2">
                              {quote.proposalCount === 0
                                ? t.bookings.quotesReviewing
                                : quote.proposalCount === 1
                                  ? t.bookings.quotesReceivedOne
                                  : t.bookings.quotesReceived.replace(
                                      "{count}",
                                      String(quote.proposalCount),
                                    )}
                            </p>
                          </div>
                          <span className="text-body-sm font-medium text-brand-700 underline underline-offset-4">
                            {t.bookings.viewQuotes}
                          </span>
                        </Card>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {pastQuotes.length > 0 ? (
              <details className="flex flex-col gap-3">
                <summary className="flex min-h-11 cursor-pointer items-center font-display text-title font-semibold text-ink">
                  {t.bookings.pastQuotes.replace("{count}", String(pastQuotes.length))}
                </summary>
                <ul className="mt-3 flex flex-col gap-3">
                  {pastQuotes.map((quote) => (
                    <li key={quote.id}>
                      <Link href={`/quotes/${quote.id}`} className="block">
                        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                          <div>
                            <p className="font-display text-body font-semibold text-ink">{quote.title}</p>
                            <p className="text-caption text-ink-2">
                              {quote.proposalCount === 1
                                ? t.bookings.proposalCountOne
                                : t.bookings.proposalCount.replace(
                                    "{count}",
                                    String(quote.proposalCount),
                                  )}
                            </p>
                          </div>
                          <Badge tone={quote.status === "ACCEPTED" ? "success" : "neutral"}>
                            {t.quotes.status[quote.status]}
                          </Badge>
                        </Card>
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}

            {history.length > 0 ? (
              <section className="flex flex-col gap-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 className="font-display text-title font-semibold text-ink">
                    {t.portal.history}
                  </h2>
                  <span className="mono-label text-muted">
                    {t.bookings.pastCount.replace("{count}", String(history.length))}
                  </span>
                </div>
                <ul className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
                  {history.map((booking) => (
                    <li key={booking.id}>
                      <Link
                        href={`/bookings/${booking.id}`}
                        className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-2/50"
                      >
                        <span className="min-w-0">
                          <span className="mono-label block text-muted">{booking.bookingNo}</span>
                          <span className="text-body-sm text-ink">{booking.service.name}</span>
                          <span className="block text-caption text-muted">
                            {formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))}
                          </span>
                        </span>
                        <span className="flex items-center gap-3">
                          <Badge tone={statusTone(booking.status)}>
                            {statusLabel(t, booking.status)}
                          </Badge>
                          <span className="text-caption font-medium text-brand-700 underline underline-offset-4">
                            {t.bookings.track}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>

          <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
            <div className="rounded-sheet bg-brand-900 p-5 text-white shadow-[0_24px_56px_-40px_rgb(11_31_22/0.85)]">
              <p className="mono-label text-brick-300">{t.portal.loyalty}</p>
              <p className="mt-1 font-display text-display-xl leading-none font-semibold text-white">
                {balance}
                <span className="ml-1 text-heading font-medium text-white/70">
                  {t.bookings.pointsUnit}
                </span>
              </p>
              <p className="mt-2 text-body-sm text-white/70">{t.bookings.rewardsEarnNote}</p>
              <Link
                href="/rewards"
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-pill bg-brick-300 px-4 text-body-sm font-semibold text-brand-900"
              >
                {t.portal.viewRewards}
              </Link>
            </div>

            <Card className="flex flex-col gap-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-heading font-semibold text-ink">
                  {t.portal.notifications}
                </h2>
                <Link href="/alerts" className="inline-flex min-h-11 items-center text-caption text-brand-700 underline underline-offset-4">
                  {t.portal.viewAlerts}
                </Link>
              </div>
              {notifications.length === 0 ? (
                <p className="py-2 text-body-sm text-ink-2">{t.portal.allCaughtUp}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-line">
                  {notifications.slice(0, 4).map((notification) => (
                    <li key={notification.id}>
                      <Link
                        href={safeInternalPath(notification.href, "/alerts")}
                        className="flex min-h-11 flex-col gap-0.5 py-2.5 hover:text-brand-700"
                      >
                        <span className="text-body-sm font-medium text-ink">{notification.title}</span>
                        <span className="line-clamp-2 text-caption text-ink-2">{notification.body}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {unread > 0 ? (
                <p className="text-caption text-muted">{fill(t.alerts.unread, { count: unread })}</p>
              ) : null}
            </Card>

            <Card className="flex flex-col gap-2 p-4">
              <h2 className="font-display text-heading font-semibold text-ink">{t.portal.support}</h2>
              <p className="text-body-sm text-ink-2">{t.bookings.supportCardBody}</p>
              <Link
                href="/support"
                className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4"
              >
                {t.help.supportCta}
              </Link>
            </Card>

            <Link
              href="/account"
              className="inline-flex min-h-11 items-center justify-center rounded-card border border-line bg-surface px-4 text-body-sm font-medium text-ink transition-colors hover:border-line-strong"
            >
              {t.account.heading} · {t.account.addressesTitle}
            </Link>
          </aside>
        </div>
      </div>
    </div>
  );
}
