import "server-only";
import type { Prisma } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { generateCompletionCode, hashCompletionCode, sealCompletionCode } from "./code";
import { cancelReminders } from "./reminders";
import { cancelSlaAlarm } from "./sla";
import { resolveBookableSlot } from "./slots";
import { nextBookingNumber } from "./booking";
import { nepalWeekdayMinute, nextWeeklySlot } from "./series-rules";

type Tx = Prisma.TransactionClient;

function addressTextOf(address: { street: string; landmark: string | null; ward: number }): string {
  return [address.street, address.landmark, `Ward ${address.ward}`].filter(Boolean).join(", ");
}

export type SeriesView = {
  id: string;
  status: string;
  serviceName: string;
  serviceSlug: string;
  addressLabel: string;
  weekday: string;
  intervalWeeks: number;
  createdAt: string;
};

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export async function listSeries(userId: string): Promise<SeriesView[]> {
  const rows = await getPrisma().bookingSeries.findMany({
    where: { customerId: userId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      status: true,
      weekday: true,
      intervalWeeks: true,
      createdAt: true,
      service: { select: { name: true, slug: true } },
      address: { select: { label: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    serviceName: row.service.name,
    serviceSlug: row.service.slug,
    addressLabel: row.address?.label ?? "—",
    weekday: WEEKDAYS[row.weekday] ?? "",
    intervalWeeks: row.intervalWeeks,
    createdAt: row.createdAt.toISOString(),
  }));
}

/**
 * Turns one booking into a weekly series: tags it as this week's instance.
 * The next instance is minted automatically on every completion.
 */
export async function createSeriesFromBooking(input: {
  userId: string;
  bookingId: string;
  intervalWeeks?: number;
}): Promise<{ seriesId: string }> {
  const prisma = getPrisma();
  const booking = await prisma.booking.findFirst({
    where: { id: input.bookingId, customerId: input.userId },
    select: {
      id: true,
      status: true,
      serviceId: true,
      addressId: true,
      slotStart: true,
      seriesId: true,
    },
  });
  if (!booking) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);
  if (booking.seriesId) throw new AppError("CONFLICT", "That booking already repeats weekly.", 409);
  if (["CANCELLED", "EXPIRED", "NO_SHOW"].includes(booking.status)) {
    throw new AppError("CONFLICT", "Only an upcoming or recent booking can repeat.", 409);
  }

  const { weekday, startMinute } = nepalWeekdayMinute(booking.slotStart);
  const created = await prisma.bookingSeries.create({
    data: {
      customerId: input.userId,
      serviceId: booking.serviceId,
      addressId: booking.addressId,
      weekday,
      startMinute,
      intervalWeeks: input.intervalWeeks ?? 1,
    },
    select: { id: true },
  });
  await prisma.booking.update({ where: { id: booking.id }, data: { seriesId: created.id } });
  return { seriesId: created.id };
}

/**
 * Ends a weekly repeat: flags the series and cancels every future instance
 * still waiting for a pro, so no orphan billable bookings survive. Instances
 * already with a pro (or finished) are left alone for the office to handle.
 */
export async function cancelSeries(input: { userId: string; seriesId: string }): Promise<void> {
  const prisma = getPrisma();
  const series = await prisma.bookingSeries.findFirst({
    where: { id: input.seriesId, customerId: input.userId },
    select: { id: true, status: true },
  });
  if (!series) throw new AppError("NOT_FOUND", "That repeat does not exist.", 404);
  if (series.status === "CANCELLED") return;

  const now = new Date();
  const future = await prisma.booking.findMany({
    where: { seriesId: series.id, status: "AWAITING_WORKER", slotStart: { gt: now } },
    select: { id: true },
  });
  const futureIds = future.map((row) => row.id);

  await prisma.$transaction(async (tx) => {
    await tx.bookingSeries.update({ where: { id: series.id }, data: { status: "CANCELLED" } });
    if (futureIds.length === 0) return;
    await tx.booking.updateMany({
      where: { id: { in: futureIds }, status: "AWAITING_WORKER" },
      data: { status: "CANCELLED", cancelReason: "Weekly repeat cancelled" },
    });
    await tx.bookingOffer.updateMany({
      where: { bookingId: { in: futureIds }, status: "OFFERED" },
      data: { status: "EXPIRED", respondedAt: now },
    });
    await tx.bookingEvent.createMany({
      data: futureIds.map((id) => ({
        bookingId: id,
        type: "CANCELLED" as const,
        actorUserId: input.userId,
        note: "Weekly repeat cancelled",
      })),
    });
  });

  for (const id of futureIds) {
    await cancelReminders(id);
    await cancelSlaAlarm(id);
  }
}

/**
 * Called after a series booking completes (inside the completion txn): mints
 * next week's instance, or ends the series when the slot no longer fits.
 * Pure DB work — notifications and dispatch happen outside the txn, driven
 * by the returned outcome.
 */
export async function maybeCreateNextInstance(
  tx: Tx,
  input: { bookingId: string },
): Promise<
  { nextBookingId: string } | { ended: true; serviceName: string; customerId: string } | null
> {
  const booking = await tx.booking.findFirst({
    where: { id: input.bookingId },
    select: {
      id: true,
      serviceId: true,
      addressId: true,
      ward: true,
      requestedWorkerId: true,
      companyId: true,
      completedAt: true,
      customerId: true,
      service: { select: { name: true, basePricePaisa: true, category: { select: { commissionBps: true } } } },
      address: { select: { id: true, street: true, landmark: true, ward: true } },
      series: { select: { id: true, status: true, weekday: true, startMinute: true, intervalWeeks: true } },
    },
  });
  if (!booking?.series || booking.series.status !== "ACTIVE" || !booking.completedAt) return null;

  const slotStart = nextWeeklySlot(
    booking.completedAt,
    booking.series.weekday,
    booking.series.startMinute,
    booking.series.intervalWeeks,
  );
  const slot = resolveBookableSlot(slotStart, new Date());
  if (!slot.ok || !booking.address) {
    await tx.bookingSeries.update({ where: { id: booking.series.id }, data: { status: "CANCELLED" } });
    await tx.bookingEvent.create({
      data: {
        bookingId: booking.id,
        type: "NOTE",
        note: "Weekly repeat ended: the next slot no longer fits the schedule.",
      },
    });
    return { ended: true, serviceName: booking.service.name, customerId: booking.customerId };
  }

  const address = booking.address;
  const completionCode = generateCompletionCode();
  const created = await tx.booking.create({
    data: {
      bookingNo: await nextBookingNumber(tx),
      customerId: booking.customerId,
      serviceId: booking.serviceId,
      addressId: address.id,
      addressText: addressTextOf(address),
      ward: address.ward,
      slotStart,
      slotEnd: slot.end,
      status: "AWAITING_WORKER",
      estimatePaisa: booking.service.basePricePaisa,
      commissionBps: booking.service.category.commissionBps ?? 1500,
      // A recurring instance is cash-first: paying next week's online bill in
      // advance would otherwise block completion on an UNPAID instance.
      paymentMethod: "CASH",
      completionCodeHash: hashCompletionCode(completionCode),
      completionCodeEnc: sealCompletionCode(completionCode),
      seriesId: booking.series.id,
      requestedWorkerId: booking.requestedWorkerId,
      companyId: booking.companyId,
      events: {
        create: [
          { type: "CREATED", actorUserId: booking.customerId },
          { type: "DISPATCH_STARTED", note: "Weekly repeat" },
        ],
      },
    },
    select: { id: true },
  });

  return { nextBookingId: created.id };
}
