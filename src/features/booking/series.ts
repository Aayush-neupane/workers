import "server-only";
import type { Prisma } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { createLogger } from "@/lib/logger";
import { generateCompletionCode, hashCompletionCode, sealCompletionCode } from "./code";
import { cancelReminders } from "./reminders";
import { cancelSlaAlarm } from "./sla";
import { resolveBookableSlot } from "./slots";
import { nextBookingNumber } from "./booking";
import { assertSeriesInterval, nepalWeekdayMinute, nextWeeklySlot } from "./series-rules";
import { returnRedeemedPoints, reverseEarnBonus } from "@/features/rewards/rewards";
import { notifyUser } from "@/features/notifications/notifications";

const logger = createLogger();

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
  const intervalWeeks = input.intervalWeeks ?? 1;
  if (![1, 2, 4].includes(intervalWeeks)) {
    throw new AppError("VALIDATION", "A repeat runs every 1, 2 or 4 weeks.", 422, {
      intervalWeeks: ["Pick 1, 2 or 4 weeks."],
    });
  }
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM bookings WHERE id = ${input.bookingId} FOR UPDATE
    `;
    if (!locked[0]) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);

    const booking = await tx.booking.findFirst({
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
    if (
      ["COMPLETED", "CANCELLED", "EXPIRED", "NO_SHOW", "DISPUTED"].includes(booking.status) ||
      booking.slotStart.getTime() <= Date.now()
    ) {
      throw new AppError("CONFLICT", "Only an upcoming booking can become a repeat.", 409);
    }

    const { weekday, startMinute } = nepalWeekdayMinute(booking.slotStart);
    const created = await tx.bookingSeries.create({
      data: {
        customerId: input.userId,
        serviceId: booking.serviceId,
        addressId: booking.addressId,
        weekday,
        startMinute,
        intervalWeeks,
      },
      select: { id: true },
    });
    const tagged = await tx.booking.updateMany({
      where: { id: booking.id, seriesId: null },
      data: { seriesId: created.id },
    });
    if (tagged.count === 0) {
      throw new AppError("CONFLICT", "That booking already repeats weekly.", 409);
    }
    return { seriesId: created.id };
  });
}

/**
 * Ends a weekly repeat: flags the series and cancels every future instance
 * still waiting for a pro, refunding their rewards/coupons per instance.
 * Instances already with a pro are left alone but explicitly told, so the
 * customer is not silently left with a live booking on a cancelled repeat.
 */
export async function cancelSeries(input: { userId: string; seriesId: string }): Promise<void> {
  const prisma = getPrisma();
  const now = new Date();

  const outcome = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM booking_series WHERE id = ${input.seriesId} FOR UPDATE
    `;
    if (!locked[0]) throw new AppError("NOT_FOUND", "That repeat does not exist.", 404);

    const series = await tx.bookingSeries.findFirst({
      where: { id: input.seriesId, customerId: input.userId },
      select: { id: true, status: true, customerId: true },
    });
    if (!series) throw new AppError("NOT_FOUND", "That repeat does not exist.", 404);
    if (series.status === "CANCELLED") return { cancelledIds: [] as string[], confirmedIds: [] as string[] };

    await tx.bookingSeries.update({ where: { id: series.id }, data: { status: "CANCELLED" } });

    const future = await tx.booking.findMany({
      where: { seriesId: series.id, slotStart: { gt: now }, status: { in: ["AWAITING_WORKER", "CONFIRMED"] } },
      select: { id: true, status: true },
    });

    const cancelledIds: string[] = [];
    const confirmedIds: string[] = [];
    for (const row of future) {
      if (row.status === "CONFIRMED") {
        confirmedIds.push(row.id);
        await tx.bookingEvent.create({
          data: {
            bookingId: row.id,
            type: "NOTE",
            actorUserId: input.userId,
            note: "Weekly repeat cancelled; this confirmed booking stays — the office will confirm with you.",
          },
        });
        continue;
      }
      const cancelled = await tx.booking.updateMany({
        where: { id: row.id, status: "AWAITING_WORKER" },
        data: { status: "CANCELLED", cancelReason: "Weekly repeat cancelled" },
      });
      if (cancelled.count === 0) continue;
      cancelledIds.push(row.id);
      await tx.bookingOffer.updateMany({
        where: { bookingId: row.id, status: "OFFERED" },
        data: { status: "EXPIRED", respondedAt: now },
      });
      await tx.bookingEvent.create({
        data: {
          bookingId: row.id,
          type: "CANCELLED",
          actorUserId: input.userId,
          note: "Weekly repeat cancelled",
        },
      });
      await returnRedeemedPoints(tx, { userId: series.customerId, bookingId: row.id });
      await reverseEarnBonus(tx, { userId: series.customerId, bookingId: row.id });
      await tx.couponRedemption.deleteMany({ where: { bookingId: row.id } });
    }
    return { cancelledIds, confirmedIds, customerId: series.customerId };
  });

  for (const id of outcome.cancelledIds) {
    await cancelReminders(id);
    await cancelSlaAlarm(id);
  }
  if ("confirmedIds" in outcome) {
    for (const id of outcome.confirmedIds) {
      try {
        await notifyUser({
          userId: outcome.customerId ?? input.userId,
          type: "series_cancelled_confirmed_instance",
          title: "Repeat cancelled, booking kept",
          body: "Your weekly repeat is cancelled, but a confirmed upcoming visit stays booked. We will confirm with you.",
          href: `/bookings/${id}`,
          bookingId: id,
        });
      } catch (error) {
        logger.warn("series.confirmed_notify_failed", { bookingId: id, error });
      }
    }
  }
}

/**
 * Called after a series booking completes: mints the next instance, anchored
 * to the scheduled slot (not the completion time), or ends the series when
 * the slot/service can no longer work. Transient slot-fit failures skip to
 * the following occurrence; only terminal problems (service gone/inactive,
 * quote-only, address missing) end the series. Callers run this post-commit
 * so a mint failure never rolls back the completion.
 */
export async function maybeCreateNextInstance(
  tx: Tx,
  input: { bookingId: string; commissionBpsFallback?: number },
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
      slotStart: true,
      requestedWorkerId: true,
      companyId: true,
      completedAt: true,
      customerId: true,
      service: {
        select: {
          name: true,
          basePricePaisa: true,
          isActive: true,
          pricingModel: true,
          category: { select: { commissionBps: true } },
        },
      },
      address: { select: { id: true, street: true, landmark: true, ward: true } },
      series: { select: { id: true, status: true, weekday: true, startMinute: true, intervalWeeks: true } },
    },
  });
  if (!booking?.series || booking.series.status !== "ACTIVE" || !booking.completedAt) return null;

  assertSeriesInterval(booking.series.intervalWeeks);

  const seriesId = booking.series.id;
  const endSeries = async (note: string) => {
    await tx.bookingSeries.update({ where: { id: seriesId }, data: { status: "CANCELLED" } });
    await tx.bookingEvent.create({
      data: { bookingId: booking.id, type: "NOTE", note },
    });
    return { ended: true, serviceName: booking.service.name, customerId: booking.customerId } as const;
  };

  // Terminal problems end the series; anything else tries the next occurrence.
  if (!booking.service.isActive || booking.service.pricingModel === "INSPECTION_QUOTE" || booking.service.pricingModel === "CUSTOM_QUOTE") {
    return endSeries("Weekly repeat ended: the service is no longer bookable online.");
  }
  if (!booking.address) {
    return endSeries("Weekly repeat ended: the saved address is gone.");
  }

  // Company billing is re-verified at mint time; a dropped membership must
  // not silently bill the company for the next instance.
  let companyId: string | null = booking.companyId;
  if (companyId) {
    const membership = await tx.companyMember.findUnique({
      where: { companyId_userId: { companyId, userId: booking.customerId } },
      select: { company: { select: { isActive: true } } },
    });
    if (!membership?.company.isActive) companyId = null;
  }

  const address = booking.address;
  let slotStart = nextWeeklySlot(
    booking.slotStart,
    booking.series.weekday,
    booking.series.startMinute,
    booking.series.intervalWeeks,
  );

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const slot = resolveBookableSlot(slotStart, new Date(), { horizonDays: 370 });
    const clash = slot.ok
      ? await tx.booking.findFirst({
          where: {
            customerId: booking.customerId,
            status: {
              in: ["AWAITING_WORKER", "CONFIRMED", "EN_ROUTE", "IN_PROGRESS", "AWAITING_CONFIRMATION"],
            },
            slotStart: { lt: slot.end },
            slotEnd: { gt: slotStart },
          },
          select: { id: true },
        })
      : null;

    if (slot.ok && !clash) {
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
          commissionBps:
            booking.service.category.commissionBps ?? input.commissionBpsFallback ?? 1500,
          paymentMethod: "CASH",
          completionCodeHash: hashCompletionCode(completionCode),
          completionCodeEnc: sealCompletionCode(completionCode),
          seriesId: booking.series.id,
          requestedWorkerId: booking.requestedWorkerId,
          companyId,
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

    // Transient fit/clash: try the following occurrence instead of ending.
    slotStart = nextWeeklySlot(
      slotStart,
      booking.series.weekday,
      booking.series.startMinute,
      booking.series.intervalWeeks,
    );
  }

  return endSeries("Weekly repeat ended: the next slots no longer fit the schedule.");
}
