import { PrismaClient } from "@prisma/client";

/**
 * M0 seed placeholder: platform settings only. Catalog, workers and demo
 * reviews arrive in M1 and are clearly marked demo data.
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
  process.stdout.write(`Seeded ${settings.length} settings.\n`);
}

main()
  .catch((error: unknown) => {
    process.stderr.write(`${String(error)}\n`);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
