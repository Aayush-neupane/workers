import "server-only";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { getEnv } from "@/lib/env";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { decryptString, encryptString, randomToken } from "@/lib/crypto";
import { normalizePhone } from "@/features/auth/phone";
import { verifyOtp } from "@/features/auth/otp";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

export type GoogleProfile = { sub: string; email: string; name: string };

function config() {
  const env = getEnv();
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
  if (!clientId || !clientSecret) {
    throw new AppError("INTERNAL", "Google sign-in is not set up yet.", 500);
  }
  return { clientId, clientSecret, authSecret: env.AUTH_SECRET };
}

/** The button hides itself when credentials are missing; phone fallback stays. */
export function googleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}

export function redirectUri(origin: string): string {
  return `${origin.replace(/\/$/, "")}/api/v1/auth/google/callback`;
}

/** Short-lived CSRF state, HttpOnly. The `next` path is validated on use. */
export function stateCookieOptions() {
  return {
    httpOnly: true as const,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 10 * 60,
  };
}

export function clearedStateCookieOptions() {
  return { ...stateCookieOptions(), maxAge: 0 };
}

export function pendingCookieOptions() {
  return {
    httpOnly: true as const,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 15 * 60,
  };
}

export function clearedPendingCookieOptions() {
  return { ...pendingCookieOptions(), maxAge: 0 };
}

export function newStateToken(): string {
  return randomToken(16);
}

export function buildAuthUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const params = new URLSearchParams({
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state: input.state,
    prompt: "select_account",
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

export async function exchangeCode(input: {
  code: string;
  redirectUri: string;
}): Promise<{ idToken: string }> {
  const { clientId, clientSecret } = config();
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: input.code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: input.redirectUri,
      grant_type: "authorization_code",
    }).toString(),
  });
  if (!response.ok) {
    throw new AppError("UNAUTHORIZED", "Google did not accept the sign-in. Try again.", 401);
  }
  const payload = (await response.json().catch(() => null)) as { id_token?: unknown } | null;
  if (!payload || typeof payload.id_token !== "string") {
    throw new AppError("UNAUTHORIZED", "Google did not accept the sign-in. Try again.", 401);
  }
  return { idToken: payload.id_token };
}

export async function verifyIdToken(idToken: string): Promise<GoogleProfile> {
  const { clientId } = config();
  // Bound the fetch: a hung Google endpoint must not hold a sign-in request.
  const jwks = createRemoteJWKSet(new URL(GOOGLE_JWKS_URL), { timeoutDuration: 10_000 });
  let verified;
  try {
    verified = await jwtVerify(idToken, jwks, { issuer: GOOGLE_ISSUERS, audience: clientId });
  } catch {
    throw new AppError("UNAUTHORIZED", "Google did not accept the sign-in. Try again.", 401);
  }
  const payload = verified.payload as Record<string, unknown>;
  const email = typeof payload.email === "string" ? payload.email.toLowerCase().trim() : "";
  const emailVerified = payload.email_verified === true;
  const name = typeof payload.name === "string" ? payload.name.slice(0, 80) : "";
  const sub = typeof payload.sub === "string" ? payload.sub : "";
  if (!email || !emailVerified || !sub) {
    throw new AppError("UNAUTHORIZED", "Google did not share a verified email. Try again.", 401);
  }
  return { sub, email, name };
}

/** Sealed one-time handoff between the OAuth callback and the phone step. */
export function sealPendingSignup(input: GoogleProfile): string {
  const secret = getEnv().AUTH_SECRET;
  if (!secret) throw new AppError("INTERNAL", "AUTH_SECRET is not configured.", 500);
  return encryptString(
    JSON.stringify({ ...input, exp: Date.now() + 15 * 60_000 }),
    secret,
  );
}

export function openPendingSignup(sealed: string): GoogleProfile {
  const secret = getEnv().AUTH_SECRET;
  if (!secret) throw new AppError("INTERNAL", "AUTH_SECRET is not configured.", 500);
  let parsed: (GoogleProfile & { exp?: unknown }) | null = null;
  try {
    parsed = JSON.parse(decryptString(sealed, secret)) as GoogleProfile & { exp?: unknown };
  } catch {
    parsed = null;
  }
  if (
    !parsed ||
    typeof parsed.email !== "string" ||
    typeof parsed.exp !== "number" ||
    parsed.exp <= Date.now()
  ) {
    throw new AppError("UNAUTHORIZED", "That Google sign-in expired. Start again.", 401);
  }
  return { sub: parsed.sub, email: parsed.email, name: parsed.name };
}

/**
 * A Google account is only linked after the phone owner proves control with an
 * OTP. The Google subject is the identity key; an email alone is never enough.
 */
export async function completeGoogleSignup(input: {
  google: GoogleProfile;
  phone: string;
  code: string;
  ip?: string | null;
}): Promise<{ userId: string }> {
  const phone = normalizePhone(input.phone);
  if (!phone) {
    throw new AppError("VALIDATION", "Enter a 10-digit Nepali mobile number.", 422, {
      phone: ["Enter a 10-digit Nepali mobile number."],
    });
  }

  const verified = await verifyOtp({ phone, code: input.code, ip: input.ip });
  if (!verified.ok) {
    const message =
      verified.code === "EXPIRED"
        ? "That code has expired. Request a new one."
        : verified.code === "TOO_MANY_ATTEMPTS"
          ? "Too many attempts. Request a new code."
          : verified.code === "RATE_LIMITED"
            ? "Too many attempts. Try again later."
            : "That code is not correct.";
    const rateLimited =
      verified.code === "RATE_LIMITED" || verified.code === "TOO_MANY_ATTEMPTS";
    throw new AppError(rateLimited ? "RATE_LIMITED" : "UNAUTHORIZED", message, rateLimited ? 429 : 401);
  }

  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { id: verified.userId },
    select: { id: true, isActive: true, googleSub: true, email: true, name: true },
  });
  if (!user || !user.isActive) {
    throw new AppError("FORBIDDEN", "That account is suspended.", 403);
  }
  if (user.googleSub && user.googleSub !== input.google.sub) {
    throw new AppError("CONFLICT", "That number is linked to another Google account.", 409);
  }

  const byEmail = await prisma.user.findFirst({
    where: { email: input.google.email, NOT: { id: user.id } },
    select: { id: true },
  });
  if (byEmail) {
    throw new AppError("CONFLICT", "That email is already in use by another account.", 409);
  }

  const emailMatches = !user.email || user.email === input.google.email;
  try {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        googleSub: input.google.sub,
        ...(user.email ? {} : { email: input.google.email }),
        ...(emailMatches ? { emailVerifiedAt: new Date() } : {}),
        ...(user.name ? {} : { name: input.google.name }),
      },
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      throw new AppError("CONFLICT", "That Google account is already linked.", 409);
    }
    throw error;
  }

  return { userId: user.id };
}
