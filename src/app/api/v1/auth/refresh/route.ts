import { z } from "zod";
import { ACCESS_TOKEN_MINUTES, ipHashOf, issueAccessToken, rotateRefreshToken } from "@/features/auth/session";
import { assertSameOrigin, clientIp, fail, handleRouteError, ok, readJson } from "@/lib/api";
import { limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ refreshToken: z.string().min(20).max(200) });

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const parsed = bodySchema.safeParse(await readJson(request));

    if (!parsed.success) {
      return fail(422, "VALIDATION", "A refresh token is required.");
    }

    const ip = clientIp(request);
    const ipHash = ipHashOf(ip);
    // Throttle refresh attempts (incl. replay probes) before any DB work on
    // the token. Unknown clients share one bucket, never a free pass.
    const limited = limiter.check(`refresh:${ipHash ?? "unknown"}`, 10, 60_000);
    if (!limited.allowed) {
      return fail(429, "RATE_LIMITED", "Too many attempts. Try again in a minute.");
    }

    const rotated = await rotateRefreshToken(parsed.data.refreshToken, {
      userAgent: request.headers.get("user-agent"),
      ipHash,
    });

    const accessToken = await issueAccessToken({
      userId: rotated.userId,
      sessionId: rotated.sessionId,
      roles: rotated.roles,
    });

    return ok({
      accessToken,
      refreshToken: rotated.refreshToken,
      expiresIn: ACCESS_TOKEN_MINUTES * 60,
    });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
