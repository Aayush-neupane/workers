import "server-only";
import type { Prisma } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { randomToken } from "@/lib/crypto";
import {
  REDEEM_DISCOUNT_PAISA,
  REDEEM_POINTS,
  REFERRAL_BONUS_POINTS,
  pointsFor,
} from "./rules";

type Tx = Prisma.TransactionClient;

export async function getRewardBalance(userId: string): Promise<number> {
  const sum = await getPrisma().rewardLedger.aggregate({
    where: { userId },
    _sum: { points: true },
  });
  return sum._sum.points ?? 0;
}

export type RewardTransaction = {
  id: string;
  points: number;
  kind: string;
  reason: string;
  createdAt: string;
};

export async function listRewardTransactions(userId: string): Promise<RewardTransaction[]> {
  const rows = await getPrisma().rewardLedger.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, points: true, kind: true, reason: true, createdAt: true },
  });
  return rows.map((row) => ({
    id: row.id,
    points: row.points,
    kind: row.kind,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** Appends the earn row for a completed booking. Idempotent per booking. */
export async function awardBookingCompletion(
  tx: Tx,
  input: { userId: string; bookingId: string; totalPaisa: number },
): Promise<void> {
  const points = pointsFor(input.totalPaisa);
  if (points <= 0) return;
  await tx.rewardLedger.upsert({
    where: {
      userId_refBookingId_kind: {
        userId: input.userId,
        refBookingId: input.bookingId,
        kind: "EARN",
      },
    },
    update: {},
    create: {
      userId: input.userId,
      points,
      kind: "EARN",
      reason: "Booking completed",
      refBookingId: input.bookingId,
    },
  });
}

/** Pays both sides once, after the referred customer's first completed job. */
export async function rewardReferralOnFirstCompletion(
  tx: Tx,
  input: { userId: string; bookingId: string },
): Promise<void> {
  const completed = await tx.booking.count({
    where: { customerId: input.userId, status: "COMPLETED" },
  });
  if (completed !== 1) return;

  const use = await tx.referralUse.findUnique({
    where: { refereeUserId: input.userId },
    select: { id: true, rewarded: true, bonusPoints: true, referralCode: { select: { ownerUserId: true } } },
  });
  if (!use || use.rewarded) return;

  const claimed = await tx.referralUse.updateMany({
    where: { id: use.id, rewarded: false },
    data: { rewarded: true },
  });
  if (claimed.count !== 1) return;

  const ownerId = use.referralCode.ownerUserId;
  await tx.rewardLedger.createMany({
    data: [
      {
        userId: input.userId,
        points: use.bonusPoints,
        kind: "BONUS",
        reason: "Referral reward — friend's first job",
        refBookingId: input.bookingId,
      },
      {
        userId: ownerId,
        points: use.bonusPoints,
        kind: "BONUS",
        reason: "Referral reward — invited friend's first job",
        refBookingId: input.bookingId,
      },
    ],
    skipDuplicates: true,
  });
}

/** Spends one redemption inside the booking transaction; returns the discount. */
export async function redeemRewardsAtCheckout(
  tx: Tx,
  input: { userId: string; bookingId: string; pricePaisa: number },
): Promise<number> {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${input.userId} FOR UPDATE`;
  const sum = await tx.rewardLedger.aggregate({
    where: { userId: input.userId },
    _sum: { points: true },
  });
  const balance = sum._sum.points ?? 0;
  if (balance < REDEEM_POINTS) {
    throw new AppError("VALIDATION", "You need 100 points to redeem.", 422, {
      useRewards: ["You need 100 points to redeem."],
    });
  }
  if (input.pricePaisa < REDEEM_DISCOUNT_PAISA) {
    throw new AppError("VALIDATION", "Rewards need at least Rs 50 left to discount.", 422, {
      useRewards: ["Rewards need at least Rs 50 left to discount."],
    });
  }

  const discountPaisa = Math.min(REDEEM_DISCOUNT_PAISA, input.pricePaisa);
  await tx.rewardLedger.create({
    data: {
      userId: input.userId,
      points: -REDEEM_POINTS,
      kind: "REDEEM",
      reason: "Checkout discount",
      refBookingId: input.bookingId,
    },
  });
  return discountPaisa;
}

export async function returnRedeemedPoints(
  tx: Tx,
  input: { userId: string; bookingId: string },
): Promise<void> {
  const redeem = await tx.rewardLedger.findUnique({
    where: {
      userId_refBookingId_kind: {
        userId: input.userId,
        refBookingId: input.bookingId,
        kind: "REDEEM",
      },
    },
    select: { points: true },
  });
  if (!redeem) return;

  await tx.rewardLedger.upsert({
    where: {
      userId_refBookingId_kind: {
        userId: input.userId,
        refBookingId: input.bookingId,
        kind: "REVERSE",
      },
    },
    update: {},
    create: {
      userId: input.userId,
      points: -redeem.points,
      kind: "REVERSE",
      reason: "Cancelled booking — points returned",
      refBookingId: input.bookingId,
    },
  });
}

/** Defensive reversal of EARN/BONUS rows for a cancelled or voided booking.
 * Safe no-op when nothing was earned or a reversal already exists: the ledger
 * allows a single REVERSE row per user and booking. */
export async function reverseEarnBonus(
  tx: Tx,
  input: { userId: string; bookingId: string },
): Promise<void> {
  const [earn, bonus, existing] = await Promise.all([
    tx.rewardLedger.findUnique({
      where: { userId_refBookingId_kind: { userId: input.userId, refBookingId: input.bookingId, kind: "EARN" } },
      select: { points: true },
    }),
    tx.rewardLedger.findUnique({
      where: { userId_refBookingId_kind: { userId: input.userId, refBookingId: input.bookingId, kind: "BONUS" } },
      select: { points: true },
    }),
    tx.rewardLedger.findUnique({
      where: { userId_refBookingId_kind: { userId: input.userId, refBookingId: input.bookingId, kind: "REVERSE" } },
      select: { id: true },
    }),
  ]);
  const earned = (earn?.points ?? 0) + (bonus?.points ?? 0);
  if (earned <= 0 || existing) return;

  await tx.rewardLedger.create({
    data: {
      userId: input.userId,
      points: -earned,
      kind: "REVERSE",
      reason: "Cancelled booking — points reversed",
      refBookingId: input.bookingId,
    },
  });
}

function codeFromName(name: string): string {
  const prefix = name
    .normalize("NFKD")
    .replace(/[^a-zA-Z]/g, "")
    .toUpperCase()
    .slice(0, 6) || "SAJILO";
  return `${prefix}-${randomToken(4).replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 6)}`;
}

export async function ensureReferralCode(userId: string): Promise<string> {
  const prisma = getPrisma();
  const existing = await prisma.referralCode.findUnique({
    where: { ownerUserId: userId },
    select: { code: true },
  });
  if (existing) return existing.code;

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const created = await prisma.referralCode.create({
        data: { ownerUserId: userId, code: codeFromName(user?.name ?? "") },
        select: { code: true },
      });
      return created.code;
    } catch (error) {
      if ((error as { code?: string }).code !== "P2002") throw error;
    }
  }
  throw new AppError("INTERNAL", "Could not create a referral code.", 500);
}

export type ReferralSummary = {
  code: string;
  bonusPoints: number;
  uses: { refereeName: string; rewarded: boolean; createdAt: string }[];
};

export async function getReferralSummary(userId: string): Promise<ReferralSummary> {
  const code = await ensureReferralCode(userId);
  const uses = await getPrisma().referralUse.findMany({
    where: { referralCode: { ownerUserId: userId } },
    orderBy: { createdAt: "desc" },
    select: { rewarded: true, createdAt: true, referee: { select: { name: true } } },
  });
  return {
    code,
    bonusPoints: REFERRAL_BONUS_POINTS,
    uses: uses.map((use) => ({
      refereeName: use.referee.name || "Friend",
      rewarded: use.rewarded,
      createdAt: use.createdAt.toISOString(),
    })),
  };
}

export async function redeemReferralCode(input: {
  userId: string;
  rawCode: string;
}): Promise<void> {
  const code = input.rawCode.trim().toUpperCase();
  const prisma = getPrisma();
  const referral = await prisma.referralCode.findUnique({
    where: { code },
    select: {
      id: true,
      ownerUserId: true,
      maxUses: true,
      owner: { select: { phone: true, name: true } },
      _count: { select: { uses: true } },
    },
  });
  if (!referral) throw new AppError("VALIDATION", "That referral code is not valid.", 422);

  if (referral.ownerUserId === input.userId) {
    throw new AppError("VALIDATION", "You cannot use your own code.", 422);
  }
  if (referral._count.uses >= referral.maxUses) {
    throw new AppError("CONFLICT", "That referral code is used up.", 409);
  }

  const [user, completed] = await Promise.all([
    prisma.user.findUnique({ where: { id: input.userId }, select: { phone: true } }),
    prisma.booking.count({ where: { customerId: input.userId, status: "COMPLETED" } }),
  ]);
  if (!user) throw new AppError("NOT_FOUND", "That account does not exist.", 404);
  if (user.phone === referral.owner.phone) {
    throw new AppError("VALIDATION", "This code belongs to your own number.", 422);
  }
  if (completed > 0) {
    throw new AppError("CONFLICT", "Referral codes are for new customers only.", 409);
  }

  try {
    await prisma.referralUse.create({
      data: {
        referralCodeId: referral.id,
        refereeUserId: input.userId,
        bonusPoints: REFERRAL_BONUS_POINTS,
      },
    });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      throw new AppError("CONFLICT", "You already used a referral code.", 409);
    }
    throw error;
  }
}
