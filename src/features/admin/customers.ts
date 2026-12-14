import "server-only";
import { getPrisma } from "@/lib/db";

export type AdminCustomerRow = {
  id: string;
  name: string;
  phone: string;
  createdAt: string;
  bookings: number;
  completed: number;
  openTickets: number;
  points: number;
};

/** Office customer list: people with the CUSTOMER role, newest first. */
export async function listAdminCustomers(query: string, limit = 50): Promise<AdminCustomerRow[]> {
  const prisma = getPrisma();
  const q = query.trim();
  // Phone substrings need 4+ chars and names 2+; shorter queries do not filter.
  const searchOr = [
    ...(q.length >= 4 ? [{ phone: { contains: q } }] : []),
    ...(q.length >= 2 ? [{ name: { contains: q, mode: "insensitive" as const } }] : []),
  ];
  const rows = await prisma.user.findMany({
    where: {
      isActive: true,
      roles: { some: { role: "CUSTOMER" } },
      ...(searchOr.length > 0 ? { OR: searchOr } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(limit, 1), 100),
    select: {
      id: true,
      name: true,
      phone: true,
      createdAt: true,
      _count: {
        select: {
          bookings: true,
          supportTickets: { where: { status: "OPEN" } },
        },
      },
    },
  });

  const completed = await prisma.booking.groupBy({
    by: ["customerId"],
    where: { customerId: { in: rows.map((row) => row.id) }, status: "COMPLETED" },
    _count: { _all: true },
  });
  const completedBy = new Map(completed.map((row) => [row.customerId, row._count._all]));

  const points = await prisma.rewardLedger.groupBy({
    by: ["userId"],
    where: { userId: { in: rows.map((row) => row.id) } },
    _sum: { points: true },
  });
  const pointsBy = new Map(points.map((row) => [row.userId, row._sum.points ?? 0]));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    phone: row.phone,
    createdAt: row.createdAt.toISOString(),
    bookings: row._count.bookings,
    completed: completedBy.get(row.id) ?? 0,
    openTickets: row._count.supportTickets,
    points: pointsBy.get(row.id) ?? 0,
  }));
}

export type AdminCustomerDetail = {
  id: string;
  name: string;
  phone: string;
  createdAt: string;
  points: number;
  bookings: {
    id: string;
    bookingNo: string;
    serviceName: string;
    status: string;
    slotStart: string;
  }[];
  tickets: { id: string; subject: string; status: string; updatedAt: string }[];
};

/** One customer: profile, recent jobs, support threads and loyalty balance. */
export async function getAdminCustomer(id: string): Promise<AdminCustomerDetail | null> {
  const prisma = getPrisma();
  const row = await prisma.user.findFirst({
    where: { id, isActive: true, roles: { some: { role: "CUSTOMER" } } },
    select: {
      id: true,
      name: true,
      phone: true,
      createdAt: true,
      bookings: {
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          bookingNo: true,
          status: true,
          slotStart: true,
          service: { select: { name: true } },
        },
      },
      supportTickets: {
        orderBy: { updatedAt: "desc" },
        take: 10,
        select: { id: true, subject: true, status: true, updatedAt: true },
      },
    },
  });
  if (!row) return null;

  const balance = await prisma.rewardLedger.aggregate({
    where: { userId: row.id },
    _sum: { points: true },
  });

  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    createdAt: row.createdAt.toISOString(),
    points: balance._sum.points ?? 0,
    bookings: row.bookings.map((booking) => ({
      id: booking.id,
      bookingNo: booking.bookingNo,
      serviceName: booking.service.name,
      status: booking.status,
      slotStart: booking.slotStart.toISOString(),
    })),
    tickets: row.supportTickets.map((ticket) => ({
      id: ticket.id,
      subject: ticket.subject,
      status: ticket.status,
      updatedAt: ticket.updatedAt.toISOString(),
    })),
  };
}
