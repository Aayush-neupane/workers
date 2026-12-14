import "server-only";
import { randomUUID } from "node:crypto";
import type { Role } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { createLogger } from "@/lib/logger";
import { formatNpr } from "@/lib/money";
import { can } from "@/features/admin/permissions";
import { getAdminSettings } from "@/features/admin/settings";
import { notifyUser } from "@/features/notifications/notifications";
import { getPaymentDriver } from "./provider";
import { refundCommissionPaisa, remainingCommissionPaisa } from "./refund";
import type { PaymentWebhookInput } from "@/contracts/payments";

const logger = createLogger();

const CLOSED_BOOKING_STATUSES = ["COMPLETED", "CANCELLED", "EXPIRED", "NO_SHOW"];
const ONLINE_METHODS = ["ESEWA", "KHALTI"];

export type PaymentView = {
  id: string;
  status: string;
  method: string;
  amountPaisa: number;
  redirectUrl: string | null;
};

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

export async function initiatePayment(input: {
  actorUserId: string;
  bookingId: string;
  method: "ESEWA" | "KHALTI";
  idempotencyKey: string;
}): Promise<PaymentView> {
  const settings = await getAdminSettings();
  if (!settings.featureFlags.online_payments) {
    throw new AppError("CONFLICT", "Online payments are not available yet.", 503);
  }
  const driver = getPaymentDriver();
  const prisma = getPrisma();

  const booking = await prisma.booking.findFirst({
    where: { id: input.bookingId, customerId: input.actorUserId },
    select: { id: true },
  });
  if (!booking) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);

  // Replay before any status/paid check: the original response wins.
  const requestHash = `${booking.id}:${input.method}`;
  const existing = await prisma.idempotencyKey.findUnique({
    where: { userId_key: { userId: input.actorUserId, key: input.idempotencyKey } },
    select: { userId: true, requestHash: true, response: true, expiresAt: true },
  });
  if (existing && existing.expiresAt <= new Date()) {
    await prisma.idempotencyKey.deleteMany({
      where: { key: input.idempotencyKey, expiresAt: { lte: new Date() } },
    });
  } else if (existing) {
    if (existing.userId !== input.actorUserId || existing.requestHash !== requestHash) {
      throw new AppError("CONFLICT", "This request key was already used.", 409);
    }
    if (!existing.response) {
      throw new AppError("CONFLICT", "That request is still processing.", 409);
    }
    return existing.response as unknown as PaymentView;
  }

  const providerRef = `sd_${randomUUID()}`;
  let creation: {
    paymentId: string;
    providerRef: string;
    bookingNo: string;
    amountPaisa: number;
    view: PaymentView;
    needsDriver: boolean;
  };
  try {
    creation = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        {
          status: string;
          paymentStatus: string;
          estimatePaisa: number;
          discountPaisa: number;
          bookingNo: string;
        }[]
      >`
        SELECT status, "paymentStatus", "estimatePaisa", "discountPaisa", "bookingNo"
        FROM bookings WHERE id = ${booking.id} FOR UPDATE
      `;
      const current = locked[0];
      if (!current || CLOSED_BOOKING_STATUSES.includes(current.status)) {
        throw new AppError("CONFLICT", "This booking can no longer be paid online.", 409);
      }
      if (current.paymentStatus === "PAID") {
        throw new AppError("CONFLICT", "This booking is already paid.", 409);
      }

      // Amount is recomputed from the locked booking row, never the client.
      const amountPaisa = current.estimatePaisa - current.discountPaisa;
      if (!Number.isSafeInteger(amountPaisa) || amountPaisa <= 0) {
        throw new AppError(
          "VALIDATION",
          "This booking has nothing to pay online.",
          422,
          { amountPaisa: ["Nothing to pay online."] },
        );
      }

      // One live payment per booking: reuse a pending attempt, reject a paid one.
      const live = await tx.payment.findFirst({
        where: { bookingId: booking.id, status: { in: ["PENDING_VERIFICATION", "PAID"] } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true, status: true, method: true, amountPaisa: true, redirectUrl: true },
      });
      if (live?.status === "PAID") {
        throw new AppError("CONFLICT", "This booking is already paid.", 409);
      }
      if (live) {
        const view: PaymentView = {
          id: live.id,
          status: live.status,
          method: live.method,
          amountPaisa: live.amountPaisa,
          redirectUrl: live.redirectUrl,
        };
        await tx.idempotencyKey.create({
          data: {
            key: input.idempotencyKey,
            userId: input.actorUserId,
            endpoint: "POST /api/v1/payments/initiate",
            requestHash,
            response: view,
            expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
          },
        });
        return {
          paymentId: live.id,
          providerRef,
          bookingNo: current.bookingNo,
          amountPaisa: live.amountPaisa,
          view,
          needsDriver: false,
        };
      }

      const row = await tx.payment.create({
        data: {
          bookingId: booking.id,
          method: input.method,
          providerRef,
          amountPaisa,
          status: "PENDING_VERIFICATION",
          redirectUrl: null,
          createdByUserId: input.actorUserId,
        },
        select: { id: true, status: true, method: true, amountPaisa: true, redirectUrl: true },
      });

      await tx.booking.update({
        where: { id: booking.id },
        data: { paymentMethod: input.method, paymentStatus: "PENDING_VERIFICATION" },
      });

      const view: PaymentView = {
        id: row.id,
        status: row.status,
        method: row.method,
        amountPaisa: row.amountPaisa,
        redirectUrl: row.redirectUrl,
      };
      await tx.idempotencyKey.create({
        data: {
          key: input.idempotencyKey,
          userId: input.actorUserId,
          endpoint: "POST /api/v1/payments/initiate",
          requestHash,
          response: view,
          expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
        },
      });
      await writeAudit(tx, {
        actorUserId: input.actorUserId,
        action: "PAYMENT_INITIATE",
        entityType: "payment",
        entityId: row.id,
        reason: "Online payment initiated",
        metadata: {
          bookingId: booking.id,
          bookingNo: current.bookingNo,
          method: input.method,
          amountPaisa,
        },
      });
      return {
        paymentId: row.id,
        providerRef,
        bookingNo: current.bookingNo,
        amountPaisa,
        view,
        needsDriver: true,
      };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const replay = await prisma.idempotencyKey.findUnique({
        where: { userId_key: { userId: input.actorUserId, key: input.idempotencyKey } },
        select: { userId: true, requestHash: true, response: true },
      });
      if (
        replay &&
        replay.userId === input.actorUserId &&
        replay.requestHash === requestHash &&
        replay.response
      ) {
        return replay.response as unknown as PaymentView;
      }
      throw new AppError("CONFLICT", "This request key was already used.", 409);
    }
    throw error;
  }

  if (!creation.needsDriver) return creation.view;

  let initiated;
  try {
    initiated = await driver.initiate({
      bookingNo: creation.bookingNo,
      method: input.method,
      amountPaisa: creation.amountPaisa,
      providerRef: creation.providerRef,
    });
  } catch (error) {
    // The row already exists: fail it and release the idempotency key.
    try {
      await prisma.$transaction(async (tx) => {
        await tx.payment.update({
          where: { id: creation.paymentId },
          data: { status: "FAILED", failedAt: new Date() },
        });
        const locked = await tx.$queryRaw<{ status: string }[]>`
          SELECT status FROM bookings WHERE id = ${booking.id} FOR UPDATE
        `;
        if (locked[0] && !CLOSED_BOOKING_STATUSES.includes(locked[0].status)) {
          await tx.booking.update({
            where: { id: booking.id },
            data: { paymentStatus: "FAILED" },
          });
        }
        await tx.idempotencyKey.deleteMany({
          where: { key: input.idempotencyKey, userId: input.actorUserId },
        });
        await writeAudit(tx, {
          actorUserId: input.actorUserId,
          action: "PAYMENT_INITIATE",
          entityType: "payment",
          entityId: creation.paymentId,
          reason: "Payment initiation failed at provider",
          metadata: { bookingId: booking.id, method: input.method, amountPaisa: creation.amountPaisa },
        });
      });
    } catch {
      logger.warn("payment.initiation_failure_record_failed", { paymentId: creation.paymentId });
    }
    throw error;
  }

  return prisma.$transaction(async (tx) => {
    const row = await tx.payment.update({
      where: { id: creation.paymentId },
      data: {
        redirectUrl: initiated.redirectUrl,
        ...(initiated.providerRef !== creation.providerRef
          ? { providerRef: initiated.providerRef }
          : {}),
      },
      select: { id: true, status: true, method: true, amountPaisa: true, redirectUrl: true },
    });
    const view: PaymentView = {
      id: row.id,
      status: row.status,
      method: row.method,
      amountPaisa: row.amountPaisa,
      redirectUrl: row.redirectUrl,
    };
    await tx.idempotencyKey.updateMany({
      where: { key: input.idempotencyKey, userId: input.actorUserId },
      data: { response: view },
    });
    return view;
  });
}

function eventFieldMismatch(
  event: PaymentWebhookInput,
  payment: { amountPaisa: number; method: string },
): string[] {
  const mismatches: string[] = [];
  if (event.amountPaisa !== payment.amountPaisa) mismatches.push("amountPaisa");
  if (event.method && event.method !== payment.method) mismatches.push("method");
  if (event.currency && event.currency.toUpperCase() !== "NPR") mismatches.push("currency");
  if (event.provider) {
    const provider = event.provider.toLowerCase();
    if (provider === "esewa" && payment.method !== "ESEWA") mismatches.push("provider");
    else if (provider === "khalti" && payment.method !== "KHALTI") mismatches.push("provider");
    else if (provider !== "hmac" && provider !== "esewa" && provider !== "khalti") {
      mismatches.push("provider");
    }
  }
  return mismatches;
}

export async function confirmPayment(event: PaymentWebhookInput): Promise<{
  alreadyPaid: boolean;
  bookingId: string;
  bookingNo: string;
  customerId: string;
  bookingClosed: boolean;
}> {
  const prisma = getPrisma();

  const known = await prisma.payment.findFirst({
    where: { providerRef: event.reference },
    select: { id: true, amountPaisa: true, method: true },
  });
  if (!known) throw new AppError("NOT_FOUND", "That payment does not exist.", 404);

  // Strict checks against the payment row; mismatches get a durable audit
  // outside any transaction before we reject the event.
  const mismatches = eventFieldMismatch(event, known);
  if (mismatches.length > 0) {
    try {
      await writeAudit(prisma, {
        actorUserId: null,
        action: "PAYMENT_WEBHOOK_MISMATCH",
        entityType: "payment",
        entityId: known.id,
        reason: "Webhook event did not match the payment row",
        metadata: {
          eventStatus: event.status,
          expectedAmountPaisa: known.amountPaisa,
          receivedAmountPaisa: event.amountPaisa,
          mismatches,
          ...(event.eventId ? { providerEventId: event.eventId } : {}),
        },
      });
    } catch {
      logger.warn("payment.webhook_mismatch_audit_failed", { paymentId: known.id });
    }
    throw new AppError("VALIDATION", "The payment event does not match the booking.", 422);
  }

  const result = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      {
        id: string;
        bookingId: string;
        amountPaisa: number;
        status: string;
        method: string;
        providerEventId: string | null;
      }[]
    >`
      SELECT id, "bookingId", "amountPaisa", status, method, "providerEventId"
      FROM payments
      WHERE "providerRef" = ${event.reference}
      FOR UPDATE
    `;
    const payment = locked[0];
    if (!payment) throw new AppError("NOT_FOUND", "That payment does not exist.", 404);

    // Serialize against cancel/refund, so the status we read stays true.
    await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${payment.bookingId} FOR UPDATE`;
    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: payment.bookingId },
      select: { id: true, bookingNo: true, status: true, customer: { select: { id: true } } },
    });
    // COMPLETED bookings are closed too: late money never overwrites them.
    const bookingClosed = CLOSED_BOOKING_STATUSES.includes(booking.status);
    const base = {
      paymentId: payment.id,
      bookingId: booking.id,
      bookingNo: booking.bookingNo,
      customerId: booking.customer.id,
      bookingClosed,
      bookingStatus: booking.status,
    };

    // Event-id dedupe: a replay of the claimed event is a no-op success.
    if (event.eventId) {
      if (payment.providerEventId === event.eventId) {
        return { ...base, outcome: "duplicate" as const };
      }
      if (payment.providerEventId === null) {
        await tx.payment.updateMany({
          where: { id: payment.id, providerEventId: null },
          data: { providerEventId: event.eventId },
        });
      }
    }

    if (payment.status === "PAID" || payment.status === "PARTIALLY_REFUNDED") {
      return { ...base, outcome: "already" as const };
    }
    if (payment.status === "REFUNDED") {
      throw new AppError("CONFLICT", "This payment was already refunded.", 409);
    }

    // FAILED is terminal: a later PAID event conflicts, never resurrects.
    if (payment.status === "FAILED") {
      return {
        ...base,
        outcome: event.status === "FAILED" ? ("failed-duplicate" as const) : ("paid-after-failed" as const),
      };
    }

    if (event.status === "FAILED") {
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: "FAILED", failedAt: new Date() },
      });
      if (!bookingClosed) {
        await tx.booking.update({
          where: { id: booking.id },
          data: { paymentStatus: "FAILED" },
        });
      }
      return { ...base, outcome: "failed" as const };
    }

    // The payment row records the truth (money arrived) even if the booking was
    // cancelled first. Only an open booking may flip to PAID.
    await tx.payment.update({
      where: { id: payment.id },
      data: { status: "PAID", paidAt: new Date() },
    });
    if (!bookingClosed) {
      await tx.booking.update({
        where: { id: booking.id },
        data: { paymentStatus: "PAID" },
      });
    }
    await writeAudit(tx, {
      actorUserId: null,
      action: "PAYMENT_CONFIRM",
      entityType: "payment",
      entityId: payment.id,
      reason: bookingClosed
        ? "Payment received after the booking closed; refund/reconciliation required"
        : "Verified provider webhook",
      metadata: {
        amountPaisa: payment.amountPaisa,
        method: payment.method,
        bookingStatus: booking.status,
        ...(bookingClosed ? { lateMoney: true } : {}),
        ...(event.eventId ? { providerEventId: event.eventId } : {}),
      },
    });

    return { ...base, outcome: "paid" as const };
  });

  if (result.outcome === "failed") {
    try {
      await writeAudit(prisma, {
        actorUserId: null,
        action: "PAYMENT_WEBHOOK_FAILED",
        entityType: "payment",
        entityId: result.paymentId,
        reason: "Provider reported the payment failed",
        metadata: {
          amountPaisa: known.amountPaisa,
          method: known.method,
          bookingClosed: result.bookingClosed,
          ...(event.eventId ? { providerEventId: event.eventId } : {}),
        },
      });
    } catch {
      logger.warn("payment.webhook_failed_audit_failed", { paymentId: result.paymentId });
    }
  }

  if (result.outcome === "paid-after-failed") {
    try {
      await writeAudit(prisma, {
        actorUserId: null,
        action: "PAYMENT_WEBHOOK_CONFLICT",
        entityType: "payment",
        entityId: result.paymentId,
        reason: "PAID event arrived for a FAILED payment; manual reconciliation required",
        metadata: {
          amountPaisa: known.amountPaisa,
          method: known.method,
          ...(event.eventId ? { providerEventId: event.eventId } : {}),
        },
      });
    } catch {
      logger.warn("payment.webhook_conflict_audit_failed", { paymentId: result.paymentId });
    }
    throw new AppError("CONFLICT", "This payment already failed.", 409);
  }

  if (result.outcome === "paid") {
    try {
      await notifyUser({
        userId: result.customerId,
        type: "payment_received",
        title: "Payment received",
        body: result.bookingClosed
          ? `We received the online payment for ${result.bookingNo} after it was closed. The office will refund it.`
          : `We received the online payment for ${result.bookingNo}.`,
        href: `/bookings/${result.bookingId}`,
        bookingId: result.bookingId,
      });
    } catch {
      logger.warn("payment.confirm_notify_failed", { paymentId: result.paymentId });
    }
  }

  return {
    alreadyPaid: result.outcome === "already" || result.outcome === "duplicate",
    bookingId: result.bookingId,
    bookingNo: result.bookingNo,
    customerId: result.customerId,
    bookingClosed: result.bookingClosed,
  };
}

/** Alias matching the webhook naming used by provider docs. */
export { confirmPayment as confirmWebhook };

export async function getPaymentForViewer(input: {
  paymentId: string;
  userId: string;
  roles: Role[];
}): Promise<PaymentView & { bookingId: string; bookingNo: string }> {
  const row = await getPrisma().payment.findUnique({
    where: { id: input.paymentId },
    select: {
      id: true,
      status: true,
      method: true,
      amountPaisa: true,
      redirectUrl: true,
      bookingId: true,
      booking: { select: { customerId: true, bookingNo: true } },
    },
  });
  if (!row) throw new AppError("NOT_FOUND", "That payment does not exist.", 404);

  // No role bypass: the owner, or office staff with the finance permission.
  const office = can(input.roles, "finance.view");
  if (!office && row.booking.customerId !== input.userId) {
    throw new AppError("NOT_FOUND", "That payment does not exist.", 404);
  }

  return {
    id: row.id,
    status: row.status,
    method: row.method,
    amountPaisa: row.amountPaisa,
    redirectUrl: row.redirectUrl,
    bookingId: row.bookingId,
    bookingNo: row.booking.bookingNo,
  };
}

/**
 * Records a refund and its proportional commission adjustment. Provider money
 * movement is manual in this build; the append-only rows are the source of
 * truth. shortcut: eSewa/Khalti refund API, wire it in M7 after sandbox tests.
 * BLOCKED-schema: Refund has providerRef but no status column, so there is no
 * honest PENDING_PROVIDER state — `paidVia` (manual payout reference, stored
 * as providerRef) is required instead and the refund completes immediately.
 */
export async function refundPayment(input: {
  paymentId: string;
  amountPaisa: number;
  reason: string;
  paidVia: string;
  idempotencyKey: string;
  actorUserId: string;
  actorRoles?: Role[];
}): Promise<{ refundId: string; adjustmentPaisa: number; replayed?: boolean }> {
  const reason = input.reason.trim();
  const paidVia = input.paidVia.trim();
  if (!Number.isSafeInteger(input.amountPaisa) || input.amountPaisa <= 0) {
    throw new AppError("VALIDATION", "Give a refund amount above zero.", 422, {
      amountPaisa: ["Enter an amount above zero."],
    });
  }
  if (reason.length < 3) {
    throw new AppError("VALIDATION", "Give a reason.", 422, { reason: ["Give a reason."] });
  }
  if (paidVia.length < 3) {
    throw new AppError("VALIDATION", "Give the payout reference.", 422, {
      paidVia: ["Give the payout reference."],
    });
  }
  if (!input.idempotencyKey.trim()) {
    throw new AppError("VALIDATION", "Send an Idempotency-Key header.", 400);
  }
  if (input.actorRoles && !can(input.actorRoles, "refunds.create")) {
    throw new AppError("FORBIDDEN", "You cannot record refunds.", 403);
  }

  const prisma = getPrisma();

  const findReplay = async () => {
    const row = await prisma.refund.findFirst({
      where: { idempotencyKey: input.idempotencyKey },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        paymentId: true,
        amountPaisa: true,
        reason: true,
        commissionAdjustmentPaisa: true,
        actorUserId: true,
        providerRef: true,
      },
    });
    if (!row) return null;
    if (
      row.paymentId !== input.paymentId ||
      row.amountPaisa !== input.amountPaisa ||
      row.reason !== reason ||
      row.actorUserId !== input.actorUserId ||
      row.providerRef !== paidVia
    ) {
      throw new AppError("CONFLICT", "This request key was already used.", 409);
    }
    return { refundId: row.id, adjustmentPaisa: row.commissionAdjustmentPaisa, replayed: true };
  };
  const replay = await findReplay();
  if (replay) return replay;

  let result: {
    refundId: string;
    adjustmentPaisa: number;
    bookingId: string;
    bookingNo: string;
    customerId: string;
    customerPhone: string;
  };
  try {
    result = await prisma.$transaction(async (tx) => {
      // Lock order: payment -> booking -> ledger.
      const locked = await tx.$queryRaw<
        { id: string; bookingId: string; amountPaisa: number; status: string; method: string }[]
      >`
        SELECT id, "bookingId", "amountPaisa", status, method
        FROM payments
        WHERE id = ${input.paymentId}
        FOR UPDATE
      `;
      const payment = locked[0];
      if (!payment) throw new AppError("NOT_FOUND", "That payment does not exist.", 404);
      if (!ONLINE_METHODS.includes(payment.method)) {
        throw new AppError(
          "CONFLICT",
          "Only online payments can be refunded here. Cash and company-invoice payments need a manual finance correction.",
          409,
        );
      }
      if (!["PAID", "PARTIALLY_REFUNDED"].includes(payment.status)) {
        throw new AppError("CONFLICT", "Only a paid payment can be refunded.", 409);
      }

      await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${payment.bookingId} FOR UPDATE`;
      const booking = await tx.booking.findUniqueOrThrow({
        where: { id: payment.bookingId },
        select: {
          id: true,
          bookingNo: true,
          commissionBps: true,
          customer: { select: { id: true, phone: true } },
          ledger: { select: { id: true, workerId: true, commissionPaisa: true, isSettled: true } },
          adjustments: { select: { amountPaisa: true } },
        },
      });

      // Lock the ledger row, then recheck settled against the locked row.
      let ledger = booking.ledger;
      if (ledger) {
        const lockedLedger = await tx.$queryRaw<
          { id: string; workerId: string; commissionPaisa: number; isSettled: boolean }[]
        >`
          SELECT id, "workerId", "commissionPaisa", "isSettled"
          FROM commission_ledger WHERE "bookingId" = ${booking.id} FOR UPDATE
        `;
        if (lockedLedger[0]) ledger = lockedLedger[0];
      }

      const adjustedPaisa = booking.adjustments.reduce(
        (sum, adjustment) => sum + adjustment.amountPaisa,
        0,
      );
      const remainingCommission = ledger
        ? remainingCommissionPaisa(ledger.commissionPaisa, adjustedPaisa)
        : 0;
      if (ledger?.isSettled && remainingCommission > 0) {
        throw new AppError(
          "CONFLICT",
          "Commission is already settled. Handle this refund as a manual adjustment.",
          409,
        );
      }

      const refunded = await tx.refund.aggregate({
        where: { paymentId: payment.id },
        _sum: { amountPaisa: true },
      });
      const already = refunded._sum.amountPaisa ?? 0;
      const remaining = payment.amountPaisa - already;
      if (input.amountPaisa > remaining) {
        throw new AppError(
          "VALIDATION",
          `A refund cannot exceed the remaining ${formatNpr(remaining)}.`,
          422,
          { amountPaisa: ["That is more than the remaining amount."] },
        );
      }

      let adjustmentPaisa = 0;
      if (ledger) {
        const clawed = await tx.commissionAdjustment.aggregate({
          where: { bookingId: booking.id, refundId: { not: null } },
          _sum: { amountPaisa: true },
        });
        adjustmentPaisa = refundCommissionPaisa({
          refundPaisa: input.amountPaisa,
          commissionBps: booking.commissionBps,
          remainingCommissionPaisa: remainingCommission,
          alreadyRefundedPaisa: already,
          alreadyClawedPaisa: -(clawed._sum.amountPaisa ?? 0),
          totalRefundablePaisa: payment.amountPaisa,
        });
      }

      const refund = await tx.refund.create({
        data: {
          paymentId: payment.id,
          bookingId: booking.id,
          amountPaisa: input.amountPaisa,
          commissionAdjustmentPaisa: adjustmentPaisa,
          reason,
          actorUserId: input.actorUserId,
          idempotencyKey: input.idempotencyKey,
          providerRef: paidVia,
        },
        select: { id: true },
      });

      if (ledger && adjustmentPaisa > 0) {
        await tx.commissionAdjustment.create({
          data: {
            workerId: ledger.workerId,
            bookingId: booking.id,
            refundId: refund.id,
            amountPaisa: -adjustmentPaisa,
            reason,
          },
        });

        const adjusted = await tx.commissionAdjustment.aggregate({
          where: { bookingId: booking.id },
          _sum: { amountPaisa: true },
        });
        if ((adjusted._sum.amountPaisa ?? 0) + ledger.commissionPaisa <= 0) {
          await tx.commissionLedger.update({
            where: { id: ledger.id },
            data: { isSettled: true, settledAt: new Date() },
          });
        }
      }

      const totalRefunded = already + input.amountPaisa;
      const status = totalRefunded >= payment.amountPaisa ? "REFUNDED" : "PARTIALLY_REFUNDED";
      await tx.payment.update({ where: { id: payment.id }, data: { status } });
      await tx.booking.update({
        where: { id: booking.id },
        data: { paymentStatus: status },
      });
      await writeAudit(tx, {
        actorUserId: input.actorUserId,
        action: "REFUND_CREATE",
        entityType: "refund",
        entityId: refund.id,
        reason,
        metadata: {
          bookingId: booking.id,
          amountPaisa: input.amountPaisa,
          commissionAdjustmentPaisa: adjustmentPaisa,
          paidVia,
          manualPayoutEvidence: true,
        },
      });

      return {
        refundId: refund.id,
        adjustmentPaisa,
        bookingId: booking.id,
        bookingNo: booking.bookingNo,
        customerId: booking.customer.id,
        customerPhone: booking.customer.phone,
      };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const found = await findReplay();
      if (found) return found;
      throw new AppError("CONFLICT", "This request key was already used.", 409);
    }
    throw error;
  }

  try {
    await notifyUser({
      userId: result.customerId,
      type: "refund_recorded",
      title: "Refund recorded",
      body: `We recorded a refund of ${formatNpr(input.amountPaisa)} for ${result.bookingNo}.`,
      href: `/bookings/${result.bookingId}`,
      bookingId: result.bookingId,
      sms: {
        phone: result.customerPhone,
        body: `Sajilo DMK: a refund of ${formatNpr(input.amountPaisa)} for ${result.bookingNo} is being processed.`,
      },
    });
  } catch {
    logger.warn("payment.refund_notify_failed", { paymentId: input.paymentId });
  }

  return { refundId: result.refundId, adjustmentPaisa: result.adjustmentPaisa };
}
