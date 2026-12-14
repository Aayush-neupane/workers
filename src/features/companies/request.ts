import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { notifyUser } from "@/features/notifications/notifications";
import type { CompanyRequestInput } from "@/contracts/companies";

export async function requestCompanyAccount(input: {
  userId: string;
  payload: CompanyRequestInput;
}): Promise<{ companyId: string }> {
  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: {
      id: true,
      name: true,
      phone: true,
      isActive: true,
      companyMemberships: { select: { company: { select: { name: true } } }, take: 1 },
    },
  });
  if (!user || !user.isActive) throw new AppError("FORBIDDEN", "Sign in first.", 403);
  if (user.companyMemberships.length > 0) {
    throw new AppError(
      "CONFLICT",
      `You already book for ${user.companyMemberships[0]?.company.name ?? "a company"}.`,
      409,
    );
  }

  const company = await prisma.$transaction(async (tx) => {
    // Pending + membership rechecked inside the creation tx under the user
    // lock, so parallel submits cannot both create a pending request.
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${input.userId} FOR UPDATE`;
    const [pending, membership] = await Promise.all([
      tx.company.findFirst({
        where: { contactPhone: user.phone, isActive: false },
        select: { id: true },
      }),
      tx.companyMember.findFirst({ where: { userId: input.userId }, select: { id: true } }),
    ]);
    if (membership) {
      throw new AppError("CONFLICT", "You already book for a company.", 409);
    }
    if (pending) {
      throw new AppError("CONFLICT", "Your request is already with the office.", 409);
    }
    const created = await tx.company.create({
      data: {
        name: input.payload.name,
        panVat: input.payload.panVat || null,
        contactName: user.name || "Account holder",
        contactPhone: user.phone,
        addressText: input.payload.addressText,
        billingMode: input.payload.billingMode,
        // Inactive until the office checks the company and adds its people.
        isActive: false,
      },
      select: { id: true },
    });
    await writeAudit(tx, {
      actorUserId: input.userId,
      action: "COMPANY_REQUEST",
      entityType: "company",
      entityId: created.id,
      metadata: { billingMode: input.payload.billingMode },
    });
    return created;
  });

  const admins = await prisma.userRole.findMany({
    where: { role: { in: ["ADMIN", "SUPERADMIN"] } },
    select: { userId: true },
    take: 20,
  });
  for (const admin of admins) {
    await notifyUser({
      userId: admin.userId,
      type: "company_request",
      title: "Company account request",
      body: `${input.payload.name} asked for a ${input.payload.billingMode.toLowerCase()} account. Review it in Companies.`,
      href: `/admin/companies/${company.id}`,
    });
  }

  return { companyId: company.id };
}

/** What the account page shows: pending request, existing membership, or nothing. */
export async function getCompanyAccountState(userId: string): Promise<
  | { kind: "member"; name: string; billingMode: "CASH" | "MONTHLY" }
  | { kind: "pending"; name: string }
  | { kind: "none" }
> {
  const prisma = getPrisma();
  const [membership, user] = await Promise.all([
    prisma.companyMember.findFirst({
      where: { userId, company: { isActive: true } },
      select: { company: { select: { name: true, billingMode: true } } },
    }),
    prisma.user.findUnique({ where: { id: userId }, select: { phone: true } }),
  ]);
  if (membership) {
    return {
      kind: "member",
      name: membership.company.name,
      billingMode: membership.company.billingMode,
    };
  }
  const pending = user
    ? await prisma.company.findFirst({
        where: { isActive: false, contactPhone: user.phone },
        select: { name: true },
      })
    : null;
  if (pending) return { kind: "pending", name: pending.name };
  return { kind: "none" };
}
