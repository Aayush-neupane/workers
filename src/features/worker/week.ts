import "server-only";
import { getPrisma } from "@/lib/db";
import { nepalDateKey, nepalInstant } from "@/lib/time";

export type WeekDay = {
  date: string;
  isToday: boolean;
  weekday: string;
  jobs: { id: string; slotStart: string; slotEnd: string; serviceName: string; ward: number }[];
};

/** Today (Nepal midnight) plus the next 6 days of assigned jobs, read-only. */
export async function listWorkerWeek(
  userId: string,
  lang: "en" | "ne" = "en",
): Promise<WeekDay[]> {
  const prisma = getPrisma();
  const profile = await prisma.workerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (!profile) return [];

  const start = nepalInstant(nepalDateKey(new Date()), 0);
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60_000);
  const rows = await prisma.booking.findMany({
    where: {
      workerId: profile.id,
      slotStart: { gte: start, lt: end },
      status: { in: ["CONFIRMED", "EN_ROUTE", "IN_PROGRESS", "AWAITING_CONFIRMATION", "COMPLETED"] },
    },
    orderBy: { slotStart: "asc" },
    select: {
      id: true,
      slotStart: true,
      slotEnd: true,
      ward: true,
      service: { select: { name: true } },
    },
  });

  const byDay = new Map<string, WeekDay["jobs"]>();
  for (const row of rows) {
    const key = nepalDateKey(row.slotStart);
    const list = byDay.get(key) ?? [];
    list.push({
      id: row.id,
      slotStart: row.slotStart.toISOString(),
      slotEnd: row.slotEnd.toISOString(),
      serviceName: row.service.name,
      ward: row.ward,
    });
    byDay.set(key, list);
  }

  const todayKey = nepalDateKey(start);
  return Array.from({ length: 7 }, (_, index) => {
    const key = nepalDateKey(new Date(start.getTime() + index * 24 * 60 * 60_000));
    return {
      date: key,
      isToday: key === todayKey,
      weekday: nepalInstant(key, 12 * 60).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB", {
        weekday: "long",
        day: "numeric",
        month: "short",
        timeZone: "Asia/Kathmandu",
      }),
      jobs: byDay.get(key) ?? [],
    };
  });
}
