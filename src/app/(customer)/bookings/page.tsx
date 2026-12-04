import type { Metadata } from "next";
import Link from "next/link";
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
import { formatNpr } from "@/lib/money";
import { formatSlotRange } from "@/lib/time";

export const metadata: Metadata = { title: "Bookings" };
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

  const upcoming = bookings.filter((booking) => !CLOSED.has(booking.status));
  const history = bookings.filter((booking) => CLOSED.has(booking.status));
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
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <PortalStat label={t.portal.upcoming} value={String(upcoming.length)} hint="Active bookings" />
          <PortalStat label="Completed" value={String(completed)} hint="Finished jobs" />
          <PortalStat
            label={t.portal.activeQuotes}
            value={String(activeQuotes.length)}
            hint="Requests in review"
          />
          <PortalStat
            label={t.portal.loyalty}
            value={`${balance} pts`}
            hint={settings.featureFlags.rewards ? "Ready to redeem" : "Rewards off"}
          />
        </dl>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_320px]">
          <div className="flex min-w-0 flex-col gap-8">
            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 className="font-display text-[24px] font-semibold text-ink">
                  {t.portal.upcoming}
                </h2>
                <span className="mono-label text-muted">{upcoming.length} active</span>
              </div>

              {upcoming.length === 0 ? (
                <EmptyState
                  title="Nothing scheduled"
                  body="Book a fixed-price service or request a quote for a bigger job."
                  action={{ href: "/services", label: t.portal.bookService }}
                />
              ) : (
                <ul className="flex flex-col gap-3">
                  {upcoming.map((booking) => (
                    <li key={booking.id}>
                      <Card className="flex flex-col gap-4 p-4 md:p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex min-w-0 flex-col gap-1">
                            <p className="mono-label text-muted">{booking.bookingNo}</p>
                            <h3 className="font-display text-[20px] leading-tight font-semibold text-ink">
                              {booking.service.name}
                            </h3>
                          </div>
                          <Badge tone={statusTone(booking.status)}>
                            {statusLabel(t, booking.status)}
                          </Badge>
                        </div>

                        <dl className="grid gap-3 border-y border-line py-3 text-body-sm sm:grid-cols-2">
                          <div>
                            <dt className="mono-label text-muted">When</dt>
                            <dd className="mt-0.5 text-ink">
                              {formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))}
                            </dd>
                          </div>
                          <div>
                            <dt className="mono-label text-muted">Pro</dt>
                            <dd className="mt-0.5 text-ink">
                              {booking.worker?.name ?? "Assigning a pro…"}
                            </dd>
                          </div>
                          <div>
                            <dt className="mono-label text-muted">Address</dt>
                            <dd className="mt-0.5 text-ink">
                              Ward {booking.ward}
                              {booking.addressLabel ? ` · ${booking.addressLabel}` : ""}
                            </dd>
                          </div>
                          <div>
                            <dt className="mono-label text-muted">Total</dt>
                            <dd className="mt-0.5 font-mono tabular text-ink">
                              {formatNpr(Math.max(0, booking.estimatePaisa - booking.discountPaisa))}
                            </dd>
                          </div>
                        </dl>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="text-caption text-muted">
                            {booking.paymentMethod === "CASH" ? "Cash on completion" : "Online payment"}
                          </span>
                          <div className="flex flex-wrap gap-2">
                            <Link
                              href={`/bookings/${booking.id}`}
                              className={buttonClasses("primary", "sm")}
                            >
                              Track job
                            </Link>
                            <Link
                              href={`/bookings/${booking.id}`}
                              className={buttonClasses("secondary", "sm")}
                            >
                              Details
                            </Link>
                          </div>
                        </div>
                      </Card>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {activeQuotes.length > 0 ? (
              <section className="flex flex-col gap-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 className="font-display text-[24px] font-semibold text-ink">
                    {t.portal.activeQuotes}
                  </h2>
                  <span className="mono-label text-muted">{activeQuotes.length} open</span>
                </div>
                <ul className="flex flex-col gap-3">
                  {activeQuotes.map((quote) => (
                    <li key={quote.id}>
                      <Link href={`/quotes/${quote.id}`} className="block">
                        <Card className="flex flex-wrap items-center justify-between gap-3 p-4 transition-colors hover:border-line-strong">
                          <div className="min-w-0">
                            <p className="mono-label text-muted">{quote.serviceName}</p>
                            <p className="mt-1 font-display text-[18px] font-semibold text-ink">
                              {quote.title}
                            </p>
                            <p className="text-caption text-ink-2">
                              {quote.proposalCount === 0
                                ? "Pros are reviewing your request."
                                : `${quote.proposalCount} quote${quote.proposalCount === 1 ? "" : "s"} received`}
                            </p>
                          </div>
                          <span className="text-body-sm font-medium text-brand-700 underline underline-offset-4">
                            View quotes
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
                <summary className="flex min-h-11 cursor-pointer items-center font-display text-[20px] font-semibold text-ink">
                  Past quotes ({pastQuotes.length})
                </summary>
                <ul className="mt-3 flex flex-col gap-3">
                  {pastQuotes.map((quote) => (
                    <li key={quote.id}>
                      <Link href={`/quotes/${quote.id}`} className="block">
                        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                          <div>
                            <p className="font-display text-[16px] font-semibold text-ink">{quote.title}</p>
                            <p className="text-caption text-ink-2">
                              {quote.proposalCount} proposal{quote.proposalCount === 1 ? "" : "s"}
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
                  <h2 className="font-display text-[24px] font-semibold text-ink">
                    {t.portal.history}
                  </h2>
                  <span className="mono-label text-muted">{history.length} past</span>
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
                            Receipt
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
            <div className="rounded-card bg-brand-900 p-5 text-white">
              <p className="mono-label text-brick-300">{t.portal.loyalty}</p>
              <p className="mt-1 font-display text-[42px] leading-none font-semibold text-white">
                {balance}
                <span className="ml-1 text-[18px] font-medium text-white/70">pts</span>
              </p>
              <p className="mt-2 text-body-sm text-white/70">
                Earn 1 point per Rs 100 completed. 100 points = Rs 50 off your next booking.
              </p>
              <Link
                href="/rewards"
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-pill bg-brick-300 px-4 text-body-sm font-semibold text-brand-900"
              >
                {t.portal.viewRewards}
              </Link>
            </div>

            <Card className="flex flex-col gap-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-[18px] font-semibold text-ink">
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
                        href={notification.href as never}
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
                <p className="text-caption text-muted">{unread} unread</p>
              ) : null}
            </Card>

            <Card className="flex flex-col gap-2 p-4">
              <h2 className="font-display text-[18px] font-semibold text-ink">{t.portal.support}</h2>
              <p className="text-body-sm text-ink-2">
                Need a hand with a booking, address or payment? The office replies from here.
              </p>
              <Link
                href="/support"
                className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4"
              >
                Open support
              </Link>
            </Card>

            <Link
              href="/account"
              className="inline-flex min-h-11 items-center justify-center rounded-card border border-line bg-surface px-4 text-body-sm font-medium text-ink transition-colors hover:border-line-strong"
            >
              {t.account.heading} &amp; addresses
            </Link>
          </aside>
        </div>
      </div>
    </div>
  );
}
