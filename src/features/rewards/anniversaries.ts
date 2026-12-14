import "server-only";
import { getPrisma } from "@/lib/db";
import { notifyUser } from "@/features/notifications/notifications";
import { createLogger } from "@/lib/logger";

const logger = createLogger();
const YEAR_MS = 365 * 24 * 60 * 60_000;
const WINDOW_MS = 2 * 24 * 60 * 60_000;

/**
 * Cron job: one "1 year, N jobs" inbox note per customer, once. A customer
 * qualifies when their first COMPLETED booking is ~365 days old and they
 * have no anniversary note in the past 300 days.
 */
export async function processAnniversaries(now = new Date()): Promise<{ sent: number }> {
  const prisma = getPrisma();
  let sent = 0;

  // The 1-year window is pushed into the query and the batch is bounded.
  // (True per-customer dedupe needs Notification.dedupeKey — schema agent.)
  const firsts = await prisma.booking.groupBy({
    by: ["customerId"],
    where: {
      status: "COMPLETED",
      completedAt: {
        gte: new Date(now.getTime() - YEAR_MS - WINDOW_MS),
        lte: new Date(now.getTime() - YEAR_MS + WINDOW_MS),
      },
    },
    _min: { completedAt: true },
    _count: { _all: true },
    orderBy: { customerId: "asc" },
    take: 500,
  });

  for (const row of firsts) {
    try {
      const first = row._min.completedAt;
      if (!first) continue;
      const age = now.getTime() - first.getTime();
      if (Math.abs(age - YEAR_MS) > WINDOW_MS) continue;

      const recent = await prisma.notification.findFirst({
        where: {
          userId: row.customerId,
          type: "anniversary",
          createdAt: { gt: new Date(now.getTime() - 300 * 24 * 60 * 60_000) },
        },
        select: { id: true },
      });
      if (recent) continue;

      await notifyUser({
        userId: row.customerId,
        type: "anniversary",
        title: "One year with Sajilo DMK",
        body: `A year since your first finished job — ${row._count._all} jobs done. Thank you for trusting Damak pros.`,
        href: "/receipts",
        dedupeKey: `anniversary:${row.customerId}:${now.getFullYear()}`,
      });
      sent += 1;
    } catch (error) {
      logger.warn("anniversary.failed", { customerId: row.customerId, error });
    }
  }

  return { sent };
}
