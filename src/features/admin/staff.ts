import "server-only";
import type { Role } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { normalizePhone } from "@/features/auth/phone";

export const STAFF_ROLES: Role[] = ["SUPPORT", "VERIFICATION", "ADMIN", "SUPERADMIN"];

export type StaffRow = {
  id: string;
  name: string;
  phone: string;
  roles: Role[];
  isActive: boolean;
  createdAt: string;
  lastSeenAt: string | null;
};

const staffSelect = {
  id: true,
  name: true,
  phone: true,
  isActive: true,
  createdAt: true,
  roles: { select: { role: true } },
  sessions: { orderBy: { lastUsedAt: "desc" as const }, take: 1, select: { lastUsedAt: true } },
} as const;

function toRow(row: {
  id: string;
  name: string;
  phone: string;
  isActive: boolean;
  createdAt: Date;
  roles: { role: Role }[];
  sessions: { lastUsedAt: Date }[];
}): StaffRow {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    roles: row.roles.map((entry) => entry.role),
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    lastSeenAt: row.sessions[0]?.lastUsedAt.toISOString() ?? null,
  };
}

/** Everyone holding an office role, including suspended accounts. */
export async function listStaff(): Promise<StaffRow[]> {
  const rows = await getPrisma().user.findMany({
    where: { roles: { some: { role: { in: STAFF_ROLES } } } },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: staffSelect,
  });
  return rows.map(toRow);
}

/** Finds an active account by phone for staffing. */
export async function findStaffCandidate(phone: string): Promise<StaffRow | null> {
  const row = await getPrisma().user.findFirst({
    where: { phone, isActive: true },
    select: staffSelect,
  });
  return row ? toRow(row) : null;
}

/** Adds an office role by phone, creating a bare account when needed. */
export async function createStaff(input: {
  phone: string;
  name: string;
  role: Role;
  actorUserId: string;
  actorRoles: readonly Role[];
}): Promise<{ userId: string; created: boolean }> {
  const phone = normalizePhone(input.phone);
  if (!phone) {
    throw new AppError("VALIDATION", "Enter a 10-digit Nepali mobile number.", 422, {
      phone: ["Enter a 10-digit Nepali mobile number."],
    });
  }
  if (!STAFF_ROLES.includes(input.role)) {
    throw new AppError("VALIDATION", "Choose an office role.", 422);
  }
  if (input.role === "SUPERADMIN" && !input.actorRoles.includes("SUPERADMIN")) {
    throw new AppError("FORBIDDEN", "Only a superadmin can grant that role.", 403);
  }

  const prisma = getPrisma();
  return prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { phone },
      select: { id: true, name: true, isActive: true, roles: { select: { role: true } } },
    });
    if (existing && !existing.isActive) {
      throw new AppError("CONFLICT", "That account is suspended. Restore it instead.", 409);
    }
    // Adding someone by phone replaces their office roles. Never let that
    // silently demote a superadmin unless the actor is one too.
    if (existing?.roles.some((entry) => entry.role === "SUPERADMIN")) {
      if (!input.actorRoles.includes("SUPERADMIN")) {
        throw new AppError("FORBIDDEN", "Only a superadmin can change a superadmin.", 403);
      }
      if (input.role !== "SUPERADMIN") {
        await assertNotLastSuperadmin(existing.id);
      }
    }

    const user =
      existing ??
      (await tx.user.create({
        data: { phone, name: input.name.trim() },
        select: { id: true, name: true, isActive: true },
      }));
    if (!user.name && input.name.trim()) {
      await tx.user.update({ where: { id: user.id }, data: { name: input.name.trim() } });
    }

    await tx.userRole.deleteMany({
      where: { userId: user.id, role: { in: STAFF_ROLES } },
    });
    await tx.userRole.create({ data: { userId: user.id, role: input.role } });

    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "STAFF_CREATE",
      entityType: "user",
      entityId: user.id,
      metadata: { role: input.role, existingAccount: Boolean(existing) },
    });

    return { userId: user.id, created: !existing };
  });
}

async function assertNotLastSuperadmin(userId: string): Promise<void> {
  const remaining = await getPrisma().userRole.count({
    where: { role: "SUPERADMIN", NOT: { userId } },
  });
  if (remaining === 0) {
    throw new AppError("CONFLICT", "The office needs at least one superadmin.", 409);
  }
}

export async function setStaffActive(input: {
  targetUserId: string;
  actorUserId: string;
  actorRoles: readonly Role[];
  active: boolean;
  reason: string;
}): Promise<void> {
  if (input.targetUserId === input.actorUserId) {
    throw new AppError("CONFLICT", "Ask another admin to change your own account.", 409);
  }

  const prisma = getPrisma();
  const target = await prisma.user.findUnique({
    where: { id: input.targetUserId },
    select: { id: true, roles: { select: { role: true } } },
  });
  if (!target) throw new AppError("NOT_FOUND", "That account does not exist.", 404);
  const isSuper = target.roles.some((entry) => entry.role === "SUPERADMIN");
  if (isSuper && !input.actorRoles.includes("SUPERADMIN")) {
    throw new AppError("FORBIDDEN", "Only a superadmin can change a superadmin.", 403);
  }
  if (!input.active && isSuper) await assertNotLastSuperadmin(target.id);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: target.id },
      data: { isActive: input.active },
    });
    if (!input.active) {
      await tx.session.updateMany({
        where: { userId: target.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: input.active ? "STAFF_RESTORE" : "STAFF_SUSPEND",
      entityType: "user",
      entityId: target.id,
      reason: input.reason,
    });
  });
}

/** Removes console access but keeps the account and its history. */
export async function removeStaffAccess(input: {
  targetUserId: string;
  actorUserId: string;
  actorRoles: readonly Role[];
  reason: string;
}): Promise<void> {
  if (input.targetUserId === input.actorUserId) {
    throw new AppError("CONFLICT", "Ask another admin to change your own access.", 409);
  }

  const prisma = getPrisma();
  const target = await prisma.user.findUnique({
    where: { id: input.targetUserId },
    select: { id: true, roles: { select: { role: true } } },
  });
  if (!target) throw new AppError("NOT_FOUND", "That account does not exist.", 404);
  const officeRoles = target.roles.filter((entry) => STAFF_ROLES.includes(entry.role));
  if (officeRoles.length === 0) {
    throw new AppError("CONFLICT", "That account has no office access.", 409);
  }
  const isSuper = officeRoles.some((entry) => entry.role === "SUPERADMIN");
  if (isSuper && !input.actorRoles.includes("SUPERADMIN")) {
    throw new AppError("FORBIDDEN", "Only a superadmin can remove a superadmin.", 403);
  }
  if (isSuper) await assertNotLastSuperadmin(target.id);

  await prisma.$transaction(async (tx) => {
    await tx.userRole.deleteMany({
      where: { userId: target.id, role: { in: STAFF_ROLES } },
    });
    await tx.session.updateMany({
      where: { userId: target.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "STAFF_REMOVE",
      entityType: "user",
      entityId: target.id,
      reason: input.reason,
      metadata: { roles: officeRoles.map((entry) => entry.role) },
    });
  });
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
