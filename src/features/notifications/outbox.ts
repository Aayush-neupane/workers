import "server-only";
import { getPrisma } from "@/lib/db";
import { getEmailDriver } from "@/lib/email";
import { getSmsDriver } from "@/lib/sms";
import { getWhatsAppDriver, templateFor } from "@/lib/whatsapp";
import { createLogger } from "@/lib/logger";

const logger = createLogger();

const MAX_ATTEMPTS = 3;
const BACKOFF_MINUTES = [1, 5, 15];

export type OutboxChannel = "SMS" | "EMAIL" | "WHATSAPP";

const LEASE_MS = 5 * 60_000;

export async function enqueueOutbox(input: {
  channel: OutboxChannel;
  recipient: string;
  body: string;
  type: string;
  dedupeKey: string;
  /** Future send time for scheduled messages; due rows are picked up by the cron endpoint. */
  sendAfter?: Date;
  /** Write inside the caller's transaction so the row commits with the change that queued it. */
  db?: { outbox: ReturnType<typeof getPrisma>["outbox"] };
}): Promise<string> {
  const db = input.db ?? getPrisma();
  // Intentional requeue of a non-SENT row resets status/attempts; a SENT row
  // is never resurrected into a duplicate send.
  const existing = await db.outbox.findUnique({
    where: { dedupeKey: input.dedupeKey },
    select: { status: true },
  });
  const requeue =
    existing && existing.status !== "SENT"
      ? { status: "PENDING", attempts: 0, sentAt: null as Date | null, lastError: null as string | null }
      : {};
  const row = await db.outbox.upsert({
    where: { dedupeKey: input.dedupeKey },
    update: input.sendAfter
      ? { channel: input.channel, recipient: input.recipient, body: input.body, nextAttemptAt: input.sendAfter, ...requeue }
      : { channel: input.channel, recipient: input.recipient, body: input.body, ...requeue },
    create: {
      channel: input.channel,
      recipient: input.recipient,
      body: input.body,
      type: input.type,
      dedupeKey: input.dedupeKey,
      ...(input.sendAfter ? { nextAttemptAt: input.sendAfter } : {}),
    },
    select: { id: true },
  });
  return row.id;
}

function subjectFor(type: string): string {
  if (type === "completed") return "Your Sajilo DMK receipt";
  if (type === "support_reply") return "Sajilo DMK support replied";
  return "Sajilo DMK update";
}

/** Sends one row now. Retries are left to the cron endpoint. */
export async function attemptOutbox(id: string): Promise<boolean> {
  const prisma = getPrisma();
  // Lease: claiming stamps nextAttemptAt = now+5m (Outbox has no updatedAt
  // column). A SENDING row whose lease has expired is reclaimable by the
  // sweep; a live lease is not.
  const claimed = await prisma.outbox.updateMany({
    where: {
      id,
      attempts: { lt: MAX_ATTEMPTS },
      OR: [
        { status: { in: ["PENDING", "FAILED"] } },
        { status: "SENDING", nextAttemptAt: { lte: new Date() } },
      ],
    },
    data: {
      status: "SENDING",
      attempts: { increment: 1 },
      nextAttemptAt: new Date(Date.now() + LEASE_MS),
    },
  });
  if (claimed.count === 0) return false;

  const row = await prisma.outbox.findUnique({
    where: { id },
    select: { channel: true, recipient: true, body: true, type: true, attempts: true },
  });
  if (!row) return false;

  try {
    if (row.channel === "EMAIL") {
      await getEmailDriver().send({
        to: row.recipient,
        subject: subjectFor(row.type),
        text: row.body,
      });
    } else if (row.channel === "WHATSAPP") {
      const template = templateFor();
      // No template configured (or blank name): Meta rejects free text outside
      // the 24h window, so go straight to SMS instead of burning 3 retries.
      if (!template.name) {
        await getSmsDriver().send({ to: row.recipient, body: row.body });
      } else {
        await getWhatsAppDriver().send({
          to: row.recipient,
          body: row.body,
          templateName: template.name,
          templateLang: template.lang,
        });
      }
    } else {
      await getSmsDriver().send({ to: row.recipient, body: row.body });
    }
    await prisma.outbox.update({
      where: { id },
      data: { status: "SENT", sentAt: new Date(), lastError: null },
    });
    return true;
  } catch (error) {
    const permanent = row.attempts >= MAX_ATTEMPTS;
    const backoff = BACKOFF_MINUTES[Math.min(row.attempts - 1, BACKOFF_MINUTES.length - 1)] ?? 15;
    await prisma.outbox.update({
      where: { id },
      data: {
        status: permanent ? "FAILED" : "PENDING",
        nextAttemptAt: new Date(Date.now() + backoff * 60_000),
        lastError: error instanceof Error ? error.message.slice(0, 200) : "send failed",
      },
    });
    logger.warn("outbox.send_failed", { channel: row.channel, attempts: row.attempts });
    // A permanently failed WhatsApp message still reaches the customer by SMS.
    if (permanent && row.channel === "WHATSAPP") {
      try {
        const fallbackId = await enqueueOutbox({
          channel: "SMS",
          recipient: row.recipient,
          body: row.body,
          type: row.type,
          dedupeKey: `whatsapp-sms:${id}`,
        });
        await attemptOutbox(fallbackId);
      } catch {
        logger.warn("outbox.whatsapp_fallback_failed", { type: row.type });
      }
    }
    return false;
  }
}

/** Cron entry point: retries due rows in small batches. */
export async function sendDueOutbox(limit = 20): Promise<{ sent: number; attempted: number }> {
  // Includes expired SENDING leases (nextAttemptAt is the lease deadline
  // while SENDING): reclaim and resend.
  const rows = await getPrisma().outbox.findMany({
    where: {
      attempts: { lt: MAX_ATTEMPTS },
      nextAttemptAt: { lte: new Date() },
      OR: [
        { status: { in: ["PENDING", "FAILED"] } },
        { status: "SENDING" },
      ],
    },
    orderBy: { nextAttemptAt: "asc" },
    take: Math.min(Math.max(limit, 1), 100),
    select: { id: true },
  });

  let sent = 0;
  for (const row of rows) {
    if (await attemptOutbox(row.id)) sent += 1;
  }
  return { sent, attempted: rows.length };
}
