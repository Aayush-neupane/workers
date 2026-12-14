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
  const prisma = getPrisma();
  const current = await getAdminSettings();

  await prisma.$transaction(async (tx) => {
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
    if (input.coverage !== undefined) {
      const wards = [...new Set(input.coverage.wards)].sort((a, b) => a - b);
      const city = {
        slug: current.city.slug,
        name: input.coverage.name,
        wards: wards.length,
      };
      await tx.setting.upsert({
        where: { key: "city" },
        update: { value: city },
        create: { key: "city", value: city },
      });
      await tx.setting.upsert({
        where: { key: "service_area" },
        update: { value: { wards } },
        create: { key: "service_area", value: { wards } },
      });
    }

    await writeAudit(tx, {
      actorUserId,
      action: "SETTING_UPDATE",
      entityType: "setting",
      entityId: "platform",
      reason: input.reason,
      metadata: {
        fields: Object.keys(input).filter((key) => key !== "reason"),
        from: {
          commissionBps: current.commissionBps,
          quoteThresholdPaisa: current.quoteThresholdPaisa,
          featureFlags: current.featureFlags,
          wards: current.wards,
        },
        to: {
          ...(input.commissionBps !== undefined ? { commissionBps: input.commissionBps } : {}),
          ...(input.quoteThresholdPaisa !== undefined
            ? { quoteThresholdPaisa: input.quoteThresholdPaisa }
            : {}),
          ...(input.featureFlags !== undefined ? { featureFlags: input.featureFlags } : {}),
          ...(input.coverage !== undefined
            ? { wards: [...new Set(input.coverage.wards)].sort((a, b) => a - b) }
            : {}),
        },
      },
    });
  });
}

/** Compact "Damak · Wards 1–10" label from the city record. Non-contiguous
 * wards list out instead of faking a range. */
export function serviceAreaLabel(settings: Pick<AdminSettings, "city" | "wards">): string {
  const wards = [...settings.wards].sort((a, b) => a - b);
  const contiguous =
    wards.length > 0 && wards.every((ward, index) => index === 0 || ward === (wards[index - 1] ?? -1) + 1);
  const first = wards[0] ?? 0;
  const last = wards[wards.length - 1] ?? 0;
  const wardPart = wards.length === 0 ? "—" : contiguous ? `${first}–${last}` : wards.join(", ");
  return `${settings.city.name} · Wards ${wardPart}`;
}
