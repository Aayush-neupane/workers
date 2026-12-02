import { NextResponse } from "next/server";
import { serviceSummarySchema } from "@/contracts/catalog";
import { getServiceBySlug } from "@/features/catalog/catalog";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const service = await getServiceBySlug(slug);

  if (!service) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "That service does not exist." } },
      { status: 404 },
    );
  }

  return NextResponse.json(
    { data: serviceSummarySchema.parse(service) },
    { headers: { "cache-control": "s-maxage=60, stale-while-revalidate=300" } },
  );
}
