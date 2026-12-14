import { PrismaClient } from "@prisma/client";
import { seedCategories, seedServices } from "./seed-data/catalog.ts";
import { seedAdmin, seedWorkers } from "./seed-data/workers.ts";

/**
 * Demo seed only: refuses to run in production, and requires ALLOW_SEED=1.
 * Every upsert is create-only (update: {}) so re-running never stomps
 * prices, names, flags or phone verification on an existing database.
 * The demo ADMIN/worker grants below are part of that demo data.
 */
if (process.env.NODE_ENV === "production" || process.env.ALLOW_SEED !== "1") {
  process.stderr.write("Refusing to seed: set ALLOW_SEED=1 outside production for demo data only.\n");
  process.exit(1);
}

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
        throw new Error(`Seed service ${service.slug} references unknown category ${service.category}`);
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

    // M3 demo pros. Ratings and review counts stay empty until real reviews exist.
    const serviceRows = await tx.service.findMany({ select: { id: true, slug: true } });
    const serviceIdBySlug = new Map(serviceRows.map((row) => [row.slug, row.id]));

    for (const worker of seedWorkers) {
      const user = await tx.user.upsert({
        where: { phone: worker.phone },
        update: {},
        create: { phone: worker.phone, name: worker.name, phoneVerifiedAt: new Date() },
      });

      await tx.userRole.upsert({
        where: { userId_role: { userId: user.id, role: "WORKER" } },
        update: {},
        create: { userId: user.id, role: "WORKER" },
      });

      const profile = await tx.workerProfile.upsert({
        where: { userId: user.id },
        update: {},
        create: {
          userId: user.id,
          displayName: worker.displayName,
          verificationState: "VERIFIED",
          isActive: true,
        },
      });

      // Monday to Saturday, 8 AM to 6 PM, matching the published slots.
      for (const weekday of [1, 2, 3, 4, 5, 6]) {
        await tx.workerAvailability.upsert({
          where: { workerId_weekday: { workerId: profile.id, weekday } },
          update: {},
          create: { workerId: profile.id, weekday, startMinute: 8 * 60, endMinute: 18 * 60 },
        });
      }

      for (const slug of worker.services) {
        const serviceId = serviceIdBySlug.get(slug);
        if (!serviceId) throw new Error(`Seed worker references unknown service ${slug}`);
        await tx.workerService.upsert({
          where: { workerId_serviceId: { workerId: profile.id, serviceId } },
          update: {},
          create: { workerId: profile.id, serviceId },
        });
      }
    }

    const admin = await tx.user.upsert({
      where: { phone: seedAdmin.phone },
      update: {},
      create: { phone: seedAdmin.phone, name: seedAdmin.name, phoneVerifiedAt: new Date() },
    });
    await tx.userRole.upsert({
      where: { userId_role: { userId: admin.id, role: "ADMIN" } },
      update: {},
      create: { userId: admin.id, role: "ADMIN" },
    });
  });

  process.stdout.write(
    `Seeded ${settings.length} settings, ${seedCategories.length} categories, ${seedServices.length} services, ${seedWorkers.length} pros, 1 office account.\n`,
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
