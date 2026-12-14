import { NextResponse } from "next/server";
import { serviceListResponseSchema, serviceQuerySchema } from "@/contracts/catalog";
import { searchServices } from "@/features/catalog/catalog";
import { clientIp, handleRouteError } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const ip = clientIp(request) ?? "unknown";
    if (!limiter.check(`catalog:${ip}`, LIMITS.generalApi.limit, LIMITS.generalApi.windowMs).allowed) {
      throw new AppError("RATE_LIMITED", "Too many searches. Try again in a minute.", 429);
    }
    const url = new URL(request.url);
    const parsed = serviceQuerySchema.safeParse({
      q: url.searchParams.get("q") ?? undefined,
      category: url.searchParams.get("category") ?? undefined,
      limit: url.searchParams.get("limit") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "INVALID_QUERY", message: "That search could not be read.", fieldErrors: parsed.error.flatten().fieldErrors } },
        { status: 400 },
      );
    }
    // Leading-wildcard ILIKE is expensive: require a real term (trigram index is schema-agent work).
    const q = parsed.data.q?.trim() ?? "";
    if (q.length > 0 && q.length < 2) {
      return NextResponse.json(
        { error: { code: "VALIDATION", message: "Type at least 2 characters to search." } },
        { status: 422 },
      );
    }
    const services = await searchServices({ query: q || undefined, categorySlug: parsed.data.category, limit: parsed.data.limit });
    const body = serviceListResponseSchema.parse({ data: services });
    return NextResponse.json(body, { headers: { "cache-control": "s-maxage=60, stale-while-revalidate=300" } });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
