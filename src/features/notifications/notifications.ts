import "server-only";
import { getPrisma } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";
import { preferredMessageChannel } from "@/lib/whatsapp";
import { createLogger } from "@/lib/logger";
import { getAdminSettings } from "@/features/admin/settings";
import { attemptOutbox, enqueueOutbox } from "./outbox";

const logger = createLogger();

/** Log only the error name/code — provider messages can carry recipients. */
function errorFields(error: unknown): Record<string, unknown> {
  if (error instanceof Error) {
    const code = (error as { code?: unknown }).code;
    return { errorName: error.name, ...(typeof code === "string" ? { errorCode: code } : {}) };
  }
  return { errorName: "UnknownError" };
}

export type NotifyInput = {
  userId: string;
  type: string;
  title: string;
  body: string;
  href: string;
  bookingId?: string | null;
  /** Stable per-event key (unique column): a repeat send returns the existing row. */
  dedupeKey?: string;
  sms?: { phone: string; body: string };
  email?: boolean;
};

// Return stays void: existing callers type this as Promise<void> (safeNotify
// wrappers in the booking partition); dedupe is observable via the unique row.
export async function notifyUser(input: NotifyInput): Promise<void> {
  const prisma = getPrisma();

  try {
    await prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        href: input.href,
        bookingId: input.bookingId ?? null,
        dedupeKey: input.dedupeKey ?? null,
      },
    });
  } catch (error) {
    // Already sent under this dedupe key: skip the SMS/email/push channels.
    if (input.dedupeKey && (error as { code?: unknown }).code === "P2002") {
      logger.info("notification.deduped", { type: input.type });
      return;
    }
    logger.error("notification.write_failed", { type: input.type, ...errorFields(error) });
  }

  if (input.sms) {
    try {
      const channel = preferredMessageChannel();
      const id = await enqueueOutbox({
        channel,
        recipient: input.sms.phone,
        body: input.sms.body,
        type: input.type,
        dedupeKey: `${input.type}:${input.bookingId ?? input.userId}:${channel.toLowerCase()}`,
      });
      // Fire-and-forget: cron retries; never block the booking response on SMS latency.
      void attemptOutbox(id).catch((error) => logger.error("notification.sms_failed", { type: input.type, ...errorFields(error) }));
    } catch (error) {
      logger.error("notification.sms_failed", { type: input.type, ...errorFields(error) });
    }
  }

  if (input.email) {
    try {
      const user = await prisma.user.findUnique({
        where: { id: input.userId },
        select: { email: true },
      });
      if (user?.email) {
        const id = await enqueueOutbox({
          channel: "EMAIL",
          recipient: user.email,
          body: input.body,
          type: input.type,
          dedupeKey: `${input.type}:${input.bookingId ?? input.userId}:email`,
        });
        void attemptOutbox(id).catch((error) => logger.error("notification.email_failed", { type: input.type, ...errorFields(error) }));
      }
    } catch (error) {
      logger.error("notification.email_failed", { type: input.type, ...errorFields(error) });
    }
  }

  try {
    const flags = await getAdminSettings();
    if (flags.featureFlags.push) {
      void sendPushToUser(input.userId, {
        type: input.type,
        title: input.title,
        body: input.body,
        href: input.href,
      }).catch((error) => logger.error("notification.push_failed", { type: input.type, ...errorFields(error) }));
    }
  } catch (error) {
    logger.error("notification.push_failed", { type: input.type, ...errorFields(error) });
  }
}

export type NotificationView = {
  id: string;
  type: string;
  title: string;
  body: string;
  href: string;
  readAt: string | null;
  createdAt: string;
};

export async function listNotifications(userId: string): Promise<NotificationView[]> {
  const rows = await getPrisma().notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    href: row.href,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function markAllRead(userId: string): Promise<void> {
  await getPrisma().notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
}
