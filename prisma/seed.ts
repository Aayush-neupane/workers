import { PrismaClient } from "@prisma/client";
import { seedCategories, seedServices } from "./seed-data/catalog.ts";
import { seedAdmin, seedWorkers } from "./seed-data/workers.ts";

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

  // M3 demo pros. Ratings and review counts stay empty until real reviews exist.
  const serviceRows = await prisma.service.findMany({ select: { id: true, slug: true } });
  const serviceIdBySlug = new Map(serviceRows.map((row) => [row.slug, row.id]));

  for (const worker of seedWorkers) {
    const user = await prisma.user.upsert({
      where: { phone: worker.phone },
      update: { name: worker.name, phoneVerifiedAt: new Date() },
      create: { phone: worker.phone, name: worker.name, phoneVerifiedAt: new Date() },
    });

    await prisma.userRole.upsert({
      where: { userId_role: { userId: user.id, role: "WORKER" } },
      update: {},
      create: { userId: user.id, role: "WORKER" },
    });

    const profile = await prisma.workerProfile.upsert({
      where: { userId: user.id },
      update: { displayName: worker.displayName, isActive: true, verificationState: "VERIFIED" },
      create: {
        userId: user.id,
        displayName: worker.displayName,
        verificationState: "VERIFIED",
        isActive: true,
      },
    });

    // Monday to Saturday, 8 AM to 6 PM, matching the published slots.
    for (const weekday of [1, 2, 3, 4, 5, 6]) {
      await prisma.workerAvailability.upsert({
        where: { workerId_weekday: { workerId: profile.id, weekday } },
        update: { startMinute: 8 * 60, endMinute: 18 * 60 },
        create: { workerId: profile.id, weekday, startMinute: 8 * 60, endMinute: 18 * 60 },
      });
    }

    for (const slug of worker.services) {
      const serviceId = serviceIdBySlug.get(slug);
      if (!serviceId) throw new Error(`Seed worker references unknown service ${slug}`);
      await prisma.workerService.upsert({
        where: { workerId_serviceId: { workerId: profile.id, serviceId } },
        update: {},
        create: { workerId: profile.id, serviceId },
      });
    }
  }

  const admin = await prisma.user.upsert({
    where: { phone: seedAdmin.phone },
    update: { name: seedAdmin.name, phoneVerifiedAt: new Date() },
    create: { phone: seedAdmin.phone, name: seedAdmin.name, phoneVerifiedAt: new Date() },
  });
  await prisma.userRole.upsert({
    where: { userId_role: { userId: admin.id, role: "ADMIN" } },
    update: {},
    create: { userId: admin.id, role: "ADMIN" },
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
