import "server-only";
import { getPrisma } from "@/lib/db";

export type ReportsSummary = {
  days: number;
  totals: { bookings: number; completed: number; cancelled: number; disputed: number };
  cancelRate: number | null;
  repeatRate: number | null;
  avgCompletionHours: number | null;
  byStatus: { status: string; count: number }[];
  byWard: { ward: number; count: number }[];
  openByWard: { ward: number; open: number }[];
  topPros: {
    workerId: string;
    name: string;
    completed: number;
    ratingAvg: number | null;
  }[];
};

/** Read-only office aggregates. All counts, no PII beyond pro display names. */
export async function getReportsSummary(days = 30): Promise<ReportsSummary> {
  const prisma = getPrisma();
  const since = new Date(Date.now() - days * 24 * 60 * 60_000);

  const [byStatus, byWard, openRows, completedRows, repeatRows, proRows] = await Promise.all([
    prisma.booking.groupBy({
      by: ["status"],
      where: { createdAt: { gte: since } },
      _count: { _all: true },
    }),
    prisma.booking.groupBy({
      by: ["ward"],
      where: { createdAt: { gte: since } },
      _count: { _all: true },
      orderBy: { ward: "asc" },
    }),
    prisma.booking.groupBy({
      by: ["ward"],
      where: { status: "AWAITING_WORKER" },
      _count: { _all: true },
      orderBy: { ward: "asc" },
    }),
    prisma.booking.findMany({
      where: { createdAt: { gte: since }, status: "COMPLETED", completedAt: { not: null } },
      select: { customerId: true, completedAt: true, createdAt: true },
    }),
    prisma.booking.groupBy({
      by: ["customerId"],
      where: { status: "COMPLETED" },
      _count: { _all: true },
    }),
    prisma.workerProfile.findMany({
      where: { isActive: true },
      orderBy: { completedJobs: "desc" },
      take: 10,
      select: { id: true, displayName: true, completedJobs: true, ratingAvg: true },
    }),
  ]);

  const statusCount = new Map(byStatus.map((row) => [row.status, row._count._all]));
  const completed = statusCount.get("COMPLETED") ?? 0;
  const cancelled = statusCount.get("CANCELLED") ?? 0;
  const disputed = statusCount.get("DISPUTED") ?? 0;
  const bookings = [...statusCount.values()].reduce((sum, count) => sum + count, 0);

  const withHours = completedRows.filter(
    (row): row is typeof row & { completedAt: Date } => row.completedAt !== null,
  );
  const avgCompletionHours =
    withHours.length > 0
      ? withHours.reduce(
          (sum, row) => sum + (row.completedAt.getTime() - row.createdAt.getTime()) / 3_600_000,
          0,
        ) / withHours.length
      : null;

  const repeatCustomers = repeatRows.filter((row) => row._count._all > 1).length;

  return {
    days,
    totals: { bookings, completed, cancelled, disputed },
    cancelRate: bookings > 0 ? cancelled / bookings : null,
    repeatRate: repeatRows.length > 0 ? repeatCustomers / repeatRows.length : null,
    avgCompletionHours,
    byStatus: byStatus
      .map((row) => ({ status: row.status, count: row._count._all }))
      .sort((a, b) => b.count - a.count),
    byWard: byWard.map((row) => ({ ward: row.ward, count: row._count._all })),
    openByWard: openRows.map((row) => ({ ward: row.ward, open: row._count._all })),
    topPros: proRows.map((row) => ({
      workerId: row.id,
      name: row.displayName,
      completed: row.completedJobs,
      ratingAvg: row.ratingAvg,
    })),
  };
}
