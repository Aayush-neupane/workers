import { NextResponse } from "next/server";
import { categorySchema } from "@/contracts/catalog";
import { listCategories } from "@/features/catalog/catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  const categories = await listCategories();

  return NextResponse.json(
    { data: categories.map((category) => categorySchema.parse(category)) },
    { headers: { "cache-control": "s-maxage=60, stale-while-revalidate=300" } },
  );
}
