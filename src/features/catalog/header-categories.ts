import "server-only";
import { listCategories, type CatalogCategory } from "@/features/catalog/catalog";

/**
 * The header renders on every public page. Caching the six category rows for
 * five minutes keeps that menu from adding a database round-trip to every
 * request while still picking up catalog edits quickly.
 *
 * shortcut: process-local 5-minute TTL; use a tagged cache if catalog edits
 * must appear in the header instantly across instances.
 */
let cache: { data: CatalogCategory[]; expiresAt: number } | null = null;

export async function getHeaderCategories(): Promise<CatalogCategory[]> {
  if (cache && cache.expiresAt > Date.now()) return cache.data;

  const data = await listCategories();
  cache = { data, expiresAt: Date.now() + 5 * 60 * 1000 };
  return data;
}
