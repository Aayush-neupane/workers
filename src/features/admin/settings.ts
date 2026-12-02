import "server-only";
import type { Prisma } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import type { SettingsUpdateInput } from "@/contracts/admin";

export type FeatureFlags = {
  quotes: boolean;
  rewards: boolean;
  assistant: boolean;
  online_payments: boolean;
  push: boolean;
};

export type AdminSettings = {
  commissionBps: number;
  quoteThresholdPaisa: number;
  featureFlags: FeatureFlags;
  city: { slug: string; name: string; wards: number };
  wards: number[];
};

function objectValue(value: Prisma.JsonValue): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export async function getAdminSettings(): Promise<AdminSettings> {
  const rows = await getPrisma().setting.findMany();
  const byKey = new Map(rows.map((row) => [row.key, row.value]));

  const cityValue = objectValue(byKey.get("city") ?? null);
  const flags = objectValue(byKey.get("feature_flags") ?? null);
  const commission = byKey.get("commission_bps");
  const threshold = byKey.get("quote_threshold_paisa");
  const area = objectValue(byKey.get("service_area") ?? null);
  const wards = Array.isArray(area.wards)
    ? area.wards.filter((ward): ward is number => typeof ward === "number")
    : [];

  return {
    commissionBps: typeof commission === "number" ? commission : 1500,
    quoteThresholdPaisa: typeof threshold === "number" ? threshold : 500000,
    featureFlags: {
      quotes: flags.quotes === true,
      rewards: flags.rewards === true,
      assistant: flags.assistant === true,
      online_payments: flags.online_payments === true,
      push: flags.push === true,
    },
    city: {
      slug: typeof cityValue.slug === "string" ? cityValue.slug : "damak",
      name: typeof cityValue.name === "string" ? cityValue.name : "Damak",
      wards: typeof cityValue.wards === "number" ? cityValue.wards : 10,
    },
    wards: wards.length > 0 ? wards : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  };
}

export async function updateAdminSettings(
  input: SettingsUpdateInput,
  actorUserId: string,
): Promise<void> {
  await getPrisma().$transaction(async (tx) => {
    if (input.commissionBps !== undefined) {
      await tx.setting.upsert({
        where: { key: "commission_bps" },
        update: { value: input.commissionBps },
        create: { key: "commission_bps", value: input.commissionBps },
      });
    }
    if (input.quoteThresholdPaisa !== undefined) {
      await tx.setting.upsert({
        where: { key: "quote_threshold_paisa" },
        update: { value: input.quoteThresholdPaisa },
        create: { key: "quote_threshold_paisa", value: input.quoteThresholdPaisa },
      });
    }
    if (input.featureFlags !== undefined) {
      await tx.setting.upsert({
        where: { key: "feature_flags" },
        update: { value: input.featureFlags },
        create: { key: "feature_flags", value: input.featureFlags },
      });
    }

    await writeAudit(tx, {
      actorUserId,
      action: "SETTING_UPDATE",
      entityType: "setting",
      entityId: "platform",
      reason: input.reason,
      metadata: { fields: Object.keys(input).filter((key) => key !== "reason") },
    });
  });
}
