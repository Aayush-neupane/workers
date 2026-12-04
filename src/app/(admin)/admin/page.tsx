import type { Metadata } from "next";
import Link from "next/link";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getDashboard } from "@/features/admin/bookings";
import { pageActor } from "@/features/admin/guard";
import { can } from "@/features/admin/permissions";
import { dict } from "@/i18n/server";
import { formatNpr } from "@/lib/money";
import { formatSlotRange } from "@/lib/time";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const t = await dict();
  const actor = await pageActor("dashboard.view");
  if (!actor) return <AdminForbidden title={t.admin.dashboardTitle} />;

  const data = await getDashboard();
  const stats: { label: string; value: string; href: string | null }[] = [
    {
      label: t.admin.todayJobs,
      value: String(data.today),
      href: can(actor.roles, "bookings.view") ? "/admin/bookings" : null,
    },
    {
      label: t.admin.unassignedStat,
      value: String(data.unassigned),
      href: can(actor.roles, "bookings.assign")
        ? "/admin/dispatch"
        : can(actor.roles, "bookings.view")
          ? "/admin/bookings?status=AWAITING_WORKER"
          : null,
    },
    {
      label: t.admin.inProgressStat,
      value: String(data.inProgress),
      href: can(actor.roles, "bookings.view") ? "/admin/bookings?status=IN_PROGRESS" : null,
    },
    {
      label: t.admin.disputesStat,
      value: String(data.disputes),
      href: can(actor.roles, "bookings.view") ? "/admin/bookings?status=DISPUTED" : null,
    },
    {
      label: t.admin.commissionDueStat,
      value: formatNpr(data.commissionDuePaisa),
      href: can(actor.roles, "finance.view") ? "/admin/finance" : null,
    },
    {
      label: t.admin.openTicketsStat,
      value: String(data.openTickets),
      href: can(actor.roles, "support.view") ? "/admin/support" : null,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={t.admin.dashboardTitle}
        intro={t.admin.dashboardIntro}
        action={{ href: "/admin/bookings", label: t.admin.openBookings }}
      />

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {stats.map((stat) => {
          const body = (
            <>
              <dt className="mono-label text-muted">{stat.label}</dt>
              <dd className="font-display text-[28px] leading-none font-semibold tabular text-ink">{stat.value}</dd>
            </>
          );
          const classes =
            "flex min-h-24 flex-col justify-between gap-2 rounded-card border border-line bg-surface p-4";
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
      </dl>

      <section className="grid gap-4 xl:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-heading text-ink">{t.admin.todaySchedule}</h2>
            <Link href="/admin/bookings" className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4">
              {t.admin.openBookings}
            </Link>
          </div>
          {data.todayBookings.length === 0 ? (
            <EmptyState title={t.admin.todaySchedule} body={t.admin.todayEmpty} />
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

        <Card className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-heading text-ink">{t.admin.waitingTitle}</h2>
            {can(actor.roles, "bookings.assign") ? (
              <Link href="/admin/dispatch" className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4">
                {t.admin.dispatchLink}
              </Link>
            ) : null}
          </div>
          {data.queue.length === 0 ? (
            <EmptyState title={t.admin.waitingTitle} body={t.admin.waitingEmpty} />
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
                        {formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))} · Ward {booking.ward}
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
    </div>
  );
}
