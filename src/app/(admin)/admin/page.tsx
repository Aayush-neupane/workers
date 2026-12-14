import type { Metadata } from "next";
import Link from "next/link";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { Card } from "@/components/ui/card";
import { getDashboard } from "@/features/admin/bookings";
import { pageActor } from "@/features/admin/guard";
import { can } from "@/features/admin/permissions";
import { dict } from "@/i18n/server";
import { formatNpr } from "@/lib/money";
import { formatDateTime, formatDay, formatSlotRange } from "@/lib/time";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function actionLabel(action: string): string {
  const text = action.replaceAll("_", " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export default async function AdminDashboardPage() {
  const t = await dict();
  const actor = await pageActor("dashboard.view");
  if (!actor) return <AdminForbidden title={t.admin.dashboardTitle} />;

  const data = await getDashboard(actor.roles);
  // A stat value renders only with its permission; the label stays.
  const stats: { label: string; value: string; href: string | null; allowed: boolean }[] = [
    {
      label: t.admin.todayJobs,
      value: String(data.today),
      href: can(actor.roles, "bookings.view") ? "/admin/bookings" : null,
      allowed: can(actor.roles, "bookings.view"),
    },
    {
      label: t.admin.unassignedStat,
      value: String(data.unassigned),
      href: can(actor.roles, "bookings.assign")
        ? "/admin/dispatch"
        : can(actor.roles, "bookings.view")
          ? "/admin/bookings?status=AWAITING_WORKER"
          : null,
      allowed: can(actor.roles, "bookings.assign") || can(actor.roles, "bookings.view"),
    },
    {
      label: t.admin.inProgressStat,
      value: String(data.inProgress),
      href: can(actor.roles, "bookings.view") ? "/admin/bookings?status=IN_PROGRESS" : null,
      allowed: can(actor.roles, "bookings.view"),
    },
    {
      label: t.admin.awaitingCode,
      value: String(data.awaitingCode),
      href: can(actor.roles, "bookings.view") ? "/admin/bookings?status=AWAITING_CONFIRMATION" : null,
      allowed: can(actor.roles, "bookings.view"),
    },
    {
      label: t.admin.pendingVerifications,
      value: String(data.pendingVerifications ?? 0),
      href: can(actor.roles, "workers.verify") ? "/admin/verification" : null,
      allowed: can(actor.roles, "workers.verify"),
    },
    {
      label: t.admin.pendingReviews,
      value: String(data.pendingReviews ?? 0),
      href: can(actor.roles, "reviews.moderate") ? "/admin/reviews" : null,
      allowed: can(actor.roles, "reviews.moderate"),
    },
    {
      label: t.admin.disputesStat,
      value: String(data.disputes),
      href: can(actor.roles, "bookings.view") ? "/admin/bookings?status=DISPUTED" : null,
      allowed: can(actor.roles, "bookings.view"),
    },
    {
      label: t.admin.commissionDueStat,
      value: formatNpr(data.commissionDuePaisa ?? 0),
      href: can(actor.roles, "finance.view") ? "/admin/finance" : null,
      allowed: can(actor.roles, "finance.view"),
    },
  ];
  const canAudit = can(actor.roles, "audit.view");

  const attention = [
    { label: t.admin.unassignedStat, count: data.unassigned, href: "/admin/dispatch", allowed: can(actor.roles, "bookings.assign") },
    { label: t.admin.disputesStat, count: data.disputes, href: "/admin/bookings?status=DISPUTED", allowed: can(actor.roles, "bookings.view") },
    { label: t.admin.pendingVerifications, count: data.pendingVerifications ?? 0, href: "/admin/verification", allowed: can(actor.roles, "workers.verify") },
    { label: t.admin.pendingReviews, count: data.pendingReviews ?? 0, href: "/admin/reviews", allowed: can(actor.roles, "reviews.moderate") },
    { label: t.admin.openTicketsStat, count: data.openTickets, href: "/admin/support", allowed: can(actor.roles, "support.view") },
  ].filter((row) => row.allowed && row.count > 0);

  const maxTrend = Math.max(1, ...data.trend.map((row) => row.count));
  const primaryStats = stats.slice(0, 4);
  const secondaryStats = stats.slice(4);
  const emptyTrend = data.trend.every((row) => row.count === 0);

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={t.admin.dashboardTitle}
        intro={t.admin.dashboardIntro}
        action={{ href: "/admin/bookings", label: t.admin.openBookings }}
      />

      <section className="relative min-w-0 overflow-hidden rounded-sheet bg-brand-900 p-5 text-white shadow-lg md:p-6">
        <span aria-hidden="true" className="dot-grid pointer-events-none absolute inset-0 opacity-10" />
        <div className="relative grid grid-cols-2 gap-x-6 gap-y-6 md:grid-cols-4">
          {primaryStats.map((stat) => {
            const body = (
              <>
                <p className="mono-label text-brick-300">{stat.label}</p>
                <p className="mt-2 font-display text-display-xl leading-none font-semibold tabular text-white">
                  {stat.allowed ? stat.value : "—"}
                </p>
              </>
            );
            const classes =
              "flex min-w-0 flex-col border-t border-white/15 pt-4 transition-colors hover:border-brick-300";
            return stat.href ? (
              <Link key={stat.label} href={stat.href as never} className={classes}>
                {body}
              </Link>
            ) : (
              <div key={stat.label} className={classes}>
                {body}
              </div>
            );
          })}
        </div>
      </section>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-4">
        {secondaryStats.map((stat) => (
          <div key={stat.label} className="min-w-0 border-t border-line-strong/80 pt-3">
            <dt className="mono-label text-muted">{stat.label}</dt>
            <dd className="mt-1 font-display text-title leading-none font-semibold tabular text-ink">
              {stat.href ? (
                <Link
                  href={stat.href as never}
                  className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
                >
                  {stat.allowed ? stat.value : "—"}
                </Link>
              ) : stat.allowed ? (
                stat.value
              ) : (
                "—"
              )}
            </dd>
          </div>
        ))}
      </dl>

      <section className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card className="flex min-w-0 flex-col gap-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-heading text-ink">{t.admin.trendTitle}</h2>
              <p className="text-caption text-muted">{t.admin.trendIntro}</p>
            </div>
          </div>
          {emptyTrend ? (
            <div className="flex min-h-36 flex-col items-start justify-center gap-2">
              <p className="text-body-sm text-ink-2">{t.admin.trendEmpty}</p>
              <Link
                href="/admin/bookings"
                className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4"
              >
                {t.admin.openBookings}
              </Link>
            </div>
          ) : (
            <div
              className="flex min-w-0 items-end gap-2 overflow-hidden"
              role="img"
aria-label={`${t.admin.trendTitle}: ${data.trend
                .map((row) => `${formatDay(row.day, "short")} ${row.count}`)
                .join(", ")}`}
            >
              {data.trend.map((row) => (
                <div key={row.day} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <span className="font-mono text-caption tabular text-ink-2">{row.count}</span>
                  <div className="flex h-24 w-full items-end">
                    <div
                      className="w-full rounded-t-control bg-brand-700/80"
                      style={{ height: `${Math.max(4, Math.round((row.count / maxTrend) * 100))}%` }}
                    />
                  </div>
                  <span className="w-full truncate text-center font-mono text-caption text-muted">
                    {formatDay(row.day, "short").split(" ")[1] ?? ""}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="flex min-w-0 flex-col gap-3">
          <h2 className="font-display text-heading text-ink">{t.admin.attentionTitle}</h2>
          {attention.length === 0 ? (
            <p className="text-body-sm text-ink-2">{t.admin.attentionEmpty}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {attention.map((row) => (
                <li key={row.label}>
                  <Link
                    href={row.href as never}
                    className="flex min-h-12 items-center justify-between gap-3 py-2"
                  >
                    <span className="text-body-sm text-ink">{row.label}</span>
                    <span className="inline-flex min-w-8 items-center justify-center rounded-pill bg-brick-100 px-2 py-0.5 font-mono text-caption font-semibold tabular text-brand-700">
                      {row.count}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <section className="grid min-w-0 gap-4 xl:grid-cols-2">
        <Card className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-heading text-ink">{t.admin.todaySchedule}</h2>
            <Link href="/admin/bookings" className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4">
              {t.admin.openBookings}
            </Link>
          </div>
          {data.todayBookings.length === 0 ? (
            <div className="flex min-h-24 flex-col items-start justify-center gap-2">
              <p className="text-body-sm text-ink-2">{t.admin.todayEmpty}</p>
              <Link
                href="/admin/bookings"
                className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4"
              >
                {t.admin.openBookings}
              </Link>
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {data.todayBookings.map((booking) => (
                <li key={booking.id}>
                  <Link
                    href={`/admin/bookings/${booking.id}` as never}
                    className="flex min-h-14 flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <span className="flex flex-col gap-0.5">
                      <span className="mono-label">{booking.bookingNo}</span>
                      <span className="text-body-sm text-ink">{booking.service.name}</span>
                      <span className="text-caption text-muted">
                        {formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))}
                        {booking.workerName ? ` · ${booking.workerName}` : ""}
                      </span>
                    </span>
                    <StatusBadge status={booking.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-heading text-ink">{t.admin.waitingTitle}</h2>
            {can(actor.roles, "bookings.assign") ? (
              <Link href="/admin/dispatch" className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4">
                {t.admin.dispatchLink}
              </Link>
            ) : null}
          </div>
          {data.queue.length === 0 ? (
            <div className="flex min-h-24 flex-col items-start justify-center gap-2">
              <p className="text-body-sm text-ink-2">{t.admin.waitingEmpty}</p>
              {can(actor.roles, "bookings.assign") ? (
                <Link
                  href="/admin/dispatch"
                  className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4"
                >
                  {t.admin.dispatchLink}
                </Link>
              ) : null}
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {data.queue.map((booking) => (
                <li key={booking.id}>
                  <Link
                    href={`/admin/bookings/${booking.id}` as never}
                    className="flex min-h-14 flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <span className="flex flex-col gap-0.5">
                      <span className="mono-label">{booking.bookingNo}</span>
                      <span className="text-body-sm text-ink">{booking.service.name}</span>
                      <span className="text-caption text-muted">
                        {formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))} · {t.booking.wardLabel} {booking.ward}
                      </span>
                    </span>
                    <StatusBadge status={booking.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <Card className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-heading text-ink">{t.admin.activityTitle}</h2>
          {can(actor.roles, "audit.view") ? (
            <Link href="/admin/audit" className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4">
              {t.admin.nav.audit}
            </Link>
          ) : null}
        </div>
        {!canAudit ? null : (data.activity ?? []).length === 0 ? (
          <p className="text-body-sm text-ink-2">{t.admin.activityEmpty}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {(data.activity ?? []).map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="flex flex-col gap-0.5">
                  <span className="text-body-sm text-ink">{actionLabel(entry.action)}</span>
                  <span className="text-caption text-muted">
                    {entry.actorName ?? t.admin.navGroups.system} · {entry.entityType}
                  </span>
                </span>
                <span className="text-caption text-muted">
                  {formatDateTime(new Date(entry.createdAt))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
