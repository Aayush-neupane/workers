import "server-only";
import type { Role, SessionKind } from "@prisma/client";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { randomToken, sha256Hex } from "@/lib/crypto";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { getEnv } from "@/lib/env";
import { can, type Permission } from "@/features/admin/permissions";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const SESSION_COOKIE = "sd_session";
export const WEB_SESSION_DAYS = 30;
export const MOBILE_SESSION_DAYS = 30;
export const ACCESS_TOKEN_MINUTES = 15;

export type Actor = {
  userId: string;
  sessionId: string;
  roles: Role[];
  via: "cookie" | "bearer";
};

function authSecret(): Uint8Array {
  const secret = getEnv().AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new AppError("INTERNAL", "AUTH_SECRET is not configured.", 500);
  }
  return new TextEncoder().encode(secret);
}

export async function issueAccessToken(input: {
  userId: string;
  sessionId: string;
  roles: Role[];
}): Promise<string> {
  return new SignJWT({ sid: input.sessionId, roles: input.roles })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(input.userId)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_MINUTES}m`)
    .sign(authSecret());
}

async function readAccessToken(token: string): Promise<{ userId: string; sessionId: string } | null> {
  try {
    const { payload } = await jwtVerify(token, authSecret(), { algorithms: ["HS256"] });
    if (!payload.sub || typeof payload.sid !== "string") return null;
    return { userId: payload.sub, sessionId: payload.sid };
  } catch {
    return null;
  }
}

async function createSession(input: {
  userId: string;
  kind: SessionKind;
  days: number;
  userAgent: string | null;
  ipHash: string | null;
}): Promise<{ token: string; sessionId: string; expiresAt: Date }> {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + input.days * 24 * 60 * 60_000);

  const session = await getPrisma().session.create({
    data: {
      userId: input.userId,
      kind: input.kind,
      tokenHash: sha256Hex(token),
      expiresAt,
      userAgent: input.userAgent?.slice(0, 250) ?? null,
      ipHash: input.ipHash,
    },
    select: { id: true },
  });

  return { token, sessionId: session.id, expiresAt };
}

export function createWebSession(userId: string, meta: { userAgent?: string | null; ipHash?: string | null }) {
  return createSession({
    userId,
    kind: "WEB",
    days: WEB_SESSION_DAYS,
    userAgent: meta.userAgent ?? null,
    ipHash: meta.ipHash ?? null,
  });
}

export function createMobileSession(userId: string, meta: { userAgent?: string | null; ipHash?: string | null }) {
  return createSession({
    userId,
    kind: "MOBILE_REFRESH",
    days: MOBILE_SESSION_DAYS,
    userAgent: meta.userAgent ?? null,
    ipHash: meta.ipHash ?? null,
  });
}

async function loadActorFromSession(
  sessionId: string,
  via: Actor["via"],
): Promise<{ actor: Actor; refreshedExpiresAt: Date | null } | null> {
  const prisma = getPrisma();
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      userId: true,
      revokedAt: true,
      expiresAt: true,
      lastUsedAt: true,
      user: { select: { isActive: true, roles: { select: { role: true } } } },
    },
  });

  if (!session || session.revokedAt || !session.user.isActive) return null;
  if (session.expiresAt.getTime() <= Date.now()) return null;

  // Rolling expiry, refreshed at most once a day to avoid a write per request.
  let refreshedExpiresAt: Date | null = null;
  if (session.lastUsedAt.getTime() < Date.now() - 24 * 60 * 60_000) {
    refreshedExpiresAt = new Date(Date.now() + WEB_SESSION_DAYS * 24 * 60 * 60_000);
    await prisma.session.update({
      where: { id: session.id },
      data: {
        lastUsedAt: new Date(),
        expiresAt: refreshedExpiresAt,
      },
    });
  }

  return {
    actor: {
      userId: session.userId,
      sessionId: session.id,
      roles: session.user.roles.map((row) => row.role),
      via,
    },
    refreshedExpiresAt,
  };
}

/** Resolves a bearer token first, then the web cookie. */
export async function getActor(request?: Request): Promise<Actor | null> {
  if (request) {
    const header = request.headers.get("authorization");
    if (header?.startsWith("Bearer ")) {
      const parsed = await readAccessToken(header.slice(7));
      if (!parsed) return null;
      return (await loadActorFromSession(parsed.sessionId, "bearer"))?.actor ?? null;
    }
  }

  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await getPrisma().session.findUnique({
    where: { tokenHash: sha256Hex(token) },
    select: { id: true },
  });
  if (!session) return null;

  const loaded = await loadActorFromSession(session.id, "cookie");
  if (!loaded) return null;

  if (loaded.refreshedExpiresAt) {
    // The DB expiry moved a full window out; sync the cookie so the browser
    // keeps it too. Read-only in Server Components, mutable in Route
    // Handlers — the next API call syncs it when this render cannot.
    try {
      jar.set(SESSION_COOKIE, token, sessionCookieOptions(loaded.refreshedExpiresAt));
    } catch {
      /* read-only cookies: skip, the DB row is already extended */
    }
  }

  return loaded.actor;
}

export async function requireActor(request?: Request): Promise<Actor> {
  const actor = await getActor(request);
  if (!actor) throw new AppError("UNAUTHORIZED", "Sign in to continue.", 401);

  if (request) {
    const limited = limiter.check(
      `api:${actor.userId}`,
      LIMITS.generalApi.limit,
      LIMITS.generalApi.windowMs,
    );
    if (!limited.allowed) {
      throw new AppError("RATE_LIMITED", "Too many requests. Try again in a minute.", 429);
    }
  }

  return actor;
}

export async function requireRole(role: Role, request?: Request): Promise<Actor> {
  const actor = await requireActor(request);
  if (!actor.roles.includes(role) && !actor.roles.includes("SUPERADMIN")) {
    throw new AppError("FORBIDDEN", "You do not have access to this action.", 403);
  }
  return actor;
}

export async function requirePermission(permission: Permission, request?: Request): Promise<Actor> {
  const actor = await requireActor(request);
  if (!can(actor.roles, permission)) {
    throw new AppError("FORBIDDEN", "You do not have access to this action.", 403);
  }
  if (request) {
    const limited = limiter.check(
      `admin:${actor.userId}`,
      LIMITS.adminApi.limit,
      LIMITS.adminApi.windowMs,
    );
    if (!limited.allowed) {
      throw new AppError("RATE_LIMITED", "Too many office actions. Try again in a minute.", 429);
    }
  }
  return actor;
}

export async function revokeSession(sessionId: string): Promise<void> {
  await getPrisma().session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllSessions(userId: string): Promise<void> {
  await getPrisma().session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/**
 * Deletes expired OTP codes and sessions past their TTL plus a 7-day grace
 * window (keeps recent rows for reuse/theft forensics). Carries no money
 * state, so plain deletes are safe.
 *
 * Jobs routes are owned by another slice: wire this into a cron-owned
 * POST /api/v1/jobs/* route (e.g. bookings or outbox) so scripts/cron.sh
 * picks it up. Not called automatically yet.
 */
export async function pruneExpiredAuth(now = new Date()): Promise<{ otpCodes: number; sessions: number }> {
  const prisma = getPrisma();
  const graceAgo = new Date(now.getTime() - 7 * 24 * 60 * 60_000);
  const [otpCodes, sessions] = await Promise.all([
    prisma.otpCode.deleteMany({ where: { expiresAt: { lt: now } } }),
    prisma.session.deleteMany({ where: { expiresAt: { lt: graceAgo } } }),
  ]);
  return { otpCodes: otpCodes.count, sessions: sessions.count };
}

export function sessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true as const,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
  };
}

/**
 * Rotates a mobile refresh token. A revoked token that is presented again is
 * treated as theft: every session for that user is revoked.
 */
export async function rotateRefreshToken(
  refreshToken: string,
  meta: { userAgent?: string | null; ipHash?: string | null },
): Promise<{ userId: string; sessionId: string; refreshToken: string; expiresAt: Date; roles: Role[] }> {
  const prisma = getPrisma();
  const existing = await prisma.session.findUnique({
    where: { tokenHash: sha256Hex(refreshToken) },
    select: {
      id: true,
      userId: true,
      kind: true,
      revokedAt: true,
      expiresAt: true,
      user: { select: { isActive: true, roles: { select: { role: true } } } },
    },
  });

  if (!existing || existing.kind !== "MOBILE_REFRESH" || !existing.user.isActive) {
    throw new AppError("UNAUTHORIZED", "Session expired. Sign in again.", 401);
  }

  if (existing.revokedAt) {
    await revokeAllSessions(existing.userId);
    throw new AppError("UNAUTHORIZED", "Session expired. Sign in again.", 401);
  }

  if (existing.expiresAt.getTime() <= Date.now()) {
    throw new AppError("UNAUTHORIZED", "Session expired. Sign in again.", 401);
  }

  await revokeSession(existing.id);
  const rotated = await createMobileSession(existing.userId, meta);

  return {
    userId: existing.userId,
    sessionId: rotated.sessionId,
    refreshToken: rotated.token,
    expiresAt: rotated.expiresAt,
    roles: existing.user.roles.map((row) => row.role),
  };
}
