import "server-only";
import { getPrisma } from "@/lib/db";

export type RewardsOverview = {
  outstandingPoints: number;
  earnedPoints: number;
  redeemedPoints: number;
  accountsWithPoints: number;
  referrals: { codes: number; uses: number; rewarded: number; pending: number; bonusPoints: number };
  topReferrers: { referralCodeId: string; name: string; uses: number; rewarded: number }[];
  recent: {
    id: string;
    points: number;
    kind: string;
    reason: string;
    createdAt: string;
    userName: string;
  }[];
};

/** Read-only loyalty totals. Names only; no phone numbers. */
export async function getRewardsOverview(): Promise<RewardsOverview> {
  const prisma = getPrisma();
  const [total, earned, redeemed, balances, codes, uses, rewarded, recent] = await Promise.all([
    prisma.rewardLedger.aggregate({ _sum: { points: true } }),
    prisma.rewardLedger.aggregate({ where: { points: { gt: 0 } }, _sum: { points: true } }),
    prisma.rewardLedger.aggregate({ where: { points: { lt: 0 } }, _sum: { points: true } }),
    prisma.rewardLedger.groupBy({ by: ["userId"], _sum: { points: true } }),
    prisma.referralCode.count(),
    prisma.referralUse.count(),
    prisma.referralUse.aggregate({
      where: { rewarded: true },
      _sum: { bonusPoints: true },
      _count: { _all: true },
    }),
    prisma.rewardLedger.findMany({
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        id: true,
        points: true,
        kind: true,
        reason: true,
        createdAt: true,
        user: { select: { name: true } },
      },
    }),
  ]);

  const referrers = await prisma.referralUse.groupBy({
    by: ["referralCodeId"],
    _count: { _all: true },
    orderBy: { _count: { referralCodeId: "desc" } },
    take: 5,
  });
  const referrerCodes =
    referrers.length > 0
      ? await prisma.referralCode.findMany({
          where: { id: { in: referrers.map((row) => row.referralCodeId) } },
          select: { id: true, owner: { select: { name: true } }, uses: { select: { rewarded: true } } },
        })
      : [];
  const topReferrers = referrers.map((row) => {
    const code = referrerCodes.find((entry) => entry.id === row.referralCodeId);
    return {
      referralCodeId: row.referralCodeId,
      name: code?.owner.name || "Customer",
      uses: row._count._all,
      rewarded: code?.uses.filter((use) => use.rewarded).length ?? 0,
    };
  });

  return {
    outstandingPoints: total._sum.points ?? 0,
    earnedPoints: earned._sum.points ?? 0,
    redeemedPoints: Math.abs(redeemed._sum.points ?? 0),
    accountsWithPoints: balances.filter((row) => (row._sum.points ?? 0) > 0).length,
    referrals: {
      codes,
      uses,
      rewarded: rewarded._count._all,
      pending: uses - rewarded._count._all,
      bonusPoints: rewarded._sum.bonusPoints ?? 0,
    },
    topReferrers,
    recent: recent.map((row) => ({
      id: row.id,
      points: row.points,
      kind: row.kind,
      reason: row.reason,
      createdAt: row.createdAt.toISOString(),
      userName: row.user.name || "Customer",
    })),
  };
}
