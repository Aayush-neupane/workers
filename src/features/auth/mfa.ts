import "server-only";
import { constantTimeEqual, decryptString, encryptString, sha256Hex } from "@/lib/crypto";
import { getPrisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { generateTotpSecret, otpauthUri, verifyTotpStep } from "@/lib/totp";
import { verifyOtp } from "@/features/auth/otp";
import { isMfaLockedOut, MFA_FAILURE_RESET, nextMfaFailure } from "@/features/auth/mfa-lockout";
import { cookieSecure } from "@/features/auth/cookies";
import { requirePermission, type Actor } from "@/features/auth/session";

function secret(): string {
  return getEnv().AUTH_SECRET;
}

function secretKey(): string {
  return secret();
}

function lastStepOf(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

const MFA_TICKET_MS = 5 * 60_000;
const MFA_SETUP_MS = 15 * 60_000;
export const MFA_COOKIE = "__Host-sd_mfa_pending";

const MFA_AUDIT = {
  START: "MFA_SETUP_START",
  CONFIRM: "MFA_SETUP_CONFIRM",
  FAIL: "MFA_SETUP_FAIL",
} as const;

export function mfaCookieOptions() {
  return {
    httpOnly: true as const,
    secure: cookieSecure(),
    sameSite: "lax" as const,
    path: "/",
    maxAge: MFA_TICKET_MS / 1000,
  };
}

export function clearedMfaCookieOptions() {
  return { ...mfaCookieOptions(), maxAge: 0 };
}

export type MfaTicketBind = { ipHash?: string | null; userAgent?: string | null };

/** Short-lived proof that the first factor passed, bound to client IP + UA. */
export function sealMfaTicket(input: {
  userId: string;
  next?: string | null;
  ipHash?: string | null;
  userAgent?: string | null;
}): string {
  return encryptString(
    JSON.stringify({
      userId: input.userId,
      next: input.next ?? null,
      ipHash: input.ipHash ?? null,
      uaHash: input.userAgent ? sha256Hex(input.userAgent) : null,
      exp: Date.now() + MFA_TICKET_MS,
    }),
    secret(),
  );
}

export function openMfaTicket(
  sealed: string,
  bind?: MfaTicketBind,
): { userId: string; next: string | null } {
  type TicketPayload = {
    userId?: unknown;
    next?: unknown;
    ipHash?: unknown;
    uaHash?: unknown;
    exp?: unknown;
  };
  let parsed: TicketPayload | null = null;
  try {
    parsed = JSON.parse(decryptString(sealed, secret())) as TicketPayload;
  } catch {
    parsed = null;
  }
  if (
    !parsed ||
    typeof parsed.userId !== "string" ||
    typeof parsed.exp !== "number" ||
    parsed.exp <= Date.now()
  ) {
    throw new AppError("UNAUTHORIZED", "That sign-in step expired. Start again.", 401);
  }
  // When a bind is supplied (the verify routes), the ticket only works from
  // the same IP-hash + user-agent it was sealed for.
  if (bind) {
    const expectedIp = typeof parsed.ipHash === "string" ? parsed.ipHash : null;
    if (expectedIp !== null && !constantTimeEqual(expectedIp, bind.ipHash ?? "")) {
      throw new AppError("UNAUTHORIZED", "That sign-in step expired. Start again.", 401);
    }
    const expectedUa = typeof parsed.uaHash === "string" ? parsed.uaHash : null;
    const actualUa = bind.userAgent ? sha256Hex(bind.userAgent) : "";
    if (expectedUa !== null && !constantTimeEqual(expectedUa, actualUa)) {
      throw new AppError("UNAUTHORIZED", "That sign-in step expired. Start again.", 401);
    }
  }
  return {
    userId: parsed.userId,
    next: typeof parsed.next === "string" ? parsed.next : null,
  };
}

/** True once the user has confirmed a second factor. */
export async function mfaRequired(userId: string): Promise<boolean> {
  const user = await getPrisma().user.findUnique({
    where: { id: userId },
    select: { mfaEnabledAt: true },
  });
  return Boolean(user?.mfaEnabledAt);
}

/** Settings page state: has this admin finished TOTP setup? */
export async function isMfaEnabled(userId: string): Promise<boolean> {
  return mfaRequired(userId);
}

/**
 * Office gate for the setup routes: either office permission passes, and
 * MFA enrollment itself is allowed (allowNoMfa) — everywhere else office
 * accounts must already have MFA on.
 */
export async function requireOfficeForMfaSetup(request: Request): Promise<Actor> {
  try {
    return await requirePermission("support.view", request, { allowNoMfa: true });
  } catch (error) {
    if (error instanceof AppError && error.status === 403) {
      return await requirePermission("workers.verify", request, { allowNoMfa: true });
    }
    throw error;
  }
}

/** Best-effort failure audit for setup routes. Field names only, never codes. */
export async function auditMfaFailure(
  userId: string,
  stage: "setup_begin" | "setup_confirm",
): Promise<void> {
  try {
    await writeAudit(getPrisma(), {
      actorUserId: userId,
      action: MFA_AUDIT.FAIL,
      entityType: "User",
      entityId: userId,
      metadata: { stage, fields: ["mfaPendingSecret", "mfaPendingExpiresAt", "mfaSecret"] },
    });
  } catch {
    /* best-effort: never mask the original error */
  }
}

/**
 * Starts TOTP setup. The plain secret is returned once for the authenticator
 * app; only an encrypted copy lands in mfaPendingSecret (15 min), leaving any
 * already-enabled MFA untouched. Replacing an enabled MFA requires proof: a
 * current TOTP code or a fresh phone OTP.
 */
export async function beginMfaSetup(
  userId: string,
  opts?: {
    totpToken?: string | null;
    otpCode?: string | null;
    ip?: string | null;
    keepSessionId?: string | null;
  },
): Promise<{ secret: string; uri: string }> {
  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { phone: true, mfaSecret: true, mfaEnabledAt: true, mfaLastTotpStep: true },
  });
  if (!user) {
    throw new AppError("UNAUTHORIZED", "Sign in to continue.", 401);
  }

  const alreadyEnabled = Boolean(user.mfaSecret && user.mfaEnabledAt);
  let proofStep: number | null = null;

  if (alreadyEnabled) {
    let proved = false;
    if (opts?.totpToken && user.mfaSecret) {
      const step = verifyTotpStep(decryptString(user.mfaSecret, secretKey()), opts.totpToken);
      const last = lastStepOf(user.mfaLastTotpStep);
      if (step !== null && (last === null || step > last)) {
        proved = true;
        proofStep = step;
      }
    }
    if (!proved && opts?.otpCode) {
      const verified = await verifyOtp({
        phone: user.phone,
        code: opts.otpCode,
        purpose: "LOGIN",
        ip: opts.ip ?? null,
      });
      proved = verified.ok && verified.userId === userId;
    }
    if (!proved) {
      throw new AppError(
        "FORBIDDEN",
        "Confirm with your current authenticator code or a fresh code sent to your phone first.",
        403,
      );
    }
  }

  const plainSecret = generateTotpSecret();
  const encrypted = encryptString(plainSecret, secretKey());
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        mfaPendingSecret: encrypted,
        mfaPendingExpiresAt: new Date(now.getTime() + MFA_SETUP_MS),
        ...(proofStep !== null ? { mfaLastTotpStep: proofStep } : {}),
      },
    });
    if (alreadyEnabled) {
      // A replacement reset kills sessions minted before it started.
      await tx.session.updateMany({
        where: {
          userId,
          revokedAt: null,
          ...(opts?.keepSessionId ? { id: { not: opts.keepSessionId } } : {}),
        },
        data: { revokedAt: now },
      });
    }
    await writeAudit(tx, {
      actorUserId: userId,
      action: MFA_AUDIT.START,
      entityType: "User",
      entityId: userId,
      metadata: {
        outcome: alreadyEnabled ? "replace_begin" : "enroll_begin",
        fields: ["mfaPendingSecret", "mfaPendingExpiresAt"],
      },
    });
  });

  return {
    secret: plainSecret,
    uri: otpauthUri({ secret: plainSecret, account: `admin:${userId}`, issuer: "Sajilo DMK" }),
  };
}

function mfaLockedError(): AppError {
  return new AppError("RATE_LIMITED", "Too many attempts. Try again in 15 minutes.", 429);
}

/**
 * Atomically counts one failed MFA attempt (conditional on the counter value
 * just read, so a concurrent success/failure just retries against fresh
 * state). At 5 the lockout is set and the counter resets — see mfa-lockout.ts.
 * Runs outside any rolled-back transaction so the increment persists.
 */
async function recordMfaFailure(userId: string): Promise<void> {
  const prisma = getPrisma();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { mfaFailedAttempts: true, mfaLockoutUntil: true },
    });
    if (!user || isMfaLockedOut(user.mfaLockoutUntil)) return;
    const claimed = await prisma.user.updateMany({
      where: { id: userId, mfaFailedAttempts: user.mfaFailedAttempts },
      data: nextMfaFailure(user.mfaFailedAttempts),
    });
    if (claimed.count === 1) return;
  }
}

/**
 * Atomically swaps the pending secret in, clears the pending slot, records
 * the confirming TOTP step, revokes the user's other sessions, and audits
 * (field names only — no secret or code material).
 */
export async function confirmMfa(
  userId: string,
  token: string,
  opts?: { keepSessionId?: string | null },
): Promise<void> {
  const prisma = getPrisma();

  try {
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { mfaPendingSecret: true, mfaPendingExpiresAt: true, mfaLockoutUntil: true },
      });
      if (!user?.mfaPendingSecret) {
        throw new AppError("CONFLICT", "Start MFA setup first.", 409);
      }
      if (!user.mfaPendingExpiresAt || user.mfaPendingExpiresAt.getTime() <= Date.now()) {
        throw new AppError("CONFLICT", "That MFA setup expired. Start again.", 409);
      }
      if (isMfaLockedOut(user.mfaLockoutUntil)) {
        throw mfaLockedError();
      }

      const plain = decryptString(user.mfaPendingSecret, secretKey());
      const step = verifyTotpStep(plain, token);
      if (step === null) {
        throw new AppError("VALIDATION", "That code is not valid.", 422, {
          token: ["That code is not valid."],
        });
      }

      const now = new Date();
      await tx.user.update({
        where: { id: userId },
        data: {
          mfaSecret: user.mfaPendingSecret,
          mfaEnabledAt: now,
          mfaPendingSecret: null,
          mfaPendingExpiresAt: null,
          mfaLastTotpStep: step,
          ...MFA_FAILURE_RESET,
        },
      });
      await tx.session.updateMany({
        where: {
          userId,
          revokedAt: null,
          ...(opts?.keepSessionId ? { id: { not: opts.keepSessionId } } : {}),
        },
        data: { revokedAt: now },
      });
      await writeAudit(tx, {
        actorUserId: userId,
        action: MFA_AUDIT.CONFIRM,
        entityType: "User",
        entityId: userId,
        metadata: {
          outcome: "enrolled",
          fields: ["mfaSecret", "mfaEnabledAt", "mfaPendingSecret", "mfaLastTotpStep"],
        },
      });
    });
  } catch (error) {
    // The transaction rolled back, so count the bad code in its own write.
    if (error instanceof AppError && error.code === "VALIDATION") {
      await recordMfaFailure(userId);
    }
    throw error;
  }
}

/**
 * True when the office account has an enabled second factor and the token
 * matches a step newer than the last accepted one. The step is claimed with
 * a conditional update so a replayed code cannot pass twice.
 */
export async function verifyMfa(userId: string, token: string): Promise<boolean> {
  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      mfaSecret: true,
      mfaEnabledAt: true,
      mfaLastTotpStep: true,
      mfaLockoutUntil: true,
    },
  });

  if (user && isMfaLockedOut(user.mfaLockoutUntil)) {
    throw mfaLockedError();
  }
  if (!user?.mfaSecret || !user.mfaEnabledAt) return false;

  const step = verifyTotpStep(decryptString(user.mfaSecret, secretKey()), token);
  if (step === null) {
    await recordMfaFailure(userId);
    return false;
  }

  const last = lastStepOf(user.mfaLastTotpStep);
  if (last !== null && step <= last) {
    await recordMfaFailure(userId);
    return false;
  }

  // Claiming the step and clearing the failure counter/lockout atomically.
  const claimed = await prisma.user.updateMany({
    where: { id: userId, mfaLastTotpStep: last },
    data: { mfaLastTotpStep: step, ...MFA_FAILURE_RESET },
  });
  if (claimed.count !== 1) {
    await recordMfaFailure(userId);
    return false;
  }
  return true;
}
