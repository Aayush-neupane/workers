import type { Metadata } from "next";
import { AssignWorkerForm } from "@/components/admin/assign-worker-form";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { listUnassigned } from "@/features/booking/dispatch";
import { getPrisma } from "@/lib/db";
import { en } from "@/i18n/en";
import { formatDateTime, formatSlotRange } from "@/lib/time";

export const metadata: Metadata = { title: "Dispatch", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function DispatchPage() {
  const actor = await getActor();
  const isAdmin = actor?.roles.some((role) => role === "ADMIN" || role === "SUPERADMIN") ?? false;

  if (!isAdmin) {
    return (
      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{en.admin.dispatchTitle}</h1>
        <EmptyState title={en.admin.dispatchTitle} body={en.admin.notAdmin} />
      </div>
    );
  }

  const bookings = await listUnassigned();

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
    <div className="container-page flex max-w-[48rem] flex-col gap-6 py-8">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-display-lg text-ink">{en.admin.dispatchTitle}</h1>
        <p className="text-body-sm text-ink-2">{en.admin.dispatchIntro}</p>
      </div>

      {bookings.length === 0 ? (
        <EmptyState title={en.admin.dispatchTitle} body={en.admin.none} />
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
                      {formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))} · Ward{" "}
                      {booking.ward}
                    </p>
                    <p className="text-body-sm text-ink-2">
                      {booking.customer.name || en.worker.customerLabel} · {booking.customer.phone}
                    </p>
                    <p className="text-caption text-muted">
                      {en.admin.waitingSince} {formatDateTime(new Date(booking.createdAt))}
                      {booking.events[0] ? ` · ${en.admin.escalated}` : ""}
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
