import "server-only";
import type { Role } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { formatNpr } from "@/lib/money";
import { getAdminSettings } from "@/features/admin/settings";
import { notifyUser } from "@/features/notifications/notifications";
import { getPaymentDriver } from "./provider";
import { refundCommissionPaisa, remainingCommissionPaisa } from "./refund";
import type { PaymentWebhookInput } from "@/contracts/payments";

export type PaymentView = {
  id: string;
  status: string;
  method: string;
  amountPaisa: number;
  redirectUrl: string | null;
};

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
    select: {
      id: true,
      bookingNo: true,
      status: true,
      paymentStatus: true,
      estimatePaisa: true,
      discountPaisa: true,
    },
  });
  if (!booking) throw new AppError("NOT_FOUND", "That booking does not exist.", 404);
  if (["COMPLETED", "CANCELLED", "EXPIRED", "NO_SHOW"].includes(booking.status)) {
    throw new AppError("CONFLICT", "This booking can no longer be paid online.", 409);
  }
  if (booking.paymentStatus === "PAID") {
    throw new AppError("CONFLICT", "This booking is already paid.", 409);
  }

  const amountPaisa = Math.max(0, booking.estimatePaisa - booking.discountPaisa);
  const requestHash = `${booking.id}:${input.method}:${amountPaisa}`;
  const existing = await prisma.idempotencyKey.findUnique({
    where: { key: input.idempotencyKey },
    select: { userId: true, requestHash: true, response: true },
  });
  if (existing) {
    if (existing.userId !== input.actorUserId || existing.requestHash !== requestHash) {
      throw new AppError("CONFLICT", "This request key was already used.", 409);
    }
    return existing.response as unknown as PaymentView;
  }

  const initiated = await driver.initiate({
    bookingNo: booking.bookingNo,
    method: input.method,
    amountPaisa,
  });

  const payment = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ status: string; paymentStatus: string }[]>`
      SELECT status, "paymentStatus" FROM bookings WHERE id = ${booking.id} FOR UPDATE
    `;
    const current = locked[0];
    if (
      !current ||
      ["COMPLETED", "CANCELLED", "EXPIRED", "NO_SHOW"].includes(current.status)
    ) {
      throw new AppError("CONFLICT", "This booking can no longer be paid online.", 409);
    }
    if (current.paymentStatus === "PAID") {
      throw new AppError("CONFLICT", "This booking is already paid.", 409);
    }

    const row = await tx.payment.create({
      data: {
        bookingId: booking.id,
        method: input.method,
        providerRef: initiated.providerRef,
        amountPaisa,
        status: "PENDING_VERIFICATION",
        redirectUrl: initiated.redirectUrl,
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
    return view;
  });

  return payment;
}

export async function confirmPayment(
  event: PaymentWebhookInput,
): Promise<{
  alreadyPaid: boolean;
  bookingId: string;
  bookingNo: string;
  customerId: string;
  bookingClosed: boolean;
}> {
  const prisma = getPrisma();

  const result = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      {
        id: string;
        bookingId: string;
        amountPaisa: number;
        status: string;
        method: string;
      }[]
    >`
      SELECT id, "bookingId", "amountPaisa", status, method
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
    const bookingClosed = ["CANCELLED", "EXPIRED", "NO_SHOW"].includes(booking.status);

    if (event.amountPaisa !== payment.amountPaisa) {
      throw new AppError("VALIDATION", "The payment amount does not match the booking.", 422);
    }

    if (payment.status === "PAID" || payment.status === "PARTIALLY_REFUNDED") {
      return {
        alreadyPaid: true,
        bookingId: booking.id,
        bookingNo: booking.bookingNo,
        customerId: booking.customer.id,
        bookingClosed,
      };
    }
    if (payment.status === "REFUNDED") {
      throw new AppError("CONFLICT", "This payment was already refunded.", 409);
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
      return {
        alreadyPaid: false,
        bookingId: booking.id,
        bookingNo: booking.bookingNo,
        customerId: booking.customer.id,
        bookingClosed,
      };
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
        ? "Payment received after the booking closed; office refund required"
        : "Verified provider webhook",
      metadata: { amountPaisa: payment.amountPaisa, method: payment.method, ...(event.eventId ? { providerEventId: event.eventId } : {}) },
    });

    return {
      alreadyPaid: false,
      bookingId: booking.id,
      bookingNo: booking.bookingNo,
      customerId: booking.customer.id,
      bookingClosed,
    };
  });

  if (!result.alreadyPaid) {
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
  }

  return result;
}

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

  const office = input.roles.some((role) => ["ADMIN", "SUPERADMIN", "SUPPORT"].includes(role));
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
 */
export async function refundPayment(input: {
  paymentId: string;
  amountPaisa: number;
  reason: string;
  actorUserId: string;
}): Promise<{ refundId: string; adjustmentPaisa: number }> {
  const prisma = getPrisma();

  const result = await prisma.$transaction(async (tx) => {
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
    if (payment.method === "CASH") {
      throw new AppError("CONFLICT", "Cash refunds are handled as a manual finance correction.", 409);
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
    const adjustedPaisa = booking.adjustments.reduce(
      (sum, adjustment) => sum + adjustment.amountPaisa,
      0,
    );
    const remainingCommission = booking.ledger
      ? remainingCommissionPaisa(booking.ledger.commissionPaisa, adjustedPaisa)
      : 0;
    if (booking.ledger?.isSettled && remainingCommission > 0) {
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
    if (booking.ledger) {
      adjustmentPaisa = refundCommissionPaisa({
        refundPaisa: input.amountPaisa,
        commissionBps: booking.commissionBps,
        remainingCommissionPaisa: remainingCommission,
      });
    }

    const refund = await tx.refund.create({
      data: {
        paymentId: payment.id,
        bookingId: booking.id,
        amountPaisa: input.amountPaisa,
        commissionAdjustmentPaisa: adjustmentPaisa,
        reason: input.reason,
        actorUserId: input.actorUserId,
      },
      select: { id: true },
    });

    if (booking.ledger && adjustmentPaisa > 0) {
      await tx.commissionAdjustment.create({
        data: {
          workerId: booking.ledger.workerId,
          bookingId: booking.id,
          refundId: refund.id,
          amountPaisa: -adjustmentPaisa,
          reason: input.reason,
        },
      });

      const adjusted = await tx.commissionAdjustment.aggregate({
        where: { bookingId: booking.id },
        _sum: { amountPaisa: true },
      });
      if ((adjusted._sum.amountPaisa ?? 0) + booking.ledger.commissionPaisa <= 0) {
        await tx.commissionLedger.update({
          where: { id: booking.ledger.id },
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
      reason: input.reason,
      metadata: {
        bookingId: booking.id,
        amountPaisa: input.amountPaisa,
        commissionAdjustmentPaisa: adjustmentPaisa,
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

  return { refundId: result.refundId, adjustmentPaisa: result.adjustmentPaisa };
}
