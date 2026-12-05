import { NextResponse } from "next/server";
import { otpVerifySchema } from "@/contracts/auth";
import { normalizePhone, verifyOtp } from "@/features/auth/otp";
import { getProfile } from "@/features/auth/profile";
import { mfaRequired, sealMfaTicket } from "@/features/auth/mfa";
import {
  ACCESS_TOKEN_MINUTES,
  createMobileSession,
  createWebSession,
  issueAccessToken,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/features/auth/session";
import { assertSameOrigin, clientIp, fail, handleRouteError, ok, readJson, requestIdOf } from "@/lib/api";
import { isOfficeRoles, OFFICE_COOKIE, officeCookieOptions } from "@/features/auth/cookies";
import { sha256Hex } from "@/lib/crypto";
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
    const result = await verifyOtp({ phone, code: parsed.data.code, ip });

    if (!result.ok) {
      const message =
        result.code === "EXPIRED"
          ? "That code has expired. Request a new one."
          : result.code === "TOO_MANY_ATTEMPTS"
            ? "Too many attempts. Request a new code."
            : result.code === "RATE_LIMITED"
              ? "Too many attempts. Try again later."
              : "That code is not correct.";

      const status = result.code === "RATE_LIMITED" || result.code === "TOO_MANY_ATTEMPTS" ? 429 : 401;
      return fail(status, result.code, message);
    }

    // A confirmed second factor is required before any session is issued.
    if (await mfaRequired(result.userId)) {
      return ok({ mfaRequired: true, mfaTicket: sealMfaTicket({ userId: result.userId }) });
    }

    const meta = {
      userAgent: request.headers.get("user-agent"),
      ipHash: ip ? sha256Hex(ip) : null,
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
