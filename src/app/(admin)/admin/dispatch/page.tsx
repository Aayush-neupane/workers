import type { Metadata } from "next";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { AssignWorkerForm } from "@/components/admin/assign-worker-form";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageActor } from "@/features/admin/guard";
import { listUnassignedBookings } from "@/features/booking/dispatch";
import { getPrisma } from "@/lib/db";
import { dict } from "@/i18n/server";
import { formatDateTime, formatSlotRange } from "@/lib/time";
import { slaBreached } from "@/features/booking/sla-rules";

export const metadata: Metadata = { title: "Dispatch", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function DispatchPage() {
  const t = await dict();
  const actor = await pageActor("bookings.assign");
  if (!actor) return <AdminForbidden title={t.admin.dispatchTitle} />;

  const bookings = await listUnassignedBookings();

  // One query for every verified pro and their services, filtered per booking.
  const workers = await getPrisma().workerProfile.findMany({
    where: { isActive: true, verificationState: "VERIFIED", user: { isActive: true } },
    select: {
      id: true,
      displayName: true,
      services: { select: { serviceId: true } },
    },
    orderBy: { displayName: "asc" },
  });

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={t.admin.dispatchTitle} intro={t.admin.dispatchIntro} />

      {bookings.length === 0 ? (
        <EmptyState title={t.admin.allCaughtUp} body={t.admin.none} />
      ) : (
        <ul className="flex flex-col gap-3">
          {bookings.map((booking) => {
            const eligible = workers
              .filter((worker) =>
                worker.services.some((row) => row.serviceId === booking.service.id),
              )
              .map((worker) => ({ id: worker.id, name: worker.displayName }));

            return (
              <li key={booking.id}>
                <Card className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1">
                    <p className="mono-label">{booking.bookingNo}</p>
                    <h2 className="font-display text-heading text-ink">{booking.service.name}</h2>
                    <p className="text-body-sm text-ink-2">
{formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))} ·{" "}
                      {t.booking.wardLabel} {booking.ward}
                    </p>
                    <p className="text-body-sm text-ink-2">
                      {booking.customer.name || t.worker.customerLabel} · {booking.customer.phone}
                    </p>
                    <p className="text-caption text-muted">
                      {t.admin.waitingSince} {formatDateTime(new Date(booking.createdAt))}
                      {booking.events[0] ? ` · ${t.admin.escalated}` : ""}
                      {slaBreached(new Date(booking.createdAt), new Date()) ? (
                        <span className="ml-2 rounded-pill bg-brick-100 px-2 py-0.5 font-semibold text-brand-700">
                          {t.admin.slaOver}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <AssignWorkerForm bookingId={booking.id} workers={eligible} />
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
