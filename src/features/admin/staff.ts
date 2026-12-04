import "server-only";
import type { Role } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";

export const STAFF_ROLES: Role[] = ["SUPPORT", "VERIFICATION", "ADMIN", "SUPERADMIN"];

export type StaffRow = {
  id: string;
  name: string;
  phone: string;
  roles: Role[];
  createdAt: string;
};

/** Everyone holding an office role, newest first. */
export async function listStaff(): Promise<StaffRow[]> {
  const rows = await getPrisma().user.findMany({
    where: {
      isActive: true,
      roles: { some: { role: { in: ["SUPPORT", "VERIFICATION", "ADMIN", "SUPERADMIN"] } } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      name: true,
      phone: true,
      createdAt: true,
      roles: { select: { role: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    phone: row.phone,
    roles: row.roles.map((entry) => entry.role),
    createdAt: row.createdAt.toISOString(),
  }));
}

/** Finds an active account by phone for staffing. */
export async function findStaffCandidate(phone: string): Promise<StaffRow | null> {
  const row = await getPrisma().user.findFirst({
    where: { phone, isActive: true },
    select: {
      id: true,
      name: true,
      phone: true,
      createdAt: true,
      roles: { select: { role: true } },
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    roles: row.roles.map((entry) => entry.role),
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Replaces office roles. SUPERADMIN can only be granted by a SUPERADMIN, the
 * last SUPERADMIN cannot be removed, and nobody can strip their own office
 * access (ask another admin).
 */
export async function setStaffRoles(input: {
  targetUserId: string;
  actorUserId: string;
  actorRoles: readonly Role[];
  roles: Role[];
}): Promise<void> {
  const wanted = [...new Set(input.roles)].filter((role) => STAFF_ROLES.includes(role));
  const prisma = getPrisma();

  await prisma.$transaction(async (tx) => {
    const target = await tx.user.findFirst({
      where: { id: input.targetUserId, isActive: true },
      select: { id: true, roles: { select: { role: true } } },
    });
    if (!target) throw new AppError("NOT_FOUND", "That account does not exist.", 404);

    const current = target.roles.map((entry) => entry.role);
    const isSelf = input.targetUserId === input.actorUserId;
    const actorSuper = input.actorRoles.includes("SUPERADMIN");

    if (wanted.includes("SUPERADMIN") && !actorSuper) {
      throw new AppError("FORBIDDEN", "Only a superadmin can grant that role.", 403);
    }
    if (isSelf && current.some((role) => STAFF_ROLES.includes(role))) {
      const keepsOffice = wanted.some((role) =>
        ["ADMIN", "SUPERADMIN", "SUPPORT", "VERIFICATION"].includes(role),
      );
      if (!keepsOffice) {
        throw new AppError("CONFLICT", "Ask another admin to change your own access.", 409);
      }
    }
    if (current.includes("SUPERADMIN") && !wanted.includes("SUPERADMIN")) {
      const remaining = await tx.userRole.count({
        where: { role: "SUPERADMIN", NOT: { userId: target.id } },
      });
      if (remaining === 0) {
        throw new AppError("CONFLICT", "The office needs at least one superadmin.", 409);
      }
    }

    await tx.userRole.deleteMany({
      where: { userId: target.id, role: { in: STAFF_ROLES } },
    });
    if (wanted.length > 0) {
      await tx.userRole.createMany({
        data: wanted.map((role) => ({ userId: target.id, role })),
        skipDuplicates: true,
      });
    }
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "STAFF_UPDATE",
      entityType: "user",
      entityId: target.id,
      metadata: { roles: wanted },
    });
  });
}
