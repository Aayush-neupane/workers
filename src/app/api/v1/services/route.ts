import { NextResponse } from "next/server";
import { serviceListResponseSchema, serviceQuerySchema } from "@/contracts/catalog";
import { searchServices } from "@/features/catalog/catalog";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = serviceQuerySchema.safeParse({
    q: url.searchParams.get("q") ?? undefined,
    category: url.searchParams.get("category") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_QUERY",
          message: "That search could not be read.",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  const services = await searchServices({
    query: parsed.data.q,
    categorySlug: parsed.data.category,
    limit: parsed.data.limit,
  });

  const body = serviceListResponseSchema.parse({ data: services });

  return NextResponse.json(body, {
    headers: { "cache-control": "s-maxage=60, stale-while-revalidate=300" },
  });
}
