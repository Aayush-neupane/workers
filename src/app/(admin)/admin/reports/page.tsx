import type { Metadata } from "next";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";
import { pageActor } from "@/features/admin/guard";
import { getReportsSummary } from "@/features/admin/reports";
import { getFunnel } from "@/features/analytics/analytics";
import { rate } from "@/features/analytics/funnel-rules";
import { dict } from "@/i18n/server";

export const metadata: Metadata = { title: "Reports", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="flex min-w-0 flex-col gap-1 p-4">
      <span className="mono-label text-muted">{label}</span>
      <span className="font-display text-title leading-none font-semibold text-ink">{value}</span>
    </Card>
  );
}

export default async function AdminReportsPage() {
  const actor = await pageActor("reports.view");
  const t = await dict();
  if (!actor) return <AdminForbidden title={t.admin.reportsTitle} />;
  const [report, funnel] = await Promise.all([getReportsSummary(30), getFunnel(30)]);
  const maxStatus = Math.max(1, ...report.byStatus.map((row) => row.count));
  const maxWard = Math.max(1, ...report.byWard.map((row) => row.count));

  const percent = (ratio: number | null) =>
    ratio === null ? "—" : `${Math.round(ratio * 100)}%`;
  const hours = (value: number | null) =>
    value === null ? "—" : `${value < 10 ? value.toFixed(1) : Math.round(value)}h`;

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={t.admin.reportsTitle} intro={t.admin.reportsIntro} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t.admin.reportsBookings} value={String(report.totals.bookings)} />
        <Stat label={t.admin.reportsCompleted} value={String(report.totals.completed)} />
        <Stat label={t.admin.reportsCancelRate} value={percent(report.cancelRate)} />
        <Stat label={t.admin.reportsRepeatRate} value={percent(report.repeatRate)} />
        <Stat label={t.admin.reportsDisputes} value={String(report.totals.disputed)} />
        <Stat label={t.admin.reportsAvgCompletion} value={hours(report.avgCompletionHours)} />
      </div>

      <Card className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-heading text-ink">{t.admin.funnelTitle}</h2>
          <span className="text-caption text-muted">{t.admin.funnelHint}</span>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label={t.admin.funnelViews} value={String(funnel.totals.views)} />
          <Stat label={t.admin.funnelStarts} value={String(funnel.totals.starts)} />
          <Stat label={t.admin.funnelBookings} value={String(funnel.totals.bookings)} />
          <Stat label={t.admin.funnelCompleted} value={String(funnel.totals.completed)} />
        </div>
        {funnel.rows.length === 0 ? (
          <p className="text-body-sm text-ink-2">{t.admin.funnelEmpty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-body-sm">
              <thead>
                <tr className="text-left mono-label text-muted">
                  <th scope="col" className="py-2 pr-3">{t.admin.funnelService}</th>
                  <th scope="col" className="py-2 pr-3">{t.admin.funnelViews}</th>
                  <th scope="col" className="py-2 pr-3">{t.admin.funnelStarts}</th>
                  <th scope="col" className="py-2 pr-3">{t.admin.funnelBookings}</th>
                  <th scope="col" className="py-2 pr-3">{t.admin.funnelCompleted}</th>
                  <th scope="col" className="py-2">{t.admin.funnelConverted}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {funnel.rows.map((row) => (
                  <tr key={row.serviceId}>
                    <td className="py-2 pr-3 font-medium text-ink">{row.name}</td>
                    <td className="py-2 pr-3 font-mono tabular text-ink-2">{row.views}</td>
                    <td className="py-2 pr-3 font-mono tabular text-ink-2">{row.starts}</td>
                    <td className="py-2 pr-3 font-mono tabular text-ink-2">{row.bookings}</td>
                    <td className="py-2 pr-3 font-mono tabular text-ink-2">{row.completed}</td>
                    <td className="py-2 font-mono tabular text-ink-2">
                      {percent(rate(row.bookings, row.views))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-2 p-4">
          <h2 className="font-display text-heading text-ink">{t.admin.reportsByStatus}</h2>
          <ul className="flex flex-col divide-y divide-line">
            {report.byStatus.map((row) => (
              <li key={row.status} className="flex flex-col gap-1 py-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-body-sm text-ink">
                    {t.admin.status[row.status as keyof typeof t.admin.status] ?? row.status}
                  </span>
                  <span className="font-mono tabular text-body-sm text-ink-2">{row.count}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-pill bg-surface-2">
                  <div
                    className="h-full rounded-pill bg-brand-700/70"
                    style={{ width: `${Math.round((row.count / maxStatus) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="flex flex-col gap-2 p-4">
          <h2 className="font-display text-heading text-ink">{t.admin.reportsByWard}</h2>
          <ul className="flex flex-col divide-y divide-line">
            {report.byWard.map((row) => {
              const open = report.openByWard.find((entry) => entry.ward === row.ward)?.open ?? 0;
              return (
                <li key={row.ward} className="flex flex-col gap-1 py-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-body-sm text-ink">
                      {t.booking.wardLabel} {row.ward}
                      {open > 0 ? (
                        <span className="ml-2 rounded-pill bg-brick-100 px-2 py-0.5 text-caption font-semibold text-brand-700">
                          {open} {t.admin.reportsOpen}
                        </span>
                      ) : null}
                    </span>
                    <span className="font-mono tabular text-body-sm text-ink-2">{row.count}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-pill bg-surface-2">
                    <div
                      className="h-full rounded-pill bg-brand-700/70"
                      style={{ width: `${Math.round((row.count / maxWard) * 100)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <Card className="flex flex-col gap-2 p-4">
        <h2 className="font-display text-heading text-ink">{t.admin.reportsTopPros}</h2>
        {report.topPros.length === 0 ? (
          <p className="text-body-sm text-ink-2">{t.admin.reportsEmpty}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {report.topPros.map((pro) => (
              <li key={pro.workerId} className="flex items-center justify-between gap-3 py-2">
                <span className="text-body-sm font-medium text-ink">{pro.name}</span>
                <span className="text-caption text-muted">
                  {pro.completed} {t.admin.reportsJobsDone}
                  {pro.ratingAvg != null ? ` · ★ ${pro.ratingAvg.toFixed(1)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
