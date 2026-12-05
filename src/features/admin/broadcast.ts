import "server-only";
import { getPrisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";

export type BroadcastAudience = "customers" | "pros" | "everyone";

/** In-app announcement to one audience. No SMS, no phone numbers. */
export async function sendBroadcast(input: {
  audience: BroadcastAudience;
  title: string;
  body: string;
  href: string;
  actorUserId: string;
}): Promise<{ recipients: number }> {
  const prisma = getPrisma();

  const recipients = await prisma.user.findMany({
    where: {
      isActive: true,
      ...(input.audience === "customers"
        ? { roles: { some: { role: "CUSTOMER" as const } } }
        : input.audience === "pros"
          ? { worker: { isNot: null } }
          : {}),
    },
    select: { id: true },
  });

  if (recipients.length === 0) return { recipients: 0 };

  const result = await prisma.$transaction(async (tx) => {
    const created = await tx.notification.createMany({
      data: recipients.map((user) => ({
        userId: user.id,
        type: "broadcast",
        title: input.title,
        body: input.body,
        href: input.href,
      })),
    });
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "BROADCAST_SEND",
      entityType: "broadcast",
      entityId: "notification",
      metadata: { audience: input.audience, recipients: created.count },
    });
    return created;
  });

  return { recipients: result.count };
}

export async function broadcastCounts(): Promise<{
  customers: number;
  pros: number;
  everyone: number;
}> {
  const prisma = getPrisma();
  const [customers, pros, everyone] = await Promise.all([
    prisma.user.count({ where: { isActive: true, roles: { some: { role: "CUSTOMER" } } } }),
    prisma.user.count({ where: { isActive: true, worker: { isNot: null } } }),
    prisma.user.count({ where: { isActive: true } }),
  ]);
  return { customers, pros, everyone };
}
