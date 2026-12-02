import "server-only";
import { getPrisma } from "@/lib/db";

export type AuditListItem = {
  id: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  reason: string | null;
  createdAt: string;
};

export async function listAudit(limit = 100): Promise<AuditListItem[]> {
  const prisma = getPrisma();
  const rows = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(limit, 1), 300),
  });

  const actorIds = [...new Set(rows.map((row) => row.actorUserId).filter((id): id is string => Boolean(id)))];
  const actors = await prisma.user.findMany({
    where: { id: { in: actorIds } },
    select: { id: true, name: true },
  });
  const names = new Map(actors.map((actor) => [actor.id, actor.name]));

  return rows.map((row) => ({
    id: row.id,
    actorName: row.actorUserId ? (names.get(row.actorUserId) ?? "Unknown") : "System",
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
  }));
}
