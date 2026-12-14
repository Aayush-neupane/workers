import "server-only";
import { getPrisma } from "@/lib/db";
import { notifyUser } from "@/features/notifications/notifications";
import { createLogger } from "@/lib/logger";
import { resolveBookableSlot } from "./slots";

const logger = createLogger();
const NUDGE_AFTER_MS = 60 * 60_000;
const DRAFT_TTL_MS = 7 * 24 * 60 * 60_000;

/** Fire-and-forget beacon: upserts so re-selecting a slot never duplicates. */
export async function recordDraft(input: {
  userId: string;
  serviceId: string;
  slotStart: Date;
}): Promise<void> {
  try {
    const slot = resolveBookableSlot(input.slotStart, new Date());
    if (!slot.ok) return;
    const service = await getPrisma().service.findFirst({
      where: { id: input.serviceId, isActive: true },
      select: { id: true },
    });
    if (!service) return;
    await getPrisma().bookingDraft.upsert({
      where: {
        userId_serviceId_slotStart: {
          userId: input.userId,
          serviceId: input.serviceId,
          slotStart: input.slotStart,
        },
      },
      update: { createdAt: new Date(), nudgedAt: null },
      create: { userId: input.userId, serviceId: input.serviceId, slotStart: input.slotStart },
    });
  } catch (error) {
    logger.warn("draft.record_failed", { error });
  }
}

/**
 * Cron job: one in-app nudge per abandoned draft (slot picked >1h ago, still
 * no booking for that service + slot), then old drafts are swept. In-app
 * only — no SMS spend on a maybe-customer.
 */
export async function processNudges(now = new Date()): Promise<{ nudged: number; swept: number }> {
  const prisma = getPrisma();
  let nudged = 0;

  const due = await prisma.bookingDraft.findMany({
    where: {
      nudgedAt: null,
      createdAt: { lt: new Date(now.getTime() - NUDGE_AFTER_MS) },
      slotStart: { gt: now },
    },
    take: 100,
    select: {
      id: true,
      userId: true,
      serviceId: true,
      slotStart: true,
      service: { select: { name: true, slug: true } },
    },
  });

  for (const draft of due) {
    try {
      const booked = await prisma.booking.findFirst({
        where: { customerId: draft.userId, serviceId: draft.serviceId, slotStart: draft.slotStart },
        select: { id: true },
      });
      if (booked) {
        await prisma.bookingDraft.update({
          where: { id: draft.id },
          data: { nudgedAt: now },
        });
        continue;
      }
      // Claim the nudge before sending so concurrent sweeps cannot double-send.
      const claimed = await prisma.bookingDraft.updateMany({
        where: { id: draft.id, nudgedAt: null },
        data: { nudgedAt: now },
      });
      if (claimed.count === 0) continue;
      try {
        await notifyUser({
          userId: draft.userId,
          type: "draft_nudge",
          title: "Still thinking it over?",
          body: `Your ${draft.service.name} slot is still open. Finish booking in under a minute.`,
          href: `/book/${draft.service.slug}`,
        });
        nudged += 1;
      } catch (error) {
        logger.warn("draft.nudge_failed", { draftId: draft.id, error });
      }
    } catch (error) {
      logger.warn("draft.nudge_failed", { draftId: draft.id, error });
    }
  }

  let swept = 0;
  try {
    const deleted = await prisma.bookingDraft.deleteMany({
      where: { createdAt: { lt: new Date(now.getTime() - DRAFT_TTL_MS) } },
    });
    swept = deleted.count;
  } catch (error) {
    logger.warn("draft.sweep_failed", { error });
  }

  return { nudged, swept };
}
