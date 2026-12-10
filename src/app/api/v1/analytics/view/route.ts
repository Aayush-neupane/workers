import { z } from "zod";
import { recordServiceView } from "@/features/analytics/analytics";
import { getPrisma } from "@/lib/db";
import {
  assertSameOrigin,
  clientIp,
  fail,
  handleRouteError,
  ok,
  readJson,
} from "@/lib/api";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const schema = z.object({ slug: z.string().trim().min(2).max(80) });

/** Anonymous view counter. Stores no cookie, user or IP. */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ip = clientIp(request) ?? "unknown";
    if (!limiter.check(`analytics:${ip}`, LIMITS.generalApi.limit, LIMITS.generalApi.windowMs).allowed) {
      return fail(429, "RATE_LIMITED", "Too many requests.");
    }
    const parsed = schema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Unknown service.");
    }
    const service = await getPrisma().service.findFirst({
      where: { slug: parsed.data.slug, isActive: true },
      select: { id: true },
    });
    if (!service) return ok({ recorded: false });
    await recordServiceView(service.id);
    return ok({ recorded: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
