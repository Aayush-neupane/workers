import "server-only";
import type { Prisma } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";

export type CouponView = {
  id: string;
  code: string;
  amountPaisa: number;
  maxUses: number;
  used: number;
  active: boolean;
  expiresAt: string | null;
  createdAt: string;
};

export async function listCoupons(): Promise<CouponView[]> {
  const rows = await getPrisma().coupon.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      code: true,
      amountPaisa: true,
      maxUses: true,
      active: true,
      expiresAt: true,
      createdAt: true,
      _count: { select: { redemptions: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    amountPaisa: row.amountPaisa,
    maxUses: row.maxUses,
    used: row._count.redemptions,
    active: row.active,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  }));
}

const CODE_PATTERN = /^[A-Z0-9]{4,12}$/;

/** Office creates a fixed-paisa code. Fully audited. */
export async function createCoupon(input: {
  code: string;
  amountPaisa: number;
  maxUses: number;
  expiresAt: Date | null;
  reason: string;
  actorUserId: string;
}): Promise<{ id: string }> {
  const code = input.code.trim().toUpperCase();
  if (!CODE_PATTERN.test(code)) {
    throw new AppError("VALIDATION", "Codes are 4–12 letters and numbers.", 422, {
      code: ["Codes are 4–12 letters and numbers."],
    });
  }
  if (!Number.isInteger(input.amountPaisa) || input.amountPaisa < 1000 || input.amountPaisa > 100_000_00) {
    throw new AppError("VALIDATION", "Amounts are Rs 10 to Rs 100,000.", 422);
  }
  if (!Number.isInteger(input.maxUses) || input.maxUses < 1 || input.maxUses > 10_000) {
    throw new AppError("VALIDATION", "Max uses are 1 to 10,000.", 422);
  }

  const prisma = getPrisma();
  try {
    const created = await prisma.$transaction(async (tx) => {
      const coupon = await tx.coupon.create({
        data: {
          code,
          amountPaisa: input.amountPaisa,
          maxUses: input.maxUses,
          expiresAt: input.expiresAt,
          createdByUserId: input.actorUserId,
        },
        select: { id: true },
      });
      await writeAudit(tx, {
        actorUserId: input.actorUserId,
        action: "COUPON_CREATE",
        entityType: "coupon",
        entityId: coupon.id,
        reason: input.reason,
        metadata: { code, amountPaisa: input.amountPaisa, maxUses: input.maxUses },
      });
      return coupon;
    });
    return { id: created.id };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      throw new AppError("CONFLICT", "That code already exists.", 409, {
        code: ["That code already exists."],
      });
    }
    throw error;
  }
}

export async function deactivateCoupon(input: {
  couponId: string;
  reason: string;
  actorUserId: string;
}): Promise<{ alreadyInactive: boolean }> {
  const prisma = getPrisma();
  return prisma.$transaction(async (tx) => {
    const coupon = await tx.coupon.findUnique({
      where: { id: input.couponId },
      select: { id: true, active: true },
    });
    if (!coupon) throw new AppError("NOT_FOUND", "That coupon does not exist.", 404);

    const updated = await tx.coupon.updateMany({
      where: { id: coupon.id, active: true },
      data: { active: false },
    });
    if (updated.count !== 1) return { alreadyInactive: true };

    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "COUPON_DEACTIVATE",
      entityType: "coupon",
      entityId: coupon.id,
      reason: input.reason,
    });
    return { alreadyInactive: false };
  });
}

/**
 * Checkout validation inside the booking transaction. The coupon row lock
 * serializes the max-use and one-per-customer checks, so two checkouts cannot
 * both take the last use.
 */
export async function redeemableCoupon(input: {
  tx: Prisma.TransactionClient;
  code: string;
  userId: string;
  pricePaisa: number;
}): Promise<{ couponId: string; amountPaisa: number }> {
  const code = input.code.trim().toUpperCase();
  const rows = await input.tx.$queryRaw<
    { id: string; amountPaisa: number; maxUses: number; active: boolean; expiresAt: Date | null }[]
  >`
    SELECT id, "amountPaisa", "maxUses", active, "expiresAt"
    FROM coupons
    WHERE code = ${code}
    FOR UPDATE
  `;
  const coupon = rows[0];
  if (!coupon || !coupon.active || (coupon.expiresAt && coupon.expiresAt.getTime() <= Date.now())) {
    throw new AppError("VALIDATION", "That coupon is not valid.", 422, {
      couponCode: ["That coupon is not valid."],
    });
  }
  const used = await input.tx.couponRedemption.count({ where: { couponId: coupon.id } });
  if (used >= coupon.maxUses) {
    throw new AppError("CONFLICT", "That coupon is fully used.", 409, {
      couponCode: ["That coupon is fully used."],
    });
  }
  const own = await input.tx.couponRedemption.count({
    where: { couponId: coupon.id, userId: input.userId },
  });
  if (own > 0) {
    throw new AppError("CONFLICT", "You already used that coupon.", 409, {
      couponCode: ["You already used that coupon."],
    });
  }

  const amountPaisa = Math.min(coupon.amountPaisa, input.pricePaisa);
  if (amountPaisa <= 0) {
    throw new AppError("VALIDATION", "That coupon does not reduce this booking.", 422, {
      couponCode: ["That coupon does not reduce this booking."],
    });
  }
  return { couponId: coupon.id, amountPaisa };
}
