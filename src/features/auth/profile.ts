import "server-only";
import type { Role } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { getEmailDriver } from "@/lib/email";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import {
  createEmailVerifyToken,
  emailVerifyPath,
  hashEmailVerifyToken,
  isEmailVerifyTokenCurrent,
} from "@/features/auth/email-verify";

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

  // One uniform conflict for an email held by another account, whether the
  // pre-check or a unique-constraint race finds it — no distinguishing oracle.
  const emailTaken = () =>
    new AppError("CONFLICT", "That email is already in use.", 409, {
      email: ["That email is already in use."],
    });

  if (email) {
    const taken = await prisma.user.findFirst({
      where: { email, NOT: { id: userId } },
      select: { id: true },
    });
    if (taken) throw emailTaken();
  }

  // A new address gets a 30-minute verification token (only its hash is
  // stored). Generated before the write so a P2002 race discards it unsent.
  const verification = emailChanged && email ? createEmailVerifyToken() : null;

  try {
    await prisma.user.update({
      where: { id: userId },
      data: {
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(email !== undefined ? { email } : {}),
        // A changed, self-entered email is never proof of identity.
        ...(emailChanged
          ? {
              emailVerifiedAt: null,
              emailVerifyTokenHash: verification?.tokenHash ?? null,
              emailVerifyExpiresAt: verification?.expiresAt ?? null,
            }
          : {}),
      },
    });
  } catch (error) {
    if (
      emailChanged &&
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw emailTaken();
    }
    throw error;
  }

  if (verification && email) {
    // Best-effort send after the committed change; the response stays the
    // same generic success either way. Never log the address or token (the
    // console email driver logs only a masked recipient + subject).
    try {
      const origin = getEnv().APP_ORIGIN.replace(/\/+$/, "");
      await getEmailDriver().send({
        to: email,
        subject: "Verify your email",
        text:
          `Confirm this email for your Sajilo DMK account: ${origin}${emailVerifyPath(verification.token)}\n` +
          "This link expires in 30 minutes.",
      });
    } catch {
      /* the pending token stays valid for its 30 minutes; a later change re-sends */
    }
  }

  return getProfile(userId);
}

/** Single-use claim: a valid, unexpired token marks the email verified. */
export async function verifyEmailToken(token: string): Promise<boolean> {
  if (!token) return false;
  const prisma = getPrisma();
  const tokenHash = hashEmailVerifyToken(token);
  const user = await prisma.user.findFirst({
    where: { emailVerifyTokenHash: tokenHash },
    select: { id: true, emailVerifyTokenHash: true, emailVerifyExpiresAt: true },
  });
  if (
    !user ||
    !isEmailVerifyTokenCurrent({
      token,
      storedHash: user.emailVerifyTokenHash,
      expiresAt: user.emailVerifyExpiresAt,
    })
  ) {
    return false;
  }
  const claimed = await prisma.user.updateMany({
    where: { id: user.id, emailVerifyTokenHash: tokenHash },
    data: {
      emailVerifiedAt: new Date(),
      emailVerifyTokenHash: null,
      emailVerifyExpiresAt: null,
    },
  });
  return claimed.count === 1;
}

export async function recordConsent(input: {
  userId: string;
  kind: "TERMS" | "PRIVACY" | "MARKETING";
  version: string;
  granted: boolean;
  ipHash?: string | null;
}): Promise<void> {
  // Semantics: `granted` is the current state; `grantedAt` is the non-nullable
  // last-grant time. A revocation upserts granted=false and leaves grantedAt
  // intact (there is no revokedAt column); a revocation row created outright
  // takes the schema default for grantedAt. A grant refreshes grantedAt=now.
  const now = new Date();
  await getPrisma().consentRecord.upsert({
    where: {
      userId_kind_version: { userId: input.userId, kind: input.kind, version: input.version },
    },
    update: input.granted
      ? { granted: true, grantedAt: now, ipHash: input.ipHash ?? null }
      : { granted: false, ipHash: input.ipHash ?? null },
    create: {
      userId: input.userId,
      kind: input.kind,
      version: input.version,
      granted: input.granted,
      ...(input.granted ? { grantedAt: now } : {}),
      ipHash: input.ipHash ?? null,
    },
  });
}
