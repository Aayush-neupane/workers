import { z } from "zod";
import { getActor } from "@/features/auth/session";
import { askAssistant } from "@/features/assistant/assistant";
import { getAdminSettings } from "@/features/admin/settings";
import { clientIp, fail, handleRouteError, ok, readJson, assertSameOrigin } from "@/lib/api";
import { sha256Hex } from "@/lib/crypto";
import { AppError } from "@/lib/errors";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const schema = z.object({
  message: z.string().trim().min(2, "Ask a question.").max(400),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const settings = await getAdminSettings();
    if (!settings.featureFlags.assistant) {
      throw new AppError("CONFLICT", "The helper is not available yet.", 503);
    }

    const actor = await getActor(request);
    const key = actor ? `assistant:${actor.userId}` : `assistant:${sha256Hex(clientIp(request) ?? "unknown")}`;
    const limited = limiter.check(key, LIMITS.generalApi.limit, LIMITS.generalApi.windowMs);
    if (!limited.allowed) {
      throw new AppError("RATE_LIMITED", "Too many questions. Try again in a minute.", 429);
    }

    const parsed = schema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Ask a question.", parsed.error.flatten().fieldErrors);
    }

    const answer = await askAssistant({
      userId: actor?.userId ?? null,
      roles: actor?.roles ?? [],
      message: parsed.data.message,
    });
    return ok(answer);
  } catch (error) {
    return handleRouteError(error, request);
  }
}
