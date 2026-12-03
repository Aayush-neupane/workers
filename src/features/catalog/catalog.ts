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
export async function searchServices(input: {
  query?: string;
  categorySlug?: string;
  limit?: number;
}): Promise<CatalogService[]> {
  const query = input.query?.trim() ?? "";
  const limit = Math.min(input.limit ?? CATALOG_PAGE_SIZE, 50);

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
