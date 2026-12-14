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
import { sha256Hex } from "@/lib/crypto";
import { nepalDateKey } from "@/lib/time";

// In-memory anonymous dedupe: one count per client-hash + service + day.
// BLOCKED (schema): durable dedupe needs an analytics_dedupe table
// (clientHash, serviceId, day) unique — this Map resets on restart.
const seenViews = new Map<string, number>();
const VIEW_TTL_MS = 24 * 60 * 60_000;
const VIEW_MAP_MAX = 5_000;

function alreadyCounted(key: string): boolean {
  const now = Date.now();
  const hit = seenViews.get(key);
  if (hit && hit > now) return true;
  seenViews.set(key, now + VIEW_TTL_MS);
  if (seenViews.size > VIEW_MAP_MAX) {
    for (const [k, exp] of seenViews) if (exp <= now) seenViews.delete(k);
    if (seenViews.size > VIEW_MAP_MAX) {
      const oldest = seenViews.keys().next().value;
      if (oldest) seenViews.delete(oldest);
    }
  }
  return false;
}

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
    const dedupeKey = `${sha256Hex(ip)}:${service.id}:${nepalDateKey(new Date())}`;
    if (alreadyCounted(dedupeKey)) return ok({ recorded: false });
    await recordServiceView(service.id);
    return ok({ recorded: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
