import { PrismaClient } from "@prisma/client";
import { seedCategories, seedServices } from "./seed-data/catalog.ts";

/**
 * M1 seed: platform settings plus the Damak catalog.
 * Every row here is demo content; reviews and workers arrive with real jobs.
 */
const prisma = new PrismaClient();

const settings = [
  { key: "city", value: { slug: "damak", name: "Damak", wards: 10 } },
  { key: "service_area", value: { wards: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] } },
  { key: "commission_bps", value: 1500 },
  { key: "quote_threshold_paisa", value: 500000 },
  {
    key: "feature_flags",
    value: {
      quotes: false,
      rewards: false,
      assistant: false,
      online_payments: false,
      push: false,
    },
  },
];

async function main() {
  for (const setting of settings) {
    await prisma.setting.upsert({
      where: { key: setting.key },
      update: { value: setting.value },
      create: setting,
    });
  }

  for (const category of seedCategories) {
    await prisma.category.upsert({
      where: { slug: category.slug },
      update: {
        name: category.name,
        nameNe: category.nameNe,
        summary: category.summary,
        sortOrder: category.sortOrder,
        isActive: true,
      },
      create: {
        slug: category.slug,
        name: category.name,
        nameNe: category.nameNe,
        summary: category.summary,
        sortOrder: category.sortOrder,
      },
    });
  }

  const categories = await prisma.category.findMany({ select: { id: true, slug: true } });
  const categoryIdBySlug = new Map(categories.map((row) => [row.slug, row.id]));

  for (const service of seedServices) {
    const categoryId = categoryIdBySlug.get(service.category);
    if (!categoryId) {
      throw new Error(`Seed service ${service.slug} references unknown category ${service.category}`);
    }

    await prisma.service.upsert({
      where: { slug: service.slug },
      update: {
        categoryId,
        name: service.name,
        nameNe: service.nameNe,
        summary: service.summary,
        description: service.description,
        pricingModel: service.pricingModel,
        basePricePaisa: service.basePricePaisa,
        durationMinutes: service.durationMinutes,
        inclusions: service.inclusions,
        exclusions: service.exclusions,
        requiredItems: service.requiredItems,
        sortOrder: service.sortOrder,
        isActive: true,
      },
      create: {
        slug: service.slug,
        categoryId,
        name: service.name,
        nameNe: service.nameNe,
        summary: service.summary,
        description: service.description,
        pricingModel: service.pricingModel,
        basePricePaisa: service.basePricePaisa,
        durationMinutes: service.durationMinutes,
        inclusions: service.inclusions,
        exclusions: service.exclusions,
        requiredItems: service.requiredItems,
        sortOrder: service.sortOrder,
      },
    });
  }

  process.stdout.write(
    `Seeded ${settings.length} settings, ${seedCategories.length} categories, ${seedServices.length} services.\n`,
  );
}

main()
  .catch((error: unknown) => {
    process.stderr.write(`${String(error)}\n`);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
