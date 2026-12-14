import { NextResponse } from "next/server";
import { otpVerifySchema } from "@/contracts/auth";
import { normalizePhone, verifyOtp } from "@/features/auth/otp";
import { getProfile } from "@/features/auth/profile";
import { mfaRequired, sealMfaTicket } from "@/features/auth/mfa";
import {
  ACCESS_TOKEN_MINUTES,
  createMobileSession,
  createWebSession,
  ipHashOf,
  issueAccessToken,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/features/auth/session";
import { assertSameOrigin, clientIp, fail, handleRouteError, ok, readJson, requestIdOf } from "@/lib/api";
import { isOfficeRoles, OFFICE_COOKIE, officeCookieOptions } from "@/features/auth/cookies";
import { createLogger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const body: unknown = await readJson(request);
    const parsed = otpVerifySchema.safeParse(body);

    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the code.", parsed.error.flatten().fieldErrors);
    }

    const phone = normalizePhone(parsed.data.phone);
    if (!phone) {
      return fail(422, "VALIDATION", "Enter a 10-digit Nepali mobile number.", {
        phone: ["Enter a 10-digit Nepali mobile number."],
      });
    }

    const ip = clientIp(request);
    const result = await verifyOtp({
      phone,
      code: parsed.data.code,
      purpose: parsed.data.purpose,
      intent: parsed.data.intent,
      ip,
    });

    if (!result.ok) {
      // The code was proven correct, so the Log in / Sign up outcome is safe
      // to name (the client switches mode and requests a fresh code).
      if (result.code === "ACCOUNT_EXISTS") {
        return fail(409, "ACCOUNT_EXISTS", "This number already has an account. Log in instead.");
      }
      if (result.code === "ACCOUNT_NOT_FOUND") {
        return fail(409, "ACCOUNT_NOT_FOUND", "No account found for this number. Sign up instead.");
      }
      // Uniform invalid-code answer: missing, expired, exhausted and wrong
      // codes are indistinguishable to the caller.
      if (result.code === "RATE_LIMITED") {
        return fail(429, "RATE_LIMITED", "Too many attempts. Try again later.");
      }
      return fail(401, "INVALID_CODE", "That code is not correct.");
    }

    const userAgent = request.headers.get("user-agent");

    // A confirmed second factor is required before any session is issued.
    // The ticket is bound to this IP-hash + user-agent.
    if (await mfaRequired(result.userId)) {
      return ok({
        mfaRequired: true,
        mfaTicket: sealMfaTicket({ userId: result.userId, ipHash: ipHashOf(ip), userAgent }),
      });
    }

    const meta = {
      userAgent,
      ipHash: ipHashOf(ip),
    };

    if (parsed.data.channel === "mobile") {
      const session = await createMobileSession(result.userId, meta);
      const profile = await getProfile(result.userId);
      const accessToken = await issueAccessToken({
        userId: result.userId,
        sessionId: session.sessionId,
        roles: profile.roles,
      });

      return ok({
        accessToken,
        refreshToken: session.token,
        expiresIn: ACCESS_TOKEN_MINUTES * 60,
        user: { id: profile.id, phone: profile.phone, name: profile.name, roles: profile.roles },
      });
    }

    const session = await createWebSession(result.userId, meta);
    const profile = await getProfile(result.userId);
    const response = ok({
      user: { id: profile.id, phone: profile.phone, name: profile.name, roles: profile.roles },
    });
    response.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
    if (isOfficeRoles(profile.roles)) {
      response.cookies.set(OFFICE_COOKIE, "1", officeCookieOptions(session.expiresAt));
    } else {
      response.cookies.set(OFFICE_COOKIE, "", { ...officeCookieOptions(session.expiresAt), maxAge: 0 });
    }

    createLogger(requestIdOf(request)).info("otp.verified", { route: "/api/v1/auth/otp/verify" });
    return response;
  } catch (error) {
    return handleRouteError(error, request);
  }
}

export async function GET() {
  return NextResponse.json(
    { error: { code: "METHOD_NOT_ALLOWED", message: "Use POST." } },
    { status: 405 },
  );
}
