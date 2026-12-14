import "server-only";
import type { Prisma } from "@prisma/client";
import { getPrisma } from "@/lib/db";

export const CATALOG_PAGE_SIZE = 24;

export type CatalogCategory = {
  slug: string;
  name: string;
  nameNe: string | null;
  summary: string;
};

export type CatalogService = {
  id: string;
  slug: string;
  name: string;
  nameNe: string | null;
  summary: string;
  description: string;
  pricingModel: "FIXED" | "STARTING" | "HOURLY" | "INSPECTION_QUOTE" | "CUSTOM_QUOTE";
  basePricePaisa: number;
  durationMinutes: number;
  inclusions: string[];
  exclusions: string[];
  requiredItems: string[];
  category: CatalogCategory;
};

const serviceSelect = {
  id: true,
  slug: true,
  name: true,
  nameNe: true,
  summary: true,
  description: true,
  pricingModel: true,
  basePricePaisa: true,
  durationMinutes: true,
  inclusions: true,
  exclusions: true,
  requiredItems: true,
  category: {
    select: { slug: true, name: true, nameNe: true, summary: true },
  },
} satisfies Prisma.ServiceSelect;

const listSelect = {
  id: true,
  slug: true,
  name: true,
  nameNe: true,
  summary: true,
  description: true,
  pricingModel: true,
  basePricePaisa: true,
  durationMinutes: true,
  inclusions: true,
  exclusions: true,
  requiredItems: true,
  category: {
    select: { slug: true, name: true, nameNe: true, summary: true },
  },
} satisfies Prisma.ServiceSelect;

export async function listCategories(): Promise<CatalogCategory[]> {
  return getPrisma().category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { slug: true, name: true, nameNe: true, summary: true },
  });
}

/** Active service count per category slug, for the home category cards. */
export async function countActiveServicesByCategory(): Promise<Record<string, number>> {
  const rows = await getPrisma().category.findMany({
    where: { isActive: true },
    select: {
      slug: true,
      _count: { select: { services: { where: { isActive: true } } } },
    },
  });

  return Object.fromEntries(rows.map((row) => [row.slug, row._count.services]));
}

export async function getCategoryBySlug(slug: string): Promise<CatalogCategory | null> {
  return getPrisma().category.findFirst({
    where: { slug, isActive: true },
    select: { slug: true, name: true, nameNe: true, summary: true },
  });
}

/**
 * Postgres ILIKE search across service name, summary, category name and
 * Nepali name. An empty query returns the ordered catalog.
 */
/** Actual active-catalog price band for JSON-LD; null when the catalog is empty. */
export async function getCatalogPriceBand(): Promise<{ minPaisa: number; maxPaisa: number } | null> {
  const agg = await getPrisma().service.aggregate({
    where: { isActive: true },
    _min: { basePricePaisa: true },
    _max: { basePricePaisa: true },
  });
  const minPaisa = agg._min.basePricePaisa;
  const maxPaisa = agg._max.basePricePaisa;
  return minPaisa === null || maxPaisa === null ? null : { minPaisa, maxPaisa };
}

export async function searchServices(input: {
  query?: string;
  categorySlug?: string;
  limit?: number;
  offset?: number;
}): Promise<CatalogService[]> {
  // Normalized cache/search key: case and outer whitespace never change results.
  // NOTE: leading-wildcard ILIKE still needs a trigram index (schema agent) —
  // routes constrain this with min-length + IP limiter meanwhile.
  const query = input.query?.trim().toLowerCase() ?? "";
  const limit = Math.min(input.limit ?? CATALOG_PAGE_SIZE, 50);
  const offset = Math.max(0, Math.floor(input.offset ?? 0));

  const where: Prisma.ServiceWhereInput = { isActive: true };

  if (input.categorySlug) {
    where.category = { slug: input.categorySlug, isActive: true };
  }

  if (query.length > 0) {
    where.OR = [
      { name: { contains: query, mode: "insensitive" } },
      { nameNe: { contains: query, mode: "insensitive" } },
      { summary: { contains: query, mode: "insensitive" } },
      { category: { name: { contains: query, mode: "insensitive" } } },
    ];
  }

  return getPrisma().service.findMany({
    where,
    orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    take: limit,
    skip: offset,
    select: listSelect,
  });
}

export async function getServiceBySlug(slug: string): Promise<CatalogService | null> {
  return getPrisma().service.findFirst({
    where: { slug, isActive: true },
    select: serviceSelect,
  });
}

export async function listServicesByCategory(categorySlug: string): Promise<CatalogService[]> {
  return searchServices({ categorySlug });
}

/** Slug and name only, for admin pickers. */
export async function listServicesForPicker(): Promise<{ slug: string; name: string }[]> {
  return getPrisma().service.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { slug: true, name: true },
  });
}
