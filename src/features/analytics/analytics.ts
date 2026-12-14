import "server-only";
import { getPrisma } from "@/lib/db";
import { nepalDateKey } from "@/lib/time";

const SERVICE_VIEW = "service_view";

/** Anonymous daily counter: no user, session or IP is written. */
export async function recordServiceView(serviceId: string): Promise<void> {
  const day = nepalDateKey(new Date());
  await getPrisma().analyticsDaily.upsert({
    where: { day_name_serviceId: { day, name: SERVICE_VIEW, serviceId } },
    update: { count: { increment: 1 } },
    create: { day, name: SERVICE_VIEW, serviceId },
  });
}

export type Funnel = {
  totals: { views: number; starts: number; bookings: number; completed: number };
  rows: {
    serviceId: string;
    name: string;
    views: number;
    starts: number;
    bookings: number;
    completed: number;
  }[];
};

/**
 * Service view -> slot picked (draft) -> booking created -> completed.
 * Views come from the daily counter; the other steps already exist in rows.
 */
export async function getFunnel(days = 30): Promise<Funnel> {
  const prisma = getPrisma();
  const start = new Date(Date.now() - days * 86_400_000);
  const startDay = nepalDateKey(start);

  const [viewRows, draftRows, bookingRows, completedRows] = await Promise.all([
    prisma.analyticsDaily.groupBy({
      by: ["serviceId"],
      where: { name: SERVICE_VIEW, day: { gte: startDay }, serviceId: { not: null } },
      _sum: { count: true },
    }),
    prisma.bookingDraft.groupBy({
      by: ["serviceId"],
      where: { createdAt: { gte: start } },
      _count: { _all: true },
    }),
    prisma.booking.groupBy({
      by: ["serviceId"],
      where: { createdAt: { gte: start } },
      _count: { _all: true },
    }),
    prisma.booking.groupBy({
      by: ["serviceId"],
      where: { completedAt: { gte: start } },
      _count: { _all: true },
    }),
  ]);

  const counts = new Map<
    string,
    { views: number; starts: number; bookings: number; completed: number }
  >();
  const rowFor = (serviceId: string) => {
    const existing = counts.get(serviceId);
    if (existing) return existing;
    const created = { views: 0, starts: 0, bookings: 0, completed: 0 };
    counts.set(serviceId, created);
    return created;
  };
  for (const row of viewRows) if (row.serviceId) rowFor(row.serviceId).views += row._sum.count ?? 0;
  for (const row of draftRows) rowFor(row.serviceId).starts += row._count._all;
  for (const row of bookingRows) rowFor(row.serviceId).bookings += row._count._all;
  for (const row of completedRows) rowFor(row.serviceId).completed += row._count._all;

  const services = await prisma.service.findMany({
    where: { id: { in: [...counts.keys()] } },
    select: { id: true, name: true },
  });
  const names = new Map(services.map((service) => [service.id, service.name]));

  const rows = [...counts.entries()]
    .map(([serviceId, row]) => ({
      serviceId,
      name: names.get(serviceId) ?? "—",
      ...row,
    }))
    .sort((a, b) => b.views - a.views || b.bookings - a.bookings);

  // Totals cover every service; rows below are the top 12 only.
  const totals = rows.reduce(
    (sum, row) => ({
      views: sum.views + row.views,
      starts: sum.starts + row.starts,
      bookings: sum.bookings + row.bookings,
      completed: sum.completed + row.completed,
    }),
    { views: 0, starts: 0, bookings: 0, completed: 0 },
  );

  return { totals, rows: rows.slice(0, 12) };
}
