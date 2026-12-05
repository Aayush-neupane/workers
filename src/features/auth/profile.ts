import "server-only";
import type { Role } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";

export type Profile = {
  id: string;
  phone: string;
  name: string;
  email: string | null;
  phoneVerifiedAt: string | null;
  roles: Role[];
};

export async function getProfile(userId: string): Promise<Profile> {
  const user = await getPrisma().user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      phone: true,
      name: true,
      email: true,
      phoneVerifiedAt: true,
      isActive: true,
      roles: { select: { role: true } },
    },
  });

  if (!user || !user.isActive) {
    throw new AppError("UNAUTHORIZED", "Sign in to continue.", 401);
  }

  return {
    id: user.id,
    phone: user.phone,
    name: user.name,
    email: user.email,
    phoneVerifiedAt: user.phoneVerifiedAt?.toISOString() ?? null,
    roles: user.roles.map((row) => row.role),
  };
}

export async function updateProfile(
  userId: string,
  patch: { name?: string; email?: string },
): Promise<Profile> {
  const prisma = getPrisma();
  const email = patch.email?.trim().toLowerCase();
  const current = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });
  const emailChanged = email !== undefined && email !== current?.email;

  if (email) {
    const taken = await prisma.user.findFirst({
      where: { email, NOT: { id: userId } },
      select: { id: true },
    });
    if (taken) {
      throw new AppError("CONFLICT", "That email is already in use.", 409, {
        email: ["That email is already in use."],
      });
    }
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(email !== undefined ? { email } : {}),
      // A changed, self-entered email is never proof of identity.
      ...(emailChanged ? { emailVerifiedAt: null } : {}),
    },
  });

  return getProfile(userId);
}

export async function recordConsent(input: {
  userId: string;
  kind: "TERMS" | "PRIVACY" | "MARKETING";
  version: string;
  granted: boolean;
  ipHash?: string | null;
}): Promise<void> {
  if (!input.granted) return;

  await getPrisma().consentRecord.upsert({
    where: {
      userId_kind_version: { userId: input.userId, kind: input.kind, version: input.version },
    },
    update: {},
    create: {
      userId: input.userId,
      kind: input.kind,
      version: input.version,
      ipHash: input.ipHash ?? null,
    },
  });
}
