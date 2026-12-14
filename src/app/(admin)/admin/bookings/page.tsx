import type { Metadata } from "next";
import Link from "next/link";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { Table, Td, Th } from "@/components/admin/table";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import {
  BOOKING_STATUSES,
  listAdminBookings,
  parseBookingFilters,
} from "@/features/admin/bookings";
import { pageActor } from "@/features/admin/guard";
import { getAdminSettings } from "@/features/admin/settings";
import { dict } from "@/i18n/server";
import { formatNpr } from "@/lib/money";
import { formatSlotRange } from "@/lib/time";

export const metadata: Metadata = { title: "Bookings", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const t = await dict();
  const actor = await pageActor("bookings.view");
  if (!actor) return <AdminForbidden title={t.admin.bookingsTitle} />;

  const params = await searchParams;
  const filters = parseBookingFilters(params);
  const [bookings, settings] = await Promise.all([
    listAdminBookings(filters),
    getAdminSettings(),
  ]);
  const wardValue = filters.ward ? String(filters.ward) : "";

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={t.admin.bookingsTitle} intro={t.admin.bookingsIntro} />

      <form method="GET" className="grid gap-3 rounded-card border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1.4fr_auto]">
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.filterStatus}</span>
          <select
            name="status"
            defaultValue={filters.status ?? ""}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          >
            <option value="">{t.admin.allStatuses}</option>
            {BOOKING_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t.admin.status[status]}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.filterWard}</span>
          <select
            name="ward"
            defaultValue={wardValue}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          >
            <option value="">{t.admin.allWards}</option>
            {settings.wards.map((ward) => (
              <option key={ward} value={ward}>
                {t.booking.wardLabel} {ward}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.filterDate}</span>
          <input
            type="date"
            name="date"
            defaultValue={filters.date ?? ""}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.searchLabel}</span>
          <input
            name="q"
            defaultValue={filters.q ?? ""}
            placeholder={t.admin.searchPlaceholder}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </label>

        <div className="flex items-end gap-2">
          <button
            type="submit"
            className="min-h-11 rounded-control bg-brand-700 px-5 text-body-sm font-medium text-white"
          >
            {t.admin.apply}
          </button>
          <Link
            href="/admin/bookings"
            className="flex min-h-11 items-center px-2 text-body-sm text-ink-2 underline underline-offset-4"
          >
            {t.admin.clear}
          </Link>
        </div>
      </form>

      {bookings.length === 0 ? (
        <EmptyState title={t.admin.bookingsTitle} body={t.admin.bookingsEmpty} />
      ) : (
        <>
          <p className="text-caption text-muted">
            {t.admin.showingLatest.replace("{count}", String(bookings.length))}
          </p>
          <Table label={t.admin.bookingsTitle}>
            <thead>
              <tr>
                <Th>{t.admin.tableBooking}</Th>
                <Th>{t.admin.tableService}</Th>
                <Th>{t.admin.tableCustomer}</Th>
                <Th>{t.admin.tableSlot}</Th>
                <Th>{t.admin.tablePro}</Th>
                <Th>{t.admin.tableStatus}</Th>
                <Th right>{t.admin.tableAmount}</Th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((booking) => (
                <tr key={booking.id}>
                  <Td mono>
                    <Link
                      href={`/admin/bookings/${booking.id}` as never}
                      className="inline-flex min-h-11 items-center underline underline-offset-4"
                    >
                      {booking.bookingNo}
                    </Link>
                  </Td>
                  <Td>{booking.serviceName}</Td>
                  <Td>
                    {booking.customerName || "—"}
                    <span className="block text-caption text-muted">{booking.customerPhone}</span>
                  </Td>
                  <Td>{formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))}</Td>
                  <Td>{booking.workerName ?? t.admin.unassigned}</Td>
                  <Td>
                    <StatusBadge status={booking.status} />
                  </Td>
                  <Td mono right>
                    {formatNpr(booking.estimatePaisa)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>

          <ul className="flex flex-col gap-3 md:hidden">
            {bookings.map((booking) => (
              <li key={booking.id}>
                <Link
                  href={`/admin/bookings/${booking.id}` as never}
                  className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="mono-label">{booking.bookingNo}</span>
                    <StatusBadge status={booking.status} />
                  </span>
                  <span className="font-display text-heading text-ink">{booking.serviceName}</span>
                  <span className="text-body-sm text-ink-2">
                    {formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))} · {t.booking.wardLabel} {booking.ward}
                  </span>
                  <span className="flex flex-wrap items-center justify-between gap-2 text-caption text-muted">
                    <span>
                      {booking.customerName || booking.customerPhone}
                      {booking.workerName ? ` · ${booking.workerName}` : ` · ${t.admin.unassigned}`}
                    </span>
                    <Badge tone="neutral">{formatNpr(booking.estimatePaisa)}</Badge>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
