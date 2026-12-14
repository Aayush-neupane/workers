import { NextResponse } from "next/server";
import { categorySchema } from "@/contracts/catalog";
import { listCategories } from "@/features/catalog/catalog";
import { clientIp, handleRouteError } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const ip = clientIp(request) ?? "unknown";
    if (!limiter.check(`catalog:${ip}`, LIMITS.generalApi.limit, LIMITS.generalApi.windowMs).allowed) {
      throw new AppError("RATE_LIMITED", "Too many requests. Try again in a minute.", 429);
    }
    const categories = await listCategories();
    return NextResponse.json(
      { data: categories.map((category) => categorySchema.parse(category)) },
      { headers: { "cache-control": "s-maxage=60, stale-while-revalidate=300" } },
    );
  } catch (error) {
    return handleRouteError(error, request);
  }
}
