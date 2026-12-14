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

  const broadcastId = crypto.randomUUID();
  const metadata = {
    audience: input.audience,
    title: input.title,
    body: input.body.slice(0, 200),
    href: input.href,
  };

  // Zero recipients still audits: the send happened, it just reached nobody.
  const result = await prisma.$transaction(async (tx) => {
    let count = 0;
    for (let i = 0; i < recipients.length; i += 500) {
      const created = await tx.notification.createMany({
        data: recipients.slice(i, i + 500).map((user) => ({
          userId: user.id,
          type: "broadcast",
          title: input.title,
          body: input.body,
          href: input.href,
        })),
      });
      count += created.count;
    }
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "BROADCAST_SEND",
      entityType: "broadcast",
      entityId: broadcastId,
      metadata: { ...metadata, recipients: count },
    });
    return count;
  });

  return { recipients: result };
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
