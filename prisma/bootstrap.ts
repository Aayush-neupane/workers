import { PrismaClient } from "@prisma/client";
import { seedCategories, seedServices } from "./seed-data/catalog.ts";

/**
 * Production bootstrap: seeds the real service catalog, settings and ONE office
 * admin account (ADMIN_PHONE / ADMIN_NAME). No demo pros, customers, bookings
 * or reviews. Create-only upserts, so it is safe to re-run.
 */
const rawPhone = process.env.ADMIN_PHONE?.trim() ?? "";
const phoneDigits = rawPhone.replace(/\D/g, "");
const adminPhone =
  phoneDigits.length === 13 && phoneDigits.startsWith("977")
    ? phoneDigits.slice(3)
    : phoneDigits;
if (!/^98\d{8}$/.test(adminPhone)) {
  process.stderr.write("Refusing to bootstrap: set ADMIN_PHONE to a 10-digit Nepali mobile (98XXXXXXXX).\n");
  process.exit(1);
}
const adminName = process.env.ADMIN_NAME?.trim() || "Sajilo Office";

const prisma = new PrismaClient();

const settings = [
  { key: "city", value: { slug: "damak", name: "Damak", wards: 10 } },
  { key: "service_area", value: { wards: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] } },
  { key: "commission_bps", value: 1500 },
  { key: "quote_threshold_paisa", value: 500000 },
  {
    key: "feature_flags",
    value: {
      quotes: true,
      rewards: true,
      assistant: true,
      online_payments: false,
      push: true,
    },
  },
];

async function main() {
  await prisma.$transaction(async (tx) => {
    for (const setting of settings) {
      await tx.setting.upsert({
        where: { key: setting.key },
        update: {},
        create: setting,
      });
    }

    for (const category of seedCategories) {
      await tx.category.upsert({
        where: { slug: category.slug },
        update: {},
        create: {
          slug: category.slug,
          name: category.name,
          nameNe: category.nameNe,
          summary: category.summary,
          summaryNe: category.summaryNe,
          sortOrder: category.sortOrder,
        },
      });
    }

    const categories = await tx.category.findMany({ select: { id: true, slug: true } });
    const categoryIdBySlug = new Map(categories.map((row) => [row.slug, row.id]));

    for (const service of seedServices) {
      const categoryId = categoryIdBySlug.get(service.category);
      if (!categoryId) {
        throw new Error(`Service ${service.slug} references unknown category ${service.category}`);
      }
      await tx.service.upsert({
        where: { slug: service.slug },
        update: {},
        create: {
          slug: service.slug,
          categoryId,
          name: service.name,
          nameNe: service.nameNe,
          summary: service.summary,
          summaryNe: service.summaryNe,
          description: service.description,
          descriptionNe: service.descriptionNe,
          pricingModel: service.pricingModel,
          basePricePaisa: service.basePricePaisa,
          durationMinutes: service.durationMinutes,
          inclusions: service.inclusions,
          exclusions: service.exclusions,
          requiredItems: service.requiredItems,
          inclusionsNe: service.inclusionsNe ?? [],
          exclusionsNe: service.exclusionsNe ?? [],
          requiredItemsNe: service.requiredItemsNe ?? [],
          sortOrder: service.sortOrder,
        },
      });
    }

    const admin = await tx.user.upsert({
      where: { phone: adminPhone },
      update: {},
      create: { phone: adminPhone, name: adminName, phoneVerifiedAt: new Date() },
    });
    await tx.userRole.upsert({
      where: { userId_role: { userId: admin.id, role: "ADMIN" } },
      update: {},
      create: { userId: admin.id, role: "ADMIN" },
    });
  });

  process.stdout.write(
    `Bootstrapped ${settings.length} settings, ${seedCategories.length} categories, ${seedServices.length} services, 1 admin (${adminPhone.slice(0, 3)}****${adminPhone.slice(-2)}).\n`,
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
