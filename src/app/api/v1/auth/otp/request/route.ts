import { NextResponse } from "next/server";
import { otpRequestSchema } from "@/contracts/auth";
import { normalizePhone, requestOtp } from "@/features/auth/otp";
import { assertSameOrigin, clientIp, fail, handleRouteError, readJson, requestIdOf } from "@/lib/api";
import { createLogger } from "@/lib/logger";

export const dynamic = "force-dynamic";

const NEUTRAL = "If this number can sign in, a code has been sent.";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const body: unknown = await readJson(request);
    const parsed = otpRequestSchema.safeParse(body);

    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the phone number.", parsed.error.flatten().fieldErrors);
    }

    const phone = normalizePhone(parsed.data.phone);
    if (!phone) {
      return fail(422, "VALIDATION", "Enter a 10-digit Nepali mobile number.", {
        phone: ["Enter a 10-digit Nepali mobile number."],
      });
    }

    const result = await requestOtp({ phone, purpose: parsed.data.purpose, ip: clientIp(request) });

    if (!result.ok && result.code === "SEND_FAILED") {
      return NextResponse.json(
        { error: { code: "SEND_FAILED", message: "Could not send the code. Try again shortly." } },
        {
          status: 503,
          headers: {
            "cache-control": "no-store",
            "retry-after": String(Math.ceil(result.retryAfterMs / 1000)),
          },
        },
      );
    }

    if (!result.ok) {
      return NextResponse.json(
        { error: { code: "RATE_LIMITED", message: "Too many codes. Try again shortly." } },
        {
          status: 429,
          headers: {
            "cache-control": "no-store",
            "retry-after": String(Math.ceil(result.retryAfterMs / 1000)),
          },
        },
      );
    }

    createLogger(requestIdOf(request)).info("otp.requested", { route: "/api/v1/auth/otp/request" });

    // Always the same response: no account enumeration.
    return NextResponse.json({ data: { message: NEUTRAL } }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
